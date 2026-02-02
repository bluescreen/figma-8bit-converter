import { describe, it, expect, beforeAll } from 'vitest';
import { quantize, quantizeWithPalette } from '../quantizer';

// Mock ImageData for Node.js environment
class MockImageData {
  data: Uint8ClampedArray;
  width: number;
  height: number;

  constructor(data: Uint8ClampedArray | number, widthOrHeight?: number, height?: number) {
    if (typeof data === 'number') {
      // Constructor: new ImageData(width, height)
      this.width = data;
      this.height = widthOrHeight!;
      this.data = new Uint8ClampedArray(this.width * this.height * 4);
    } else {
      // Constructor: new ImageData(data, width, height?)
      this.data = data;
      this.width = widthOrHeight!;
      this.height = height ?? data.length / 4 / widthOrHeight!;
    }
  }
}

beforeAll(() => {
  // @ts-expect-error - Mock ImageData globally
  globalThis.ImageData = MockImageData;
});

function createImageData(width: number, height: number, fillColor?: [number, number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  if (fillColor) {
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = fillColor[0];
      data[i * 4 + 1] = fillColor[1];
      data[i * 4 + 2] = fillColor[2];
      data[i * 4 + 3] = fillColor[3];
    }
  }
  return new MockImageData(data, width, height) as unknown as ImageData;
}

function getUniqueColors(imageData: ImageData): Set<string> {
  const colors = new Set<string>();
  for (let i = 0; i < imageData.data.length; i += 4) {
    if (imageData.data[i + 3] > 0) {
      colors.add(`${imageData.data[i]},${imageData.data[i + 1]},${imageData.data[i + 2]}`);
    }
  }
  return colors;
}

describe('quantizer', () => {
  describe('quantize', () => {
    it('should reduce image to specified number of colors', () => {
      // Create a 10x10 image with many colors (gradient)
      const imageData = createImageData(10, 10);
      for (let i = 0; i < 100; i++) {
        imageData.data[i * 4] = (i * 2.5) | 0;     // R gradient
        imageData.data[i * 4 + 1] = (i * 2) | 0;   // G gradient
        imageData.data[i * 4 + 2] = (i * 1.5) | 0; // B gradient
        imageData.data[i * 4 + 3] = 255;           // Alpha
      }

      const result = quantize(imageData, 4);
      const uniqueColors = getUniqueColors(result.imageData);

      expect(uniqueColors.size).toBeLessThanOrEqual(4);
      expect(result.palette).toHaveLength(4);
    });

    it('should preserve solid color images', () => {
      const imageData = createImageData(10, 10, [128, 64, 192, 255]);

      const result = quantize(imageData, 4);
      const uniqueColors = getUniqueColors(result.imageData);

      expect(uniqueColors.size).toBe(1);
    });

    it('should handle transparent pixels', () => {
      const imageData = createImageData(4, 4);
      // Set half pixels transparent
      for (let i = 0; i < 8; i++) {
        imageData.data[i * 4 + 3] = 0; // transparent
      }
      for (let i = 8; i < 16; i++) {
        imageData.data[i * 4] = 255;
        imageData.data[i * 4 + 1] = 0;
        imageData.data[i * 4 + 2] = 0;
        imageData.data[i * 4 + 3] = 255; // opaque red
      }

      const result = quantize(imageData, 4);

      // Check transparent pixels remain transparent
      for (let i = 0; i < 8; i++) {
        expect(result.imageData.data[i * 4 + 3]).toBe(0);
      }
    });

    it('should complete quickly for 256x256 images', () => {
      const imageData = createImageData(256, 256);
      // Fill with random-ish colors
      for (let i = 0; i < 256 * 256; i++) {
        imageData.data[i * 4] = (i * 7) % 256;
        imageData.data[i * 4 + 1] = (i * 13) % 256;
        imageData.data[i * 4 + 2] = (i * 17) % 256;
        imageData.data[i * 4 + 3] = 255;
      }

      const start = performance.now();
      quantize(imageData, 16);
      const elapsed = performance.now() - start;

      expect(elapsed).toBeLessThan(3000); // Perceptual color matching is slower
    });
  });

  describe('quantizeWithPalette', () => {
    it('should map colors to nearest palette color', () => {
      const imageData = createImageData(2, 2);
      // Red pixel
      imageData.data[0] = 255; imageData.data[1] = 0; imageData.data[2] = 0; imageData.data[3] = 255;
      // Green pixel
      imageData.data[4] = 0; imageData.data[5] = 255; imageData.data[6] = 0; imageData.data[7] = 255;
      // Blue pixel
      imageData.data[8] = 0; imageData.data[9] = 0; imageData.data[10] = 255; imageData.data[11] = 255;
      // White pixel
      imageData.data[12] = 255; imageData.data[13] = 255; imageData.data[14] = 255; imageData.data[15] = 255;

      const palette = [
        [255, 0, 0],   // Red
        [0, 255, 0],   // Green
        [0, 0, 255],   // Blue
        [255, 255, 255] // White
      ];

      const result = quantizeWithPalette(imageData, palette);

      // Verify each pixel maps to correct palette color
      expect(result.data[0]).toBe(255); // Red -> Red
      expect(result.data[5]).toBe(255); // Green -> Green
      expect(result.data[10]).toBe(255); // Blue -> Blue
      expect(result.data[12]).toBe(255); // White R
      expect(result.data[13]).toBe(255); // White G
      expect(result.data[14]).toBe(255); // White B
    });

    it('should map colors to nearest when exact match unavailable', () => {
      const imageData = createImageData(1, 1, [200, 50, 50, 255]); // Reddish

      const palette = [
        [255, 0, 0],   // Red (closest)
        [0, 255, 0],   // Green
        [0, 0, 255],   // Blue
      ];

      const result = quantizeWithPalette(imageData, palette);

      expect(result.data[0]).toBe(255); // Should map to red
      expect(result.data[1]).toBe(0);
      expect(result.data[2]).toBe(0);
    });

    it('should preserve transparency', () => {
      const imageData = createImageData(1, 1, [128, 128, 128, 0]); // Transparent

      const palette = [[0, 0, 0], [255, 255, 255]];
      const result = quantizeWithPalette(imageData, palette);

      expect(result.data[3]).toBe(0); // Alpha preserved
    });
  });
});
