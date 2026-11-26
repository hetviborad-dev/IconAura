import React, { useMemo, useSyncExternalStore } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import type { AppId } from '../types/data';
import type { KeyboardShape } from '../data/furRenderer';
import type { ThemeDefinition } from '../types/data';
import BackgroundLayer from './BackgroundLayer';
import IconLayer from './IconLayer';
import Svg, { Rect } from 'react-native-svg';
import { canRenderTexturedIcon, getFurPalette, getNeonColor, getOverlayBackgroundBase64, getOverlayLogoBase64, getOverlayLogoStyle, getOrigamiPatternUri, hasOrigamiPattern } from '../data/furIcons';
import FurIcon from './FurIcon';
import { getPublishedIcon, subscribePublishedIcons } from '../data/publishedIcons';

interface IconCanvasProps {
  appId: AppId;
  theme: ThemeDefinition;
  size: number;
  isCapture?: boolean;
  shape?: 'round' | 'square' | 'widget';
  keyboardShape?: KeyboardShape;
  onLayersReady?: (error?: Error) => void;
}

export default function IconCanvas({ appId, theme, size, isCapture = false, shape, keyboardShape = isCapture ? 'circle' : 'square', onLayersReady }: IconCanvasProps) {

  const getPublishedEntry = () => getPublishedIcon(appId);
  const publishedEntry = useSyncExternalStore(subscribePublishedIcons, getPublishedEntry);
  const logo = useMemo(() => getOverlayLogoBase64(appId, theme, isCapture, keyboardShape),
    [appId, theme, isCapture, keyboardShape, publishedEntry]);
  const keycapOnly = getOverlayLogoStyle(appId, theme) === 'keyboard';
  const background = useMemo(() => keycapOnly ? undefined
    : getOverlayBackgroundBase64(appId, theme, shape ?? 'round', isCapture),
    [appId, theme, shape, isCapture, keycapOnly, publishedEntry]);
  const hasPatternImage = !keycapOnly && theme.background.type === 'pattern' && theme.background.value.startsWith('http');
  const paperBackground = !keycapOnly && hasOrigamiPattern(theme.background);
  const paperIcon = !keycapOnly && hasOrigamiPattern(theme.icon);
  const waitForBackground = Boolean(background) || paperBackground
    || (hasPatternImage && Boolean(logo || theme.icon.type === 'transparent'));
  const waitForLogo = Boolean(logo) || paperIcon;
  const layerKey = waitForLogo || waitForBackground ? JSON.stringify([
    appId, theme.background, theme.icon, theme.themeType, theme.fur?.appColors?.[appId], isCapture, shape, keyboardShape,
  ]) : undefined;
  const loaded = useMemo(() => ({
    background: !waitForBackground, paper: !paperBackground, logo: !waitForLogo,
  }), [layerKey, logo, waitForBackground, paperBackground, waitForLogo]);

  function markLoaded(layer: keyof typeof loaded) {
    loaded[layer] = true;
    if (loaded.background && loaded.paper && loaded.logo) onLayersReady?.();
  }

  const isGlass = theme.background.type === 'transparent';
  const borderRadius = useMemo(() => {
    if (shape === 'widget') return 0;
    if (shape === 'square') return size * 0.1;
    return isCapture && !isGlass ? 0 : size * 0.22;
  }, [shape, size, isCapture, isGlass]);

  if (publishedEntry?.hidden) return null;

  if (canRenderTexturedIcon(appId, theme)) {
    return <FurIcon appId={appId} theme={theme} size={size} shape={shape} publishedMask={publishedEntry?.mask} />;
  }

  const palette = (background || (publishedEntry && theme.themeType === 'catalog') || theme.icon.styles?.some(style => style === 'Crocodile' || style === 'Origami'))
    ? getFurPalette(appId, theme) : undefined;
  const icon = palette && theme.icon.type === 'color' ? { ...theme.icon, value: palette.icon } : theme.icon;
  const backgroundLayer = palette && theme.background.type === 'color'
    ? { ...theme.background, value: palette.background } : theme.background;
  return (
    <View key={layerKey} style={[
      styles.container,
      {
        width: size,
        height: size,
        borderRadius: borderRadius
      }
    ]}>
      {!keycapOnly && (background ? (
        <Image
          source={{ uri: `data:image/png;base64,${background}` }}
          style={[StyleSheet.absoluteFill, { width: size, height: size }]}
          fadeDuration={isCapture ? 0 : undefined}
          onLoad={onLayersReady ? () => markLoaded('background') : undefined}
          onError={onLayersReady ? () => onLayersReady(new Error('Styled background failed to load')) : undefined}
        />
      ) : (
        <BackgroundLayer
          layer={backgroundLayer}
          size={size}
          borderRadius={borderRadius}
          onLoad={waitForBackground && onLayersReady ? () => markLoaded('background') : undefined}
          onError={waitForBackground && onLayersReady ? () => onLayersReady(new Error('Pattern background failed to load')) : undefined}
        />
      ))}
      {paperBackground && (
        <Image
          source={{ uri: getOrigamiPatternUri('background', isCapture) }}
          style={[StyleSheet.absoluteFill, { width: size, height: size }]}
          resizeMode="stretch"
          fadeDuration={isCapture ? 0 : undefined}
          onLoad={onLayersReady ? () => markLoaded('paper') : undefined}
          onError={onLayersReady ? () => onLayersReady(new Error('Origami folds failed to load')) : undefined}
        />
      )}
      {!keycapOnly && theme.background.styles?.includes('Neon Outline') && (
        <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <Rect x={3} y={3} width={94} height={94} rx={Math.max(0, borderRadius / size * 100 - 3)}
            fill="none" stroke={getNeonColor(appId, theme, 'background')} strokeWidth={6} opacity={0.5} />
          <Rect x={3} y={3} width={94} height={94} rx={Math.max(0, borderRadius / size * 100 - 3)}
            fill="none" stroke="#FFF" strokeWidth={1} opacity={0.8} />
        </Svg>
      )}
      <View style={styles.iconWrapper}>
        {logo ? (
          <Image
            source={{ uri: `data:image/png;base64,${logo}` }}
            style={{ width: size, height: size }}
            fadeDuration={isCapture ? 0 : undefined}
            onLoad={onLayersReady ? () => markLoaded('logo') : undefined}
            onError={onLayersReady ? () => onLayersReady(new Error('Styled icon failed to load')) : undefined}
          />
        ) : (
          <IconLayer
            appId={appId} layer={icon} size={size * 0.6} publishedEntry={publishedEntry}
            paperUri={paperIcon ? getOrigamiPatternUri('icon', isCapture) : undefined}
            onPatternLoad={paperIcon && onLayersReady ? () => markLoaded('logo') : undefined}
            onPatternError={paperIcon && onLayersReady ? () => onLayersReady(new Error('Origami icon pattern failed to load')) : undefined}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  iconWrapper: {
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
