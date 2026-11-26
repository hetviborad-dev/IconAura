import React, { useEffect, useRef } from 'react';
import { View, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Svg, { Circle, Path } from 'react-native-svg';
import { Colors } from '../constants/design';

const TAB_ICON_SIZE = 26;

function WallpaperTabIcon({ color }: { color: string }) {
  return (
    <Svg width={TAB_ICON_SIZE} height={TAB_ICON_SIZE} viewBox="0 0 24 24">
      <Path
        fill={color}
        opacity={0.45}
        d="M5.5 4.5h-1A2.5 2.5 0 0 0 2 7v10a2.5 2.5 0 0 0 2.5 2.5h1zM18.5 4.5h1A2.5 2.5 0 0 1 22 7v10a2.5 2.5 0 0 1-2.5 2.5h-1z"
      />
      <Path
        fill={color}
        fillRule="evenodd"
        d="M10 2h4c4.3 0 5.2 1 5.2 5.2v9.6c0 4.2-.9 5.2-5.2 5.2h-4c-4.3 0-5.2-1-5.2-5.2V7.2C4.8 3 5.7 2 10 2zM10 3.4h4c3.3 0 3.8.5 3.8 3.8v10.5l-.9-.9c-1.1-1.2-2.5-1.3-3.8-.2-.3.2-.5.2-.8-.1l-2.9-3.3c-1-1.2-2.2-1.3-3.2-.3V7.2c0-3.3.5-3.8 3.8-3.8z"
      />
      <Circle cx={13.85} cy={7.35} r={1.85} fill={color} />
    </Svg>
  );
}

function RequestsTabIcon({ color }: { color: string }) {
  return (
    <Svg width={TAB_ICON_SIZE} height={TAB_ICON_SIZE} viewBox="0 0 24 24">
      <Path
        d="M7 3.34a10 10 0 1 1-3.66 3.66 M9 12h6 M12 9v6"
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

export default function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();

  const activeColor = Colors.primary;
  const inactiveColor = Colors.textTertiary;

  const tabBarBg = 'rgba(28, 28, 30, 0.8)'; 

  const translateY = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const activeRouteName = state.routes[state.index].name;

    if (activeRouteName === 'Themes') {
      Animated.timing(translateY, {
        toValue: 150, 
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(translateY, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [state.index, state.routes, translateY]);

  const containerDynamic = { bottom: insets.bottom + 16, transform: [{ translateY }] };
  const tabBarDynamic = { backgroundColor: tabBarBg };

  return (
    <Animated.View
      style={[
        styles.container,
        containerDynamic,
      ]}
    >
      <View style={[styles.tabBar, tabBarDynamic]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const rawLabel = options.tabBarLabel ?? options.title;
          const label = typeof rawLabel === 'function' ? route.name : (rawLabel ?? route.name);
          const isFocused = state.index === index;
          const color = isFocused ? activeColor : inactiveColor;

          
          const iconName = route.name === 'Home'
            ? (isFocused ? 'home-variant' : 'home-variant-outline')
            : route.name === 'Themes'
            ? (isFocused ? 'palette-swatch' : 'palette-swatch-outline')
            : route.name === 'Settings'
            ? (isFocused ? 'cog' : 'cog-outline')
            : (isFocused ? 'help-circle' : 'help-circle-outline');

          return (
            <TouchableOpacity
              key={route.key}
              onPress={() => navigation.navigate(route.name)}
              style={styles.tabItem}
              activeOpacity={0.7}
              accessibilityRole="tab"
              accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
              accessibilityState={{ selected: isFocused }}
            >
              {route.name === 'Wallpapers'
                ? <WallpaperTabIcon color={color} />
                : route.name === 'Requests'
                ? <RequestsTabIcon color={color} />
                : <Icon name={iconName} size={TAB_ICON_SIZE} color={color} />}
            </TouchableOpacity>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  tabBar: {
    flexDirection: 'row',
    height: 64,
    paddingHorizontal: 20,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(150, 150, 150, 0.2)',
    alignItems: 'center',
    width: '100%',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  tabItem: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});