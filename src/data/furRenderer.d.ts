import type { FurColors } from '../types/data';

export interface FurCatalogEntry extends FurColors {
  name: string;
  mask: string;
}

export function validColor(value: unknown): value is string;
export function getPalette(entry?: FurCatalogEntry, override?: Partial<FurColors>): FurColors;
export function render(entry: FurCatalogEntry, palette: FurColors, size: number, shape?: 'round' | 'square' | 'widget', layers?: { icon: boolean; background: boolean }): Uint8ClampedArray;
export function renderLogo(entry: FurCatalogEntry, color: string, size: number, style: 'fur' | 'neon' | 'glass'): Uint8ClampedArray;
export function pngBase64(pixels: Uint8ClampedArray, size: number): string;
