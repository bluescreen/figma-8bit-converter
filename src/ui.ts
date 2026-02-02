import { PixelArtSettings, PresetName } from './types';
import { SandboxToUI, UIToSandbox } from './messages';
import { downscale, upscaleNearestNeighbor } from './modules/pixelator';
import { quantize, quantizeWithPalette, DitherMode } from './modules/quantizer';
import { PRESETS } from './modules/presets';
import { toPngUint8Array } from './modules/exporter';

// DOM elements
const originalCanvas = document.getElementById('original-canvas') as HTMLCanvasElement;
const resultCanvas = document.getElementById('result-canvas') as HTMLCanvasElement;
const presetSelect = document.getElementById('preset-select') as HTMLSelectElement;
const tileSizeSelect = document.getElementById('tile-size') as HTMLSelectElement;
const pixelSizeSlider = document.getElementById('pixel-size') as HTMLInputElement;
const pixelSizeValue = document.getElementById('pixel-size-value') as HTMLSpanElement;
const colorCountSlider = document.getElementById('color-count') as HTMLInputElement;
const colorCountValue = document.getElementById('color-count-value') as HTMLSpanElement;
const ditherModeSelect = document.getElementById('dither-mode') as HTMLSelectElement;
const outputSizeSelect = document.getElementById('output-size') as HTMLSelectElement;
const customSizeRow = document.getElementById('custom-size-row') as HTMLDivElement;
const customWidthInput = document.getElementById('custom-width') as HTMLInputElement;
const customHeightInput = document.getElementById('custom-height') as HTMLInputElement;
const outputScaleSelect = document.getElementById('output-scale') as HTMLSelectElement;
const backgroundModeSelect = document.getElementById('background-mode') as HTMLSelectElement;
const showGridCheckbox = document.getElementById('show-grid') as HTMLInputElement;
const zoomInBtn = document.getElementById('zoom-in') as HTMLButtonElement;
const zoomOutBtn = document.getElementById('zoom-out') as HTMLButtonElement;
const zoomLevelEl = document.getElementById('zoom-level') as HTMLSpanElement;
const convertBtn = document.getElementById('convert-btn') as HTMLButtonElement;
const insertBtn = document.getElementById('insert-btn') as HTMLButtonElement;
const exportBtn = document.getElementById('export-btn') as HTMLButtonElement;
const statusEl = document.getElementById('status') as HTMLDivElement;

// State
let sourceImageData: ImageData | null = null;
let resultImageData: ImageData | null = null;
let zoomLevel = 100;

// Helpers
function showStatus(msg: string, type: 'error' | 'success' | 'info') {
  statusEl.textContent = msg;
  statusEl.className = `status ${type}`;
}

function clearStatus() {
  statusEl.className = 'status';
  statusEl.textContent = '';
}

function postMessage(msg: UIToSandbox) {
  parent.postMessage({ pluginMessage: msg }, '*');
}

function getOutputSize(): { width: number; height: number } | null {
  const value = outputSizeSelect.value;
  if (value === 'original') return null;
  if (value === 'custom') {
    return {
      width: parseInt(customWidthInput.value, 10) || 64,
      height: parseInt(customHeightInput.value, 10) || 64,
    };
  }
  const size = parseInt(value, 10);
  return { width: size, height: size };
}

function getSettings(): PixelArtSettings {
  return {
    pixelSize: parseInt(pixelSizeSlider.value, 10),
    colorCount: parseInt(colorCountSlider.value, 10),
    preset: presetSelect.value as PresetName,
    outputScale: parseInt(outputScaleSelect.value, 10),
    tileSize: parseInt(tileSizeSelect.value, 10),
    background: backgroundModeSelect.value as 'transparent' | 'white',
    outputSize: getOutputSize(),
    dither: ditherModeSelect.value as DitherMode,
  };
}

async function pngBytesToImageData(bytes: Uint8Array): Promise<ImageData> {
  const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  return ctx.getImageData(0, 0, bitmap.width, bitmap.height);
}

function drawImageDataToCanvas(canvas: HTMLCanvasElement, imageData: ImageData) {
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(imageData, 0, 0);
}

