export type DitherMode = 'none' | 'floyd-steinberg' | 'ordered';

export interface QuantizeResult {
  imageData: ImageData;
  palette: number[][];
}

// 4x4 Bayer matrix for ordered dithering
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function quantize(imageData: ImageData, colorCount: number, dither: DitherMode = 'none'): QuantizeResult {
  const { data, width, height } = imageData;
  const pixelCount = width * height;

  // Sample more pixels for better color extraction
  const sampleSize = Math.min(pixelCount, 20000);
  const step = Math.max(1, Math.floor(pixelCount / sampleSize));
  const samples: number[][] = [];
  for (let i = 0; i < pixelCount; i += step) {
    const off = i * 4;
    if (data[off + 3] > 0) {
      samples.push([data[off], data[off + 1], data[off + 2]]);
    }
  }

  if (samples.length === 0) {
    return { imageData, palette: [[0, 0, 0]] };
  }

  // Initialize centroids with k-means++ style spread
  const centroids = initCentroids(samples, colorCount);

  // K-means iterations - more iterations for better convergence
  const maxIterations = 30;
  for (let iter = 0; iter < maxIterations; iter++) {
    const clusters: number[][][] = Array.from({ length: colorCount }, () => []);

    for (const pixel of samples) {
      const nearest = findNearest(pixel, centroids);
      clusters[nearest].push(pixel);
    }

    let converged = true;
    for (let c = 0; c < colorCount; c++) {
      if (clusters[c].length === 0) continue;
      const newCentroid = [
        Math.round(clusters[c].reduce((s, p) => s + p[0], 0) / clusters[c].length),
        Math.round(clusters[c].reduce((s, p) => s + p[1], 0) / clusters[c].length),
        Math.round(clusters[c].reduce((s, p) => s + p[2], 0) / clusters[c].length),
      ];
      if (newCentroid[0] !== centroids[c][0] || newCentroid[1] !== centroids[c][1] || newCentroid[2] !== centroids[c][2]) {
        converged = false;
      }
      centroids[c] = newCentroid;
    }
    if (converged) break;
  }

  return applyQuantization(imageData, centroids, dither);
}

export function quantizeWithPalette(imageData: ImageData, palette: number[][], dither: DitherMode = 'none'): ImageData {
  return applyQuantization(imageData, palette, dither).imageData;
}

function applyQuantization(imageData: ImageData, palette: number[][], dither: DitherMode): QuantizeResult {
  if (dither === 'floyd-steinberg') {
    return { imageData: floydSteinbergDither(imageData, palette), palette };
  } else if (dither === 'ordered') {
    return { imageData: orderedDither(imageData, palette), palette };
  } else {
    return { imageData: noDither(imageData, palette), palette };
  }
}

function noDither(imageData: ImageData, palette: number[][]): ImageData {
  const { data, width, height } = imageData;
  const result = new Uint8ClampedArray(data.length);
  const pixelCount = width * height;

  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    if (data[off + 3] === 0) {
      result[off + 3] = 0;
      continue;
    }
    const nearest = findNearest([data[off], data[off + 1], data[off + 2]], palette);
    result[off] = palette[nearest][0];
    result[off + 1] = palette[nearest][1];
    result[off + 2] = palette[nearest][2];
    result[off + 3] = data[off + 3];
  }

  return new ImageData(result, width, height);
}

function floydSteinbergDither(imageData: ImageData, palette: number[][]): ImageData {
  const { data, width, height } = imageData;

  // Work with floating point for error diffusion
  const pixels: number[][] = [];
  for (let i = 0; i < data.length; i += 4) {
    pixels.push([data[i], data[i + 1], data[i + 2], data[i + 3]]);
  }

  const result = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const pixel = pixels[idx];

      if (pixel[3] === 0) {
        result[idx * 4 + 3] = 0;
        continue;
      }

      const oldR = pixel[0];
      const oldG = pixel[1];
      const oldB = pixel[2];

      const nearest = findNearest([oldR, oldG, oldB], palette);
      const newR = palette[nearest][0];
      const newG = palette[nearest][1];
      const newB = palette[nearest][2];

      result[idx * 4] = newR;
      result[idx * 4 + 1] = newG;
      result[idx * 4 + 2] = newB;
      result[idx * 4 + 3] = pixel[3];

      // Calculate error
      const errR = oldR - newR;
      const errG = oldG - newG;
      const errB = oldB - newB;

      // Distribute error to neighbors (Floyd-Steinberg coefficients)
      const distribute = (dx: number, dy: number, factor: number) => {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nidx = ny * width + nx;
          if (pixels[nidx][3] > 0) {
            pixels[nidx][0] += errR * factor;
            pixels[nidx][1] += errG * factor;
            pixels[nidx][2] += errB * factor;
          }
        }
      };

      distribute(1, 0, 7 / 16);
      distribute(-1, 1, 3 / 16);
      distribute(0, 1, 5 / 16);
      distribute(1, 1, 1 / 16);
    }
  }

  return new ImageData(result, width, height);
}

