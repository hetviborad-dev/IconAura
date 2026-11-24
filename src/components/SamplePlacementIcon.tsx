import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import YoutubeIcon from '../assets/icons/simple-icons--youtube.svg';
import { Colors, Radius } from '../constants/design';
import type { WidgetIconShape } from '../types/shortcut';

// Keep this 100×100 outline in sync with the Android widget mask.
const ROUNDED_DIAMOND_PATH = 'M50 0 C65 0 72 9 81 19 C91 28 100 35 100 50 C100 65 91 72 81 81 C72 91 65 100 50 100 C35 100 28 91 19 81 C9 72 0 65 0 50 C0 35 9 28 19 19 C28 9 35 0 50 0 Z';

interface SamplePlacementIconProps {
  size: number;
  shape?: WidgetIconShape | 'square';
}

export default function SamplePlacementIcon({ size, shape }: SamplePlacementIconProps) {
  const isDiamond = shape === 'roundedDiamond';
  const borderRadius = shape === 'circle' ? size / 2 : shape === 'square' ? size / 10 : Radius.sm;

  return (
    <View
      style={[
        styles.icon,
        { width: size, height: size, borderRadius },
        !isDiamond && styles.tile,
      ]}
    >
      {isDiamond && (
        <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
          <Path d={ROUNDED_DIAMOND_PATH} fill={Colors.primary} />
        </Svg>
      )}
      <YoutubeIcon width={size * 0.6} height={size * 0.6} />
    </View>
  );
}

const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center' },
  tile: { backgroundColor: Colors.primary },
});
