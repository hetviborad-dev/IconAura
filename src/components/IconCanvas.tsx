import React, { useMemo } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import type { AppId } from '../types/data';
import type { ThemeDefinition } from '../types/data';
import BackgroundLayer from './BackgroundLayer';
import IconLayer from './IconLayer';
import Svg, { Rect } from 'react-native-svg';
import { canRenderFur, getNeonColor, getOverlayLogoBase64 } from '../data/furIcons';
import FurIcon from './FurIcon';

interface IconCanvasProps {
  appId: AppId;
  theme: ThemeDefinition;
  size: number;
  isCapture?: boolean;
  shape?: 'round' | 'square' | 'widget';
  onLayersReady?: (error?: Error) => void;
}

export default function IconCanvas({ appId, theme, size, isCapture = false, shape, onLayersReady }: IconCanvasProps) {

  const logo = useMemo(() => getOverlayLogoBase64(appId, theme, isCapture), [appId, theme, isCapture]);
  const hasPatternImage = theme.background.type === 'pattern' && theme.background.value.startsWith('http');
  const waitForBackground = hasPatternImage && Boolean(logo || theme.icon.type === 'transparent');
  const layerKey = logo || waitForBackground ? JSON.stringify([
    appId, theme.background.value, theme.icon, theme.fur?.appColors?.[appId], isCapture,
  ]) : undefined;
  const loaded = useMemo(() => ({ background: !waitForBackground, logo: !logo }), [layerKey, logo, waitForBackground]);

  function markLoaded(layer: 'background' | 'logo') {
    loaded[layer] = true;
    if (loaded.background && loaded.logo) onLayersReady?.();
  }

  const isGlass = theme.background.type === 'transparent';
  const borderRadius = useMemo(() => {
    if (shape === 'widget') return 0;
    if (shape === 'square') return size * 0.1;
    return isCapture && !isGlass ? 0 : size * 0.22;
  }, [shape, size, isCapture, isGlass]);

  if (canRenderFur(appId, theme)) {
    return <FurIcon appId={appId} theme={theme} size={size} shape={shape} />;
  }

  return (
    <View key={layerKey} style={[
      styles.container,
      {
        width: size,
        height: size,
        borderRadius: borderRadius
      }
    ]}>
      <BackgroundLayer
        layer={theme.background}
        size={size}
        borderRadius={borderRadius}
        onLoad={waitForBackground && onLayersReady ? () => markLoaded('background') : undefined}
        onError={waitForBackground && onLayersReady ? () => onLayersReady?.(new Error('Pattern background failed to load')) : undefined}
      />
      {theme.background.styles?.includes('Neon Outline') && (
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
            onLoad={onLayersReady ? () => markLoaded('logo') : undefined}
            onError={onLayersReady ? () => onLayersReady(new Error('Styled icon failed to load')) : undefined}
          />
        ) : (
          <IconLayer appId={appId} layer={theme.icon} size={size * 0.6} />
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
