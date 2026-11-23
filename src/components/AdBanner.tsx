import React from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { currentAdIds } from '../constants/ads';
import { Spacing } from '../constants/design';
import { useSubscription } from '../context/SubscriptionContext';

const BANNER_WIDTH = 320;
const BANNER_HEIGHT = 50;
const requestOptions = { requestNonPersonalizedAdsOnly: true };

export default function AdBanner() {
  const { isPremium, loading } = useSubscription();
  const { width } = useWindowDimensions();
  const { left, right } = useSafeAreaInsets();

  if (loading || isPremium || width - left - right < BANNER_WIDTH) return null;

  return (
    <View style={styles.container}>
      <BannerAd
        unitId={currentAdIds.banner}
        size={BannerAdSize.BANNER}
        requestOptions={requestOptions}
        onAdFailedToLoad={error => {
          if (__DEV__) console.warn('Banner failed to load:', error.code);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: BANNER_HEIGHT + Spacing.md * 2,
  },
});
