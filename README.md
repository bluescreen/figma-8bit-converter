# 8-Bit Converter

A Figma plugin that converts images to retro pixel art with customizable palettes.

## Features

- **Pixelation**: Adjustable pixel size (2-32px)
- **Color Quantization**: K-means algorithm with 2-64 colors
- **Preset Palettes**: Game Boy, NES, PICO-8, Grayscale
- **Custom Colors**: Use auto-generated palette from your image
- **Export Options**: Insert into Figma canvas or download as PNG

## Installation

### From Figma Community
*(Coming soon)*

### Development Build
1. Clone this repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build the plugin:
   ```bash
   npm run build
   ```
4. In Figma Desktop: **Plugins → Development → Import plugin from manifest...**
5. Select the `manifest.json` file from this directory

## Usage

1. Select a layer in Figma (image, shape, frame, etc.)
2. Run the plugin: **Plugins → 8-Bit Converter**
3. Adjust settings:
   - **Preset**: Choose a color palette or "Custom" for auto-detection
   - **Pixel Size**: Controls the blockiness (higher = more pixelated)
   - **Colors**: Number of colors when using Custom preset
   - **Output Scale**: Final image size multiplier
4. Click **Convert Selection** to preview
5. Click **Insert into Canvas** to add the result to your design, or **Export PNG** to download

## Development

### Scripts

```bash
npm run build    # Build the plugin
npm run watch    # Build and watch for changes
npm run lint     # Run ESLint
npm run test     # Run tests
```

### Project Structure

```
src/
├── code.ts              # Figma sandbox (API access)
├── ui.ts                # UI logic (Canvas/DOM access)
├── ui.html              # UI markup and styles
├── types.ts             # Shared TypeScript types
├── messages.ts          # postMessage protocol
└── modules/
    ├── rasterizer.ts    # Export selection to PNG bytes
    ├── pixelator.ts     # Downscale/upscale operations
    ├── quantizer.ts     # K-means color quantization
    ├── presets.ts       # Palette definitions
    └── exporter.ts      # PNG encoding utilities
```

### Architecture

The plugin uses Figma's two-context architecture:

- **Sandbox** (`code.ts`): Access to Figma API, no DOM/Canvas
- **UI** (`ui.ts`): Access to DOM/Canvas, no Figma API

Communication happens via `postMessage`:

```
Sandbox                              UI
  │                                   │
  │  exportAsync() → PNG bytes ────►  │
  │                                   │  decode → downscale → quantize → upscale
  │  ◄──── result PNG bytes ────────  │
  │                                   │
  figma.createImage()                 │
```

## License

MIT
