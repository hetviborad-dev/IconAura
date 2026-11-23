import React, { memo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  type NativeAd,
  NativeAdView,
  NativeAsset,
  NativeAssetType,
  NativeMediaView,
} from 'react-native-google-mobile-ads';
import { Colors, Radius, Spacing, Typography } from '../constants/design';

const WallpaperNativeAd = memo(function WallpaperNativeAdCard({ ad }: { ad: NativeAd }) {
  return (
    <NativeAdView nativeAd={ad} style={styles.card}>
      <Text style={styles.attribution}>AD</Text>

      {ad.mediaContent && <NativeMediaView resizeMode="contain" style={styles.media} />}

      <View style={styles.summary}>
        {ad.icon && (
          <NativeAsset assetType={NativeAssetType.ICON}>
            <Image source={{ uri: ad.icon.url }} style={styles.icon} />
          </NativeAsset>
        )}
        <View style={styles.copy}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={styles.headline}>{ad.headline}</Text>
          </NativeAsset>
          {!!ad.body && (
            <NativeAsset assetType={NativeAssetType.BODY}>
              <Text style={styles.body}>{ad.body}</Text>
            </NativeAsset>
          )}
        </View>
      </View>

      {!!ad.callToAction && (
        <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
          <Text style={styles.callToAction}>{ad.callToAction}</Text>
        </NativeAsset>
      )}
    </NativeAdView>
  );
});

export default WallpaperNativeAd;

const styles = StyleSheet.create({
  card: {
    marginHorizontal: Spacing.md,
    marginVertical: Spacing.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  attribution: {
    alignSelf: 'flex-start',
    marginRight: 32,
    minHeight: 24,
    minWidth: 32,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.xs,
    backgroundColor: Colors.warning,
    color: Colors.background,
    fontSize: Typography.sizes.bodySmall,
    fontWeight: '700',
    textAlign: 'center',
    textAlignVertical: 'center',
  },
  media: {
    width: '100%',
    aspectRatio: 16 / 9,
    minHeight: 120,
    maxHeight: 220,
    backgroundColor: Colors.background,
    borderRadius: Radius.sm,
    overflow: 'hidden',
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: Radius.sm,
  },
  copy: {
    flex: 1,
    gap: Spacing.xs,
  },
  headline: {
    color: Colors.textPrimary,
    fontSize: Typography.sizes.body,
    fontWeight: '700',
  },
  body: {
    color: Colors.textSecondary,
    fontSize: Typography.sizes.bodySmall,
  },
  callToAction: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
    borderRadius: Radius.sm,
    backgroundColor: Colors.primary,
    color: Colors.textPrimary,
    fontSize: Typography.sizes.bodySmall,
    fontWeight: '700',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
});
