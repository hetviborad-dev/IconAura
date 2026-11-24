import type { AppId, ThemeDefinition } from '../types/data';
import catalog from './furCatalog.json';
import { getPalette, pngBase64, validColor, render, renderLogo, type FurCatalogEntry } from './furRenderer';

const entries: Record<string, FurCatalogEntry> = catalog;
const previews = new Map<string, string>();
const previewLimit = 96;
const previewSize = 112;
const shortcutSize = 384;

function entryFor(appId: AppId) {
  return Object.prototype.hasOwnProperty.call(entries, appId) ? entries[appId] : undefined;
}

type FurLayers = Required<NonNullable<Parameters<typeof render>[4]>>;

function getFurLayers(theme: ThemeDefinition): FurLayers {
  const legacyFur = Boolean(theme.fur) && theme.icon.styles === undefined
    && theme.background.styles === undefined;
  return {
    icon: theme.icon.type === 'color' && (theme.icon.styles?.includes('Fur') ?? legacyFur),
    background: theme.background.type === 'color' && (theme.background.styles?.includes('Fur') ?? legacyFur),
  };
}

export function canRenderFur(appId: AppId, theme: ThemeDefinition): boolean {
  const layers = getFurLayers(theme);
  return Boolean(entryFor(appId)) && theme.icon.type === 'color' && theme.background.type === 'color'
    && !theme.icon.styles?.includes('Neon Outline') && (layers.icon || layers.background);
}

export function getFurPalette(appId: AppId, theme: ThemeDefinition) {
  if (theme.themeType === 'catalog' || (theme.themeType === undefined && theme.fur)) {
    return getPalette(entryFor(appId), theme.fur?.appColors?.[appId]);
  }

  const palette = getPalette();
  return {
    icon: validColor(theme.icon.value) ? theme.icon.value : palette.icon,
    background: validColor(theme.background.value) ? theme.background.value : palette.background,
  };
}

export function isLegacyCatalogNeon(theme: Pick<ThemeDefinition, 'icon' | 'background' | 'preview'>): boolean {
  const hasNeon = theme.icon?.styles?.includes('Neon Outline')
    || theme.background?.styles?.includes('Neon Outline');
  return Boolean(hasNeon && /^Experience the Catalog\b.*\baesthetic$/i.test(theme.preview?.subtitle ?? ''));
}

export function getNeonColor(appId: AppId, theme: ThemeDefinition, layer: 'icon' | 'background') {
  const isCatalog = theme.themeType === 'catalog'
    || (theme.themeType === undefined && isLegacyCatalogNeon(theme));
  const value = isCatalog
    ? entryFor(appId)?.[layer]
    : theme[layer].value;
  return validColor(value) ? value : '#F0ABFC';
}

export function getOverlayLogoStyle(appId: AppId, theme: ThemeDefinition): 'fur' | 'neon' | 'glass' | undefined {
  if (!entryFor(appId)) return undefined;
  if (theme.icon.type === 'transparent') return 'glass';
  if (theme.icon.type !== 'color') return undefined;
  if (theme.icon.styles?.includes('Neon Outline')) return 'neon';
  if (theme.background.type !== 'color' && getFurLayers(theme).icon) return 'fur';
}

export function needsLayerImageLoad(appId: AppId, theme: ThemeDefinition): boolean {
  return Boolean(getOverlayLogoStyle(appId, theme))
    || (theme.icon.type === 'transparent' && theme.background.type === 'pattern'
      && theme.background.value.startsWith('http'));
}

export function getOverlayLogoBase64(appId: AppId, theme: ThemeDefinition, capture: boolean) {
  const entry = entryFor(appId);
  const style = getOverlayLogoStyle(appId, theme);
  if (!entry || !style) return undefined;

  const color = style === 'neon' ? getNeonColor(appId, theme, 'icon')
    : style === 'glass' ? '#F5F8FF' : getFurPalette(appId, theme).icon;
  const size = capture ? shortcutSize : previewSize;
  return getPreview(['overlay-logo', appId, style, color].join('/'), capture,
    () => pngBase64(renderLogo(entry, color, size, style), size));
}

export function getFurIconBase64(
  appId: AppId,
  theme: ThemeDefinition,
  shape: 'round' | 'square' | 'widget' = 'round',
  shortcut = false,
): string | undefined {
  const entry = entryFor(appId);
  if (!entry) return undefined;
  const palette = getFurPalette(appId, theme);
  const layers = getFurLayers(theme);
  const key = [appId, palette.icon, palette.background, shape, layers.icon, layers.background].join('/');
  const size = shortcut ? shortcutSize : previewSize;
  return getPreview(key, shortcut, () => pngBase64(render(entry, palette, size, shape, layers), size));
}

function getPreview(key: string, shortcut: boolean, renderImage: () => string) {
  const cached = previews.get(key);
  if (!shortcut && cached) return cached;

  const image = renderImage();
  if (!shortcut) {
    if (previews.size >= previewLimit) {
      const oldest = previews.keys().next().value;
      if (oldest) previews.delete(oldest);
    }
    previews.set(key, image);
  }
  return image;
}
