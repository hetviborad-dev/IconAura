import type { AppId, ThemeDefinition, ThemeLayer } from '../types/data';
import catalog from './furCatalog.json';
import { getPublishedIcon } from './publishedIcons';
import { getPalette, pngBase64, validColor, render, renderClay, renderKeyboard, renderLogo, renderPaperOverlay, type FurCatalogEntry, type KeyboardShape } from './furRenderer';

const entries: Record<string, FurCatalogEntry> = catalog;
const previews = new Map<string, string>();
const previewLimit = 96;
const previewSize = 112;
const shortcutSize = 384;

function entryFor(appId: AppId) {
  const published = getPublishedIcon(appId);
  if (published) return published.hidden ? undefined : published;
  return Object.prototype.hasOwnProperty.call(entries, appId) ? entries[appId] : undefined;
}

export function hasPublishedArtwork(appId: AppId, mask: string): boolean {
  return entries[appId]?.mask !== mask;
}

type FurLayers = { icon: boolean; background: boolean };

function getFurLayers(theme: ThemeDefinition): FurLayers {
  const legacyFur = Boolean(theme.fur) && theme.icon.styles === undefined
    && theme.background.styles === undefined;
  return {
    icon: theme.icon.type === 'color' && (theme.icon.styles?.includes('Fur') ?? legacyFur),
    background: theme.background.type === 'color' && (theme.background.styles?.includes('Fur') ?? legacyFur),
  };
}

function getMaterialLayers(theme: ThemeDefinition, style: 'Clay' | 'Crocodile' | 'Origami'): FurLayers {
  return {
    icon: theme.icon.type === 'color' && Boolean(theme.icon.styles?.includes(style)),
    background: theme.background.type === 'color' && Boolean(theme.background.styles?.includes(style)),
  };
}

function hasKeyboard(theme: ThemeDefinition): boolean {
  return (theme.background.type === 'color' && Boolean(theme.background.styles?.includes('Keyboard')))
    || (theme.icon.type === 'color' && Boolean(theme.icon.styles?.includes('Keyboard')));
}

export function canRenderTexturedIcon(appId: AppId, theme: ThemeDefinition): boolean {
  const fur = getFurLayers(theme);
  const clay = getMaterialLayers(theme, 'Clay');
  const leather = getMaterialLayers(theme, 'Crocodile');
  const paper = getMaterialLayers(theme, 'Origami');
  return Boolean(entryFor(appId)) && theme.icon.type === 'color' && theme.background.type === 'color'
    && !hasKeyboard(theme) && !theme.icon.styles?.includes('Neon Outline')
    && (!(leather.icon || leather.background || paper.icon || paper.background) || (
      !fur.icon && !fur.background && !theme.background.styles?.includes('Neon Outline')
    )) && (fur.icon || fur.background || clay.icon || clay.background || leather.icon || leather.background || paper.icon || paper.background);
}

export function getFurPalette(appId: AppId, theme: ThemeDefinition) {
  if (theme.themeType === 'catalog' || (theme.themeType === undefined && (theme.fur || isLegacyCatalogStyle(theme)))) {
    return getPalette(entryFor(appId), theme.fur?.appColors?.[appId]);
  }

  const palette = getPalette();
  return {
    icon: validColor(theme.icon.value) ? theme.icon.value : palette.icon,
    background: validColor(theme.background.value) ? theme.background.value : palette.background,
  };
}

export function isLegacyCatalogStyle(theme: Pick<ThemeDefinition, 'icon' | 'background' | 'preview'>): boolean {
  const hasCatalogStyle = [theme.icon, theme.background].some(layer =>
    layer?.styles?.some(style => style === 'Neon Outline' || style === 'Clay' || style === 'Crocodile' || style === 'Origami'));
  return Boolean(hasCatalogStyle && /^Experience the Catalog\b.*\baesthetic$/i.test(theme.preview?.subtitle ?? ''));
}

export function getNeonColor(appId: AppId, theme: ThemeDefinition, layer: 'icon' | 'background') {
  const isCatalog = theme.themeType === 'catalog'
    || (theme.themeType === undefined && isLegacyCatalogStyle(theme));
  const value = isCatalog
    ? entryFor(appId)?.[layer]
    : theme[layer].value;
  return validColor(value) ? value : '#F0ABFC';
}

function getLayeredMaterial(theme: ThemeDefinition, layer: 'icon' | 'background') {
  const leather = getMaterialLayers(theme, 'Crocodile');
  const paper = getMaterialLayers(theme, 'Origami');
  if (!leather.icon && !leather.background && !paper.icon && !paper.background && !hasKeyboard(theme)) return undefined;
  if (paper[layer]) return 'origami';
  if (leather[layer]) return 'crocodile';
  if (getMaterialLayers(theme, 'Clay')[layer]) return 'clay';
  if (getFurLayers(theme)[layer]) return 'fur';
}

export function getOverlayBackgroundBase64(
  appId: AppId, theme: ThemeDefinition, shape: 'round' | 'square' | 'widget', capture: boolean,
) {
  const material = getLayeredMaterial(theme, 'background');
  if (!material || canRenderTexturedIcon(appId, theme)) return undefined;

  const palette = getFurPalette(appId, theme);
  const size = capture ? shortcutSize : previewSize;
  return getPreview(['overlay-background', material, palette.background, shape].join('/'), capture, () => {
    const layers = { icon: false, background: true };
    const pixels = material === 'fur' ? render(undefined, palette, size, shape, 'background')
      : renderClay(undefined, palette, size, shape, layers, material === 'crocodile' ? layers : undefined, 'background', material === 'origami' ? layers : undefined);
    return pngBase64(pixels, size);
  });
}

