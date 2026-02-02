import { describe, it, expect } from 'vitest';
import { PRESETS, getPreset, getPresetNames } from '../presets';

describe('presets', () => {
  describe('PRESETS', () => {
    it('should have gameboy preset with 4 colors', () => {
      expect(PRESETS.gameboy.colors).toHaveLength(4);
    });

    it('should have nes preset with 56 colors', () => {
      expect(PRESETS.nes.colors).toHaveLength(56);
    });

    it('should have pico8 preset with 16 colors', () => {
      expect(PRESETS.pico8.colors).toHaveLength(16);
    });

    it('should have grayscale preset with 16 colors', () => {
      expect(PRESETS.grayscale.colors).toHaveLength(16);
    });

    it('should have all color values in valid RGB range (0-255)', () => {
      for (const preset of Object.values(PRESETS)) {
        for (const color of preset.colors) {
          expect(color).toHaveLength(3);
          for (const channel of color) {
            expect(channel).toBeGreaterThanOrEqual(0);
            expect(channel).toBeLessThanOrEqual(255);
          }
        }
      }
    });
  });

  describe('getPreset', () => {
    it('should return correct preset by name', () => {
      const gameboy = getPreset('gameboy');
      expect(gameboy.name).toBe('Game Boy DMG');
      expect(gameboy.colors).toHaveLength(4);
    });

    it('should return pico8 preset', () => {
      const pico8 = getPreset('pico8');
      expect(pico8.name).toBe('PICO-8');
    });
  });

  describe('getPresetNames', () => {
    it('should return all preset options including custom', () => {
      const names = getPresetNames();
      expect(names).toHaveLength(8);
      expect(names.map(n => n.value)).toContain('custom');
      expect(names.map(n => n.value)).toContain('gameboy');
      expect(names.map(n => n.value)).toContain('gameboypocket');
      expect(names.map(n => n.value)).toContain('gameboycolor');
      expect(names.map(n => n.value)).toContain('snes');
      expect(names.map(n => n.value)).toContain('nes');
      expect(names.map(n => n.value)).toContain('pico8');
      expect(names.map(n => n.value)).toContain('grayscale');
    });

    it('should have labels for all presets', () => {
      const names = getPresetNames();
      for (const preset of names) {
        expect(preset.label).toBeTruthy();
      }
    });
  });
});
