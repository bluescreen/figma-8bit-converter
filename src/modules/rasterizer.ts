import { RasterizedImage } from '../types';

export async function rasterizeSelection(): Promise<RasterizedImage> {
  const selection = figma.currentPage.selection;

  if (selection.length === 0) {
    throw new Error('Please select a layer to convert.');
  }
  if (selection.length > 1) {
    throw new Error('Please select only one layer.');
  }

  const node = selection[0];

  if (!('exportAsync' in node)) {
    throw new Error('Selected layer cannot be exported.');
  }

  const { width, height } = node;
  if (width < 8 || height < 8) {
    throw new Error('Selected layer is too small (minimum 8×8px).');
  }
  if (width > 2048 || height > 2048) {
    throw new Error('Selected layer is too large (maximum 2048×2048px).');
  }

  const exportableNode = node as SceneNode & ExportMixin;
  const bytes = await exportableNode.exportAsync({
    format: 'PNG',
    constraint: { type: 'SCALE', value: 1 },
  });

  return { bytes, width: Math.round(width), height: Math.round(height) };
}
