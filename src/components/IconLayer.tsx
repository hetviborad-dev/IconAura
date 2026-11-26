import React from 'react';
import PublishedLogo from './PublishedLogo';
import { hasPublishedArtwork } from '../data/furIcons';
import type { PublishedIcon } from '../data/publishedIcons';
import type { AppId } from '../types/data';
import type { ThemeLayer } from '../types/data';
import { APP_ICON_COMPONENTS } from '../data/app-icons';
import PatternedIcon from './PatternedIcon';

interface IconLayerProps {
  appId: AppId;
  layer: ThemeLayer;
  size: number;
  publishedEntry?: PublishedIcon;
  paperUri?: string;
  onPatternLoad?: () => void;
  onPatternError?: () => void;
}

export default function IconLayer({ appId, layer, size, publishedEntry, paperUri, onPatternLoad, onPatternError }: IconLayerProps) {
  
  const publishedMask = publishedEntry && hasPublishedArtwork(appId, publishedEntry.mask)
    ? publishedEntry.mask : undefined;
  if (layer.type === 'pattern') {
    const patternUrl = layer.value.startsWith('http') ? layer.value : null;

    if (!patternUrl) {
      console.warn(`Icon pattern URL not found in layer value: ${layer.value}`);
      return null;
    }

    return <PatternedIcon appId={appId} patternImage={{ uri: patternUrl }} size={publishedMask ? size * 1.5 : size} publishedMask={publishedMask} paperUri={paperUri} onLoad={onPatternLoad} onError={onPatternError} />;
  }

  
  if (!appId) return null;
  const color = layer.type === 'transparent' ? 'rgba(255, 255, 255, 0.38)' : layer.value;
  if (publishedMask) {
    return <PublishedLogo mask={publishedMask} size={size} color={color} />;
  }
  const rawIcon = APP_ICON_COMPONENTS[appId];
  const Icon = typeof rawIcon === 'function' ? rawIcon : (rawIcon as any)?.default;
  if (typeof Icon !== 'function') {
    console.warn(`SVG icon for "${appId}" did not resolve to a component.`);
    return null;
  }

  // Render alpha in the SVG paint so shortcut capture keeps the pattern under the logo.
  return (
    <Icon
      width={size}
      height={size}
      color={color}
      fill={color}
    />
  );
}
