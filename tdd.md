# 🎮 Figma → 8‑Bit Converter

# Technical Design Document (TDD)

Version: 1.0

------------------------------------------------------------------------

## Architecture

Plugin UI → Canvas → Pixelation → Palette → Output

------------------------------------------------------------------------

## Tech Stack

TypeScript, Figma Plugin API, HTML Canvas

------------------------------------------------------------------------

## Pipeline

1.  exportAsync() rasterize
2.  downscale
3.  quantize colors
4.  upscale (nearest neighbor)
5.  insert image

------------------------------------------------------------------------

## Modules

-   Rasterizer
-   Pixelator
-   Quantizer
-   Preset Manager
-   Exporter

------------------------------------------------------------------------

## Algorithms

Nearest‑neighbor scaling k‑means quantization

------------------------------------------------------------------------

## Performance

Use OffscreenCanvas limit large sizes target \<2s

------------------------------------------------------------------------

## Build Plan

Day 1: core pipeline Day 2: presets + export

------------------------------------------------------------------------

End of TDD
