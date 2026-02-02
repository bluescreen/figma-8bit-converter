import { SandboxToUI, UIToSandbox } from './messages';
import { rasterizeSelection } from './modules/rasterizer';

figma.showUI(__html__, { width: 320, height: 480 });

function postToUI(msg: SandboxToUI) {
  figma.ui.postMessage(msg);
}

figma.ui.onmessage = async (msg: UIToSandbox) => {
  if (msg.type === 'convert') {
    try {
      const { bytes, width, height } = await rasterizeSelection();
      postToUI({ type: 'source-image', bytes, width, height });
    } catch (err) {
      postToUI({ type: 'error', message: (err as Error).message });
    }
  } else if (msg.type === 'result') {
    try {
      const image = figma.createImage(msg.bytes);
      const rect = figma.createRectangle();
      rect.resize(msg.width, msg.height);
      rect.fills = [{ type: 'IMAGE', imageHash: image.hash, scaleMode: 'FILL' }];

      // Position next to original selection
      const selection = figma.currentPage.selection;
      if (selection.length > 0) {
        const original = selection[0];
        rect.x = original.x + original.width + 20;
        rect.y = original.y;
      }

      figma.currentPage.appendChild(rect);
      figma.currentPage.selection = [rect];
      figma.viewport.scrollAndZoomIntoView([rect]);

      figma.notify('Pixel art inserted!');
    } catch (err) {
      postToUI({ type: 'error', message: `Failed to insert: ${(err as Error).message}` });
    }
  } else if (msg.type === 'ui-error') {
    figma.notify(msg.message, { error: true });
  }
};