function drawGrid(canvas: HTMLCanvasElement, tileSize: number) {
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;

  ctx.strokeStyle = 'rgba(128, 128, 128, 0.5)';
  ctx.lineWidth = 1;

  // Draw vertical lines
  for (let x = tileSize; x < width; x += tileSize) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();
  }

  // Draw horizontal lines
  for (let y = tileSize; y < height; y += tileSize) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
    ctx.stroke();
  }
}

function resizeImageData(imageData: ImageData, targetWidth: number, targetHeight: number): ImageData {
  const srcWidth = imageData.width;
  const srcHeight = imageData.height;

  // Calculate scale to fit within target while preserving aspect ratio
  const scale = Math.min(targetWidth / srcWidth, targetHeight / srcHeight);
  const newWidth = Math.round(srcWidth * scale);
  const newHeight = Math.round(srcHeight * scale);

  const canvas = new OffscreenCanvas(newWidth, newHeight);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const srcCanvas = new OffscreenCanvas(srcWidth, srcHeight);
  const srcCtx = srcCanvas.getContext('2d')!;
  srcCtx.putImageData(imageData, 0, 0);

  ctx.drawImage(srcCanvas, 0, 0, newWidth, newHeight);
  return ctx.getImageData(0, 0, newWidth, newHeight);
}

function applyBackground(imageData: ImageData, background: 'transparent' | 'white'): ImageData {
  if (background === 'transparent') return imageData;

  const { data, width, height } = imageData;
  const result = new Uint8ClampedArray(data.length);

  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255;
    if (alpha < 1) {
      // Blend with white background
      result[i] = Math.round(data[i] * alpha + 255 * (1 - alpha));
      result[i + 1] = Math.round(data[i + 1] * alpha + 255 * (1 - alpha));
      result[i + 2] = Math.round(data[i + 2] * alpha + 255 * (1 - alpha));
      result[i + 3] = 255;
    } else {
      result[i] = data[i];
      result[i + 1] = data[i + 1];
      result[i + 2] = data[i + 2];
      result[i + 3] = data[i + 3];
    }
  }

  return new ImageData(result, width, height);
}

async function processImage(imageData: ImageData, settings: PixelArtSettings): Promise<ImageData> {
  const { pixelSize, colorCount, preset, outputScale, tileSize, background, outputSize, dither } = settings;

  // Step 1: Downscale
  const small = downscale(imageData, pixelSize);

  // Step 2: Quantize with optional dithering
  let quantized: ImageData;
  if (preset !== 'custom' && preset in PRESETS) {
    const palette = PRESETS[preset as keyof typeof PRESETS].colors;
    quantized = quantizeWithPalette(small, palette, dither);
  } else {
    const result = quantize(small, colorCount, dither);
    quantized = result.imageData;
  }

  // Step 3: Resize to target size or upscale
  let sized: ImageData;
  if (outputSize) {
    // Resize quantized image to target sprite size
    sized = resizeImageData(quantized, outputSize.width, outputSize.height);
  } else {
    // Use tileSize if set, otherwise fall back to pixelSize * outputScale
    const upscaleFactor = tileSize > 0 ? tileSize : pixelSize * outputScale;
    sized = upscaleNearestNeighbor(quantized, upscaleFactor);
  }

  // Step 4: Apply background
  return applyBackground(sized, background);
}

// Event handlers
async function reconvert() {
  if (!sourceImageData) return;
  try {
    const settings = getSettings();
    resultImageData = await processImage(sourceImageData, settings);
    drawImageDataToCanvas(resultCanvas, resultImageData);
    if (showGridCheckbox.checked) {
      drawGrid(resultCanvas, settings.tileSize);
    }
  } catch (err) {
    showStatus(`Processing failed: ${(err as Error).message}`, 'error');
  }
}

function redrawResultWithGrid() {
  if (!resultImageData) return;
  drawImageDataToCanvas(resultCanvas, resultImageData);
  if (showGridCheckbox.checked) {
    drawGrid(resultCanvas, getSettings().tileSize);
  }
}

pixelSizeSlider.addEventListener('input', () => {
  pixelSizeValue.textContent = pixelSizeSlider.value;
  reconvert();
});

colorCountSlider.addEventListener('input', () => {
  colorCountValue.textContent = colorCountSlider.value;
  reconvert();
});