export function getOverlayLogoStyle(appId: AppId, theme: ThemeDefinition): 'fur' | 'neon' | 'glass' | 'clay' | 'crocodile' | 'origami' | 'keyboard' | undefined {
  if (!entryFor(appId)) return undefined;
  if (hasKeyboard(theme)) return 'keyboard';
  if (theme.icon.type === 'transparent') return 'glass';
  if (theme.icon.type !== 'color') return undefined;
  if (theme.icon.styles?.includes('Neon Outline')) return 'neon';
  if (!canRenderTexturedIcon(appId, theme)) {
    const material = getLayeredMaterial(theme, 'icon');
    if (material) return material;
  }
  if (theme.background.type !== 'color' && getFurLayers(theme).icon) return 'fur';
}

export function hasOrigamiPattern(layer: ThemeLayer) {
  return layer.type === 'pattern' && /^https?:\/\//i.test(layer.value) && Boolean(layer.styles?.includes('Origami'));
}

export function getOrigamiPatternUri(layer: 'icon' | 'background', capture: boolean) {
  const size = capture ? shortcutSize : previewSize;
  return getPreview(`origami-pattern/${layer}/${size}`, false,
    () => 'data:image/png;base64,' + pngBase64(renderPaperOverlay(size, layer), size));
}

export function needsLayerImageLoad(appId: AppId, theme: ThemeDefinition): boolean {
  return Boolean(getOverlayLogoStyle(appId, theme))
    || hasOrigamiPattern(theme.icon) || hasOrigamiPattern(theme.background)
    || (!canRenderTexturedIcon(appId, theme) && Boolean(getLayeredMaterial(theme, 'background')))
    || (theme.icon.type === 'transparent' && theme.background.type === 'pattern'
      && theme.background.value.startsWith('http'));
}

export function getOverlayLogoBase64(
  appId: AppId, theme: ThemeDefinition, capture: boolean, keyboardShape: KeyboardShape = 'square',
) {
  const entry = entryFor(appId);
  const style = getOverlayLogoStyle(appId, theme);
  if (!entry || !style) return undefined;

  const size = capture ? shortcutSize : previewSize;
  if (style === 'keyboard') {
    const custom = theme.themeType !== 'catalog' && theme.background.styles?.includes('Keyboard');
    const palette = custom ? {
      background: theme.background.value,
      icon: theme.icon.type === 'color' ? theme.icon.value : undefined,
    } : undefined;
    return getPreview(['keyboard', appId, getPublishedIcon(appId)?.mask, keyboardShape, palette?.background ?? entry.background, palette?.icon ?? entry.icon].join('/'), capture,
      () => pngBase64(renderKeyboard(entry, size, keyboardShape, palette), size));
  }

  const color = style === 'neon' ? getNeonColor(appId, theme, 'icon')
    : style === 'glass' ? '#F5F8FF' : getFurPalette(appId, theme).icon;
  return getPreview(['overlay-logo', appId, getPublishedIcon(appId)?.mask, style, color].join('/'), capture, () => {
    const layers = { icon: true, background: false };
    const pixels = style === 'crocodile' || style === 'clay' || style === 'origami'
      ? renderClay(entry, getFurPalette(appId, theme), size, 'round', layers,
        style === 'crocodile' ? layers : undefined, 'icon', style === 'origami' ? layers : undefined)
      : renderLogo(entry, color, size, style);
    return pngBase64(pixels, size);
  });
}

export function getTexturedIconBase64(
  appId: AppId,
  theme: ThemeDefinition,
  shape: 'round' | 'square' | 'widget' = 'round',
  shortcut = false,
): string | undefined {
  const entry = entryFor(appId);
  if (!entry) return undefined;
  const palette = getFurPalette(appId, theme);
  const fur = getFurLayers(theme);
  const clay = getMaterialLayers(theme, 'Clay');
  const leather = getMaterialLayers(theme, 'Crocodile');
  const paper = getMaterialLayers(theme, 'Origami');
  const usesLeather = leather.icon || leather.background;
  const usesPaper = paper.icon || paper.background;
  const usesClay = (clay.icon || clay.background) && !fur.icon && !fur.background;
  const material = usesPaper ? 'origami' : usesLeather ? 'crocodile' : usesClay ? 'clay' : 'fur';
  const layers = material === 'fur' ? fur : {
    icon: clay.icon || leather.icon || paper.icon,
    background: clay.background || leather.background || paper.background,
  };
  const key = [appId, getPublishedIcon(appId)?.mask, palette.icon, palette.background, shape, material,
    layers.icon, layers.background, leather.icon, leather.background, paper.icon, paper.background].join('/');
  const size = shortcut ? shortcutSize : previewSize;
  return getPreview(key, shortcut, () => {
    const pixels = material === 'fur' ? render(entry, palette, size, shape, layers)
      : renderClay(entry, palette, size, shape, layers, usesLeather ? leather : undefined, undefined, usesPaper ? paper : undefined);
    return pngBase64(pixels, size);
  });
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
