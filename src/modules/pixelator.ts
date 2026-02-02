// Area-averaging downscale - preserves more detail than bilinear
export function downscale(imageData: ImageData, factor: number): ImageData {
  const srcW = imageData.width;
  const srcH = imageData.height;
  const dstW = Math.max(1, Math.round(srcW / factor));
  const dstH = Math.max(1, Math.round(srcH / factor));
  const src = imageData.data;
  const dst = new Uint8ClampedArray(dstW * dstH * 4);

  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;

  for (let y = 0; y < dstH; y++) {
    for (let x = 0; x < dstW; x++) {
      const srcX1 = Math.floor(x * scaleX);
      const srcY1 = Math.floor(y * scaleY);
      const srcX2 = Math.min(Math.ceil((x + 1) * scaleX), srcW);
      const srcY2 = Math.min(Math.ceil((y + 1) * scaleY), srcH);

      let r = 0, g = 0, b = 0, a = 0, count = 0;

      // Average all pixels in the source region
      for (let sy = srcY1; sy < srcY2; sy++) {
        for (let sx = srcX1; sx < srcX2; sx++) {
          const idx = (sy * srcW + sx) * 4;
          const alpha = src[idx + 3];
          if (alpha > 0) {
            r += src[idx] * alpha;
            g += src[idx + 1] * alpha;
            b += src[idx + 2] * alpha;
            a += alpha;
            count += alpha;
          }
        }
      }

      const dstIdx = (y * dstW + x) * 4;
      if (count > 0) {
        dst[dstIdx] = Math.round(r / count);
        dst[dstIdx + 1] = Math.round(g / count);
        dst[dstIdx + 2] = Math.round(b / count);
        dst[dstIdx + 3] = Math.round(a / ((srcX2 - srcX1) * (srcY2 - srcY1)));
      }
    }
  }

  return new ImageData(dst, dstW, dstH);
}

export function upscaleNearestNeighbor(imageData: ImageData, factor: number): ImageData {
  const srcW = imageData.width;
  const srcH = imageData.height;
  const dstW = Math.round(srcW * factor);
  const dstH = Math.round(srcH * factor);

  const canvas = new OffscreenCanvas(dstW, dstH);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const srcCanvas = new OffscreenCanvas(srcW, srcH);
  const srcCtx = srcCanvas.getContext('2d')!;
  srcCtx.putImageData(imageData, 0, 0);

  ctx.drawImage(srcCanvas, 0, 0, dstW, dstH);
  return ctx.getImageData(0, 0, dstW, dstH);
}

export function pixelate(imageData: ImageData, pixelSize: number, outputScale: number): ImageData {
  const small = downscale(imageData, pixelSize);
  return upscaleNearestNeighbor(small, pixelSize * outputScale);
}
