import React from 'react';
import { View, Image, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { ThemeBackground } from '../types/data';

interface BackgroundLayerProps {
  layer: ThemeBackground;
  size: number;
  borderRadius: number;
  onLoad?: () => void;
  onError?: () => void;
}

export default function BackgroundLayer({ layer, size, borderRadius, onLoad, onError }: BackgroundLayerProps) {
  if (layer.type === 'transparent') {
    const radius = (borderRadius / size) * 100;
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100" style={styles.canvas}>
        <Defs>
          <LinearGradient id="glassFill" x1="8%" y1="0%" x2="86%" y2="100%">
            <Stop offset="0" stopColor="#F5F8FF" stopOpacity={0.52} />
            <Stop offset="0.52" stopColor="#E0E9FF" stopOpacity={0.11} />
            <Stop offset="1" stopColor="#C8D5F4" stopOpacity={0.28} />
          </LinearGradient>
          <LinearGradient id="glassRim" x1="0%" y1="0%" x2="88%" y2="100%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.82} />
            <Stop offset="0.48" stopColor="#FFFFFF" stopOpacity={0.18} />
            <Stop offset="1" stopColor="#101B36" stopOpacity={0.34} />
          </LinearGradient>
        </Defs>
        <Rect width={100} height={100} rx={radius} fill="url(#glassFill)" />
        <Rect
          x={0.65}
          y={0.65}
          width={98.7}
          height={98.7}
          rx={Math.max(0, radius - 0.65)}
          fill="none"
          stroke="url(#glassRim)"
          strokeWidth={1.5}
        />
      </Svg>
    );
  }

  if (layer.type === 'color') {
    const colorStyle = { backgroundColor: layer.value };
    return <View style={[styles.canvas, colorStyle]} />;
  }

  const sizeStyle = { width: size, height: size };
  const patternUrl = layer.value.startsWith('http') ? layer.value : null;

  if (!patternUrl) {
    console.warn(`Background pattern URL not found in layer value: ${layer.value}`);
    const fallbackStyle = { backgroundColor: '#eee' };
    return <View style={[styles.canvas, fallbackStyle]} />;
  }

  return (
    <Image
      source={{ uri: patternUrl }}
      style={[styles.canvas, sizeStyle]}
      resizeMode="cover"
      fadeDuration={onLoad ? 0 : undefined}
      onLoad={onLoad}
      onError={onError}
    />
  );
}

const styles = StyleSheet.create({
  canvas: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
});
