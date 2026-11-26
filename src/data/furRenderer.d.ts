import type { FurColors } from '../types/data';

export interface FurCatalogEntry extends FurColors {
  name: string;
  mask: string;
}

export function validColor(value: unknown): value is string;
export function getPalette(entry?: FurCatalogEntry, override?: Partial<FurColors>): FurColors;
export function render(entry: FurCatalogEntry | undefined, palette: FurColors, size: number, shape?: 'round' | 'square' | 'widget', layers?: { icon: boolean; background: boolean } | 'background'): Uint8ClampedArray;
export function renderLogo(entry: FurCatalogEntry, color: string, size: number, style: 'fur' | 'neon' | 'glass' | 'plain'): Uint8ClampedArray;
export function renderClay(entry: FurCatalogEntry | undefined, palette: FurColors, size: number, shape?: 'round' | 'square' | 'widget', layers?: { icon: boolean; background: boolean }, leather?: { icon: boolean; background: boolean }, part?: 'icon' | 'background', origami?: { icon: boolean; background: boolean }): Uint8ClampedArray;
export type KeyboardShape = 'square' | 'circle' | 'roundedDiamond';
export function renderKeyboard(entry: FurCatalogEntry, size: number, shape?: KeyboardShape, palette?: Partial<FurColors>): Uint8ClampedArray;
export function scaleIconMask(mask: string, percent: number): string;
export function publishedLogoPaths(mask: string): string[];
export function renderPaperOverlay(size: number, layer: 'icon' | 'background'): Uint8ClampedArray;
export function pngBase64(pixels: Uint8ClampedArray, size: number): string;
