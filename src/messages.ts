import { PixelArtSettings } from './types';

// Messages from Sandbox (code.ts) to UI
export type SandboxToUI =
  | { type: 'source-image'; bytes: Uint8Array; width: number; height: number }
  | { type: 'error'; message: string };

// Messages from UI to Sandbox (code.ts)
export type UIToSandbox =
  | { type: 'convert'; settings: PixelArtSettings }
  | { type: 'result'; bytes: Uint8Array; width: number; height: number }
  | { type: 'ui-error'; message: string };
