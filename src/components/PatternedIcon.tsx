
import React, { memo, useRef } from 'react';
import { Image as NativeImage, StyleSheet, View } from 'react-native';
import {
  Svg,
  Defs,
  Pattern,
  Image,
  Mask,
  Rect,
  G,
} from 'react-native-svg';

import PublishedLogo from './PublishedLogo';
import type { AppId } from '../types/data';
import { APP_ICON_COMPONENTS } from '../data/app-icons';
import type { ImageSourcePropType } from 'react-native';

interface PatternedIconProps {
  appId: AppId;
  patternImage: ImageSourcePropType;
  size: number;
  publishedMask?: string;
  paperUri?: string;
  onLoad?: () => void;
  onError?: () => void;
}

const PatternedIcon = memo(function PatternedIconComponent({
  appId,
  patternImage,
  size,
  publishedMask,
  paperUri,
  onLoad,
  onError,
}: PatternedIconProps) {
  const loaded = useRef({ pattern: false, paper: false });
  function markLoaded(layer: 'pattern' | 'paper') {
    loaded.current[layer] = true;
    if (loaded.current.pattern && loaded.current.paper) onLoad?.();
  }
  const rawIcon = APP_ICON_COMPONENTS[appId];
  const Icon = typeof rawIcon === 'function' ? rawIcon : (rawIcon as any)?.default;

  if (!publishedMask && typeof Icon !== 'function') {
    console.error(
      `SVG icon for "${appId}" did not resolve to a component.`
    );
    return null;
  }

  
  const uniqueId = `pattern-${appId}-${size}`;
  const maskId = `mask-${appId}-${size}`;

  const pattern = (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
    >
      {!paperUri && <Defs>
        <Pattern
          id={uniqueId}
          patternUnits="userSpaceOnUse"
          width={size}
          height={size}
        >
          <Image
            href={patternImage}
            width={size}
            height={size}
            preserveAspectRatio="xMidYMid slice"
          />
        </Pattern>
      </Defs>}

      {}
      <Mask
  id={maskId}
  x="0"
  y="0"
  width={size}
  height={size}
  maskUnits="userSpaceOnUse"
>
  {publishedMask ? (
    <PublishedLogo mask={publishedMask} size={size / 1.5} color="white" />
  ) : (
    <>
      <Rect width={size} height={size} fill="black" />
      <G fill="white" color="white">
        <Icon width={size} height={size} fill="white" color="white" />
      </G>
    </>
  )}
</Mask>

      {paperUri ? (
        <G mask={`url(#${maskId})`}>
          <Image href={patternImage} width={size} height={size} preserveAspectRatio="xMidYMid slice" />
          <Image href={{ uri: paperUri }} width={size} height={size} preserveAspectRatio="none" />
        </G>
      ) : (
        <Rect width={size} height={size} fill={`url(#${uniqueId})`} mask={`url(#${maskId})`} />
      )}
    </Svg>
  );

  if (!paperUri || !onLoad) return pattern;

  // Native Image reports readiness for cached sources too. Keep these loads outside
  // the SVG mask and use the mask's own compositing layer for the visible artwork.
  return (
    <View style={{ width: size, height: size }}>
      <NativeImage source={patternImage} style={styles.preload} resizeMethod="none" fadeDuration={0}
        onLoad={() => markLoaded('pattern')} onError={onError} />
      <NativeImage source={{ uri: paperUri }} style={styles.preload} resizeMethod="none" fadeDuration={0}
        onLoad={() => markLoaded('paper')} onError={onError} />
      {pattern}
    </View>
  );
});

const styles = StyleSheet.create({
  preload: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});

export default PatternedIcon;