presetSelect.addEventListener('change', () => {
  const preset = presetSelect.value;
  if (preset !== 'custom' && preset in PRESETS) {
    const colors = PRESETS[preset as keyof typeof PRESETS].colors.length;
    colorCountSlider.value = String(colors);
    colorCountValue.textContent = String(colors);
    colorCountSlider.disabled = true;
  } else {
    colorCountSlider.disabled = false;
  }
  reconvert();
});

tileSizeSelect.addEventListener('change', reconvert);
outputScaleSelect.addEventListener('change', reconvert);
backgroundModeSelect.addEventListener('change', reconvert);
ditherModeSelect.addEventListener('change', reconvert);
showGridCheckbox.addEventListener('change', redrawResultWithGrid);

outputSizeSelect.addEventListener('change', async () => {
  customSizeRow.style.display = outputSizeSelect.value === 'custom' ? 'flex' : 'none';
  await reconvert();
  autoFitZoom();
});
customWidthInput.addEventListener('change', async () => {
  await reconvert();
  autoFitZoom();
});
customHeightInput.addEventListener('change', async () => {
  await reconvert();
  autoFitZoom();
});

function updateZoom() {
  zoomLevelEl.textContent = `${zoomLevel}%`;
  resultCanvas.style.transform = `scale(${zoomLevel / 100})`;
  resultCanvas.style.transformOrigin = 'center center';
}

function autoFitZoom() {
  if (!resultImageData) return;

  // Get the preview container size
  const container = resultCanvas.parentElement;
  if (!container) return;

  const containerWidth = container.clientWidth - 16; // padding
  const containerHeight = container.clientHeight - 16;

  const imageWidth = resultImageData.width;
  const imageHeight = resultImageData.height;

  // Calculate zoom to fit
  const scaleX = containerWidth / imageWidth;
  const scaleY = containerHeight / imageHeight;
  const fitScale = Math.min(scaleX, scaleY, 4); // cap at 400%

  // Round to nearest 25%
  zoomLevel = Math.max(25, Math.round(fitScale * 100 / 25) * 25);
  updateZoom();
}

zoomInBtn.addEventListener('click', () => {
  if (zoomLevel < 800) {
    zoomLevel += 25;
    updateZoom();
  }
});

zoomOutBtn.addEventListener('click', () => {
  if (zoomLevel > 25) {
    zoomLevel -= 25;
    updateZoom();
  }
});

convertBtn.addEventListener('click', () => {
  clearStatus();
  showStatus('Loading selection...', 'info');
  postMessage({ type: 'convert', settings: getSettings() });
});

insertBtn.addEventListener('click', async () => {
  if (!resultImageData) return;
  clearStatus();
  showStatus('Inserting...', 'info');
  const bytes = await toPngUint8Array(resultImageData);
  postMessage({
    type: 'result',
    bytes,
    width: resultImageData.width,
    height: resultImageData.height,
  });
});

exportBtn.addEventListener('click', async () => {
  if (!resultImageData) return;
  clearStatus();
  const bytes = await toPngUint8Array(resultImageData);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'image/png' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pixel-art.png';
  a.click();
  URL.revokeObjectURL(url);
  showStatus('PNG exported!', 'success');
});

// Message handler from sandbox
window.addEventListener('message', async (event) => {
  const msg = event.data.pluginMessage as SandboxToUI;
  if (!msg) return;

  if (msg.type === 'source-image') {
    try {
      clearStatus();
      showStatus('Processing...', 'info');

      sourceImageData = await pngBytesToImageData(msg.bytes);
      drawImageDataToCanvas(originalCanvas, sourceImageData);

      const settings = getSettings();
      resultImageData = await processImage(sourceImageData, settings);
      drawImageDataToCanvas(resultCanvas, resultImageData);
      if (showGridCheckbox.checked) {
        drawGrid(resultCanvas, settings.tileSize);
      }
      autoFitZoom();

      insertBtn.disabled = false;
      exportBtn.disabled = false;
      showStatus('Conversion complete!', 'success');
    } catch (err) {
      showStatus(`Processing failed: ${(err as Error).message}`, 'error');
    }
  } else if (msg.type === 'error') {
    showStatus(msg.message, 'error');
  }
});

// Enable convert button once UI is ready
convertBtn.disabled = false;