function orderedDither(imageData: ImageData, palette: number[][]): ImageData {
  const { data, width, height } = imageData;
  const result = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;

      if (data[idx + 3] === 0) {
        result[idx + 3] = 0;
        continue;
      }

      // Get threshold from Bayer matrix
      const threshold = (BAYER_4X4[y % 4][x % 4] / 16 - 0.5) * 64;

      // Apply threshold to each channel
      const r = Math.max(0, Math.min(255, data[idx] + threshold));
      const g = Math.max(0, Math.min(255, data[idx + 1] + threshold));
      const b = Math.max(0, Math.min(255, data[idx + 2] + threshold));

      const nearest = findNearest([r, g, b], palette);
      result[idx] = palette[nearest][0];
      result[idx + 1] = palette[nearest][1];
      result[idx + 2] = palette[nearest][2];
      result[idx + 3] = data[idx + 3];
    }
  }

  return new ImageData(result, width, height);
}

// Pre-computed lookup table for sRGB to linear conversion
const SRGB_TO_LINEAR: number[] = new Array(256);
for (let i = 0; i < 256; i++) {
  const normalized = i / 255;
  if (normalized <= 0.04045) {
    SRGB_TO_LINEAR[i] = normalized / 12.92;
  } else {
    SRGB_TO_LINEAR[i] = Math.pow((normalized + 0.055) / 1.055, 2.4);
  }
}

// Perceptually-weighted color distance in linear space
// Weights based on human luminance perception: R=0.30, G=0.59, B=0.11
function colorDistance(a: number[], b: number[]): number {
  const ar = SRGB_TO_LINEAR[Math.round(a[0])] || 0;
  const ag = SRGB_TO_LINEAR[Math.round(a[1])] || 0;
  const ab = SRGB_TO_LINEAR[Math.round(a[2])] || 0;
  const br = SRGB_TO_LINEAR[Math.round(b[0])] || 0;
  const bg = SRGB_TO_LINEAR[Math.round(b[1])] || 0;
  const bb = SRGB_TO_LINEAR[Math.round(b[2])] || 0;

  const dr = ar - br;
  const dg = ag - bg;
  const db = ab - bb;

  // Luminance-weighted distance
  return dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11;
}

function findNearest(pixel: number[], centroids: number[][]): number {
  let minDist = Infinity;
  let minIdx = 0;
  for (let i = 0; i < centroids.length; i++) {
    const dist = colorDistance(pixel, centroids[i]);
    if (dist < minDist) {
      minDist = dist;
      minIdx = i;
    }
  }
  return minIdx;
}

function initCentroids(samples: number[][], k: number): number[][] {
  const centroids: number[][] = [];
  // Pick first centroid randomly
  centroids.push([...samples[Math.floor(Math.random() * samples.length)]]);

  for (let c = 1; c < k; c++) {
    // Pick next centroid weighted by perceptual distance to nearest existing centroid
    let maxDist = -1;
    let bestIdx = 0;
    for (let i = 0; i < samples.length; i++) {
      let minDist = Infinity;
      for (const centroid of centroids) {
        minDist = Math.min(minDist, colorDistance(samples[i], centroid));
      }
      if (minDist > maxDist) {
        maxDist = minDist;
        bestIdx = i;
      }
    }
    centroids.push([...samples[bestIdx]]);
  }

  return centroids;
}
