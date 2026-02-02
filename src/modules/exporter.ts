export async function toPngUint8Array(imageData: ImageData): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(imageData.width, imageData.height);
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(imageData, 0, 0);

  const blob = await canvas.convertToBlob({ type: 'image/png' });
  const arrayBuffer = await blob.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

export function createSpriteSheet(frames: ImageData[], columns: number): ImageData {
  if (frames.length === 0) {
    throw new Error('No frames provided');
  }

  const frameW = frames[0].width;
  const frameH = frames[0].height;
  const rows = Math.ceil(frames.length / columns);
  const sheetW = frameW * columns;
  const sheetH = frameH * rows;

  const canvas = new OffscreenCanvas(sheetW, sheetH);
  const ctx = canvas.getContext('2d')!;

  frames.forEach((frame, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    ctx.putImageData(frame, col * frameW, row * frameH);
  });

  return ctx.getImageData(0, 0, sheetW, sheetH);
}
