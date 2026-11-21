import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Image,
  Animated,
  Dimensions,
} from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent, ViewProps } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import { ThemeDefinition, AppId } from '../types/data';
import IconCanvas from './IconCanvas';

const { width, height } = Dimensions.get('window');


const DEFAULT_WALLPAPER = require('../assets/images/wallpaper/image.jpeg');

const DOCK_ICON_SIZE = 60;
const DOCK_APPS: AppId[] = ['camera', 'phone', 'messages', 'chrome'];

import { getCloudinaryImageUrl } from '../utils/helpers';

// The package declaration references NativeMethods, which React Native now removes.
const WallpaperMask = MaskedView as unknown as React.ComponentType<ViewProps & {
  maskElement: React.ReactElement;
}>;

interface Props {
  theme: ThemeDefinition;
  onWallpaperScroll?: (offsetX: number) => void;
}

export default function ThemePreviewCard({ theme, onWallpaperScroll }: Props) {
  const [wallpaperIndex, setWallpaperIndex] = useState(0);
  const wallpaperOffset = useRef(new Animated.Value(0)).current;
  const blurredWallpaperOffset = useMemo(() => Animated.multiply(wallpaperOffset, -1), [wallpaperOffset]);
  const isGlass = theme.background.type === 'transparent';


  const wallpapers = (theme.wallpapers && theme.wallpapers.length > 0)
    ? theme.wallpapers.map((w) => getCloudinaryImageUrl(typeof w === 'string' ? w : w.url, 720, 1280))
    : [DEFAULT_WALLPAPER];

  const handleWallpaperScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / width);
    setWallpaperIndex(index);
    onWallpaperScroll?.(offsetX);
  };

  const activeDot = { backgroundColor: 'white' };
  const inactiveDot = { backgroundColor: 'rgba(255,255,255,0.5)' };

  return (
    <View style={styles.container}>
      <View style={styles.backgroundLayer}>
        <Animated.ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onScroll={isGlass ? Animated.event(
            [{ nativeEvent: { contentOffset: { x: wallpaperOffset } } }],
            { useNativeDriver: true, listener: handleWallpaperScroll },
          ) : handleWallpaperScroll}
          scrollEventThrottle={16}
        >
          {wallpapers.map((url, index) => (
            <Image
              key={index}
              source={typeof url === 'string' ? { uri: url } : url}
              style={styles.wallpaper}
              resizeMode="cover"
            />
          ))}
        </Animated.ScrollView>
      </View>

      {isGlass && (
        <WallpaperMask
          style={styles.frostedWallpaper}
          pointerEvents="none"
          maskElement={(
            <View style={styles.wallpaper}>
              <View style={styles.bottomContainer}>
                <View style={styles.dock}>
                  {DOCK_APPS.map(appId => <View key={appId} style={styles.dockMaskTile} />)}
                </View>
              </View>
            </View>
          )}
        >
          {/* Move the blurred copy with the scrolling wallpaper under the stationary tiles. */}
          <Animated.View style={[styles.wallpaperStrip, { transform: [{ translateX: blurredWallpaperOffset }] }]}>
            {wallpapers.map((url, index) => (
              <Image
                key={index}
                source={typeof url === 'string' ? { uri: url } : url}
                style={styles.wallpaper}
                resizeMode="cover"
                blurRadius={16}
              />
            ))}
          </Animated.View>
        </WallpaperMask>
      )}

      <View style={styles.uiLayer}>
        <View style={styles.bottomContainer}>
          {wallpapers.length > 1 && (
            <View style={styles.pageIndicator}>
              {wallpapers.map((_, index) => (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    wallpaperIndex === index ? activeDot : inactiveDot,
                  ]}
                />
              ))}
            </View>
          )}

          <View style={styles.dock}>
            {DOCK_APPS.map((appId) => (
              <View key={appId} style={styles.dockAppContainer}>
                <IconCanvas appId={appId} theme={theme} size={DOCK_ICON_SIZE} />
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: width,
    height: height,
    backgroundColor: 'black',
  },
  backgroundLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 1,
  },
  wallpaper: {
    width: width,
    height: height,
  },
  frostedWallpaper: {
    ...StyleSheet.absoluteFill,
    zIndex: 2,
  },
  wallpaperStrip: {
    flexDirection: 'row',
  },
  uiLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    pointerEvents: 'box-none',
  },
  bottomContainer: {
    position: 'absolute',
    bottom: height * 0.08,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 15,
  },
  pageIndicator: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginBottom: 20,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dock: {
    flexDirection: 'row',
    padding: 12,
    gap: 30,
  },
  dockMaskTile: {
    width: DOCK_ICON_SIZE,
    height: DOCK_ICON_SIZE,
    borderRadius: DOCK_ICON_SIZE * 0.22,
    backgroundColor: 'black',
  },
  dockAppContainer: {
    width: DOCK_ICON_SIZE,
    height: DOCK_ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
