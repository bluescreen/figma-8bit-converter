export type PresetName = 'gameboy' | 'gameboypocket' | 'gameboycolor' | 'snes' | 'nes' | 'pico8' | 'grayscale' | 'custom';

export type Palette = number[][]; // Array of [r, g, b] tuples

export interface PixelArtSettings {
  pixelSize: number;      // 2–32, downscale factor
  colorCount: number;     // 2–256
  preset: PresetName;
  outputScale: number;    // upscale multiplier for final output
  tileSize: number;       // final tile size in pixels (8, 16, 32, 64)
  background: 'transparent' | 'white';
  outputSize: { width: number; height: number } | null;  // target sprite size
  dither: 'none' | 'floyd-steinberg' | 'ordered';
}

export interface ConversionResult {
  imageData: ImageData;
  palette: number[][];
  width: number;
  height: number;
}

export interface RasterizedImage {
  bytes: Uint8Array;
  width: number;
  height: number;
}
