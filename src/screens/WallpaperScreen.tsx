import React, { memo, useState, useCallback, useMemo } from 'react';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { useNativeAd } from 'react-native-google-mobile-ads';
import {
  View,
  FlatList,
  Image,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'react-native';
import { Colors, Spacing, Typography, Layout, Radius } from '../constants/design';
import { currentAdIds } from '../constants/ads';
import { RootStackParamList } from '../types/navigation';
import { fetchPublicThemes } from '../services/themeService';
import { useSubscription } from '../context/SubscriptionContext';
import type { ThemeDefinition } from '../types/data';
import WallpaperSelectionModal from '../components/WallpaperSelectionModal';
import WallpaperNativeAd from '../components/WallpaperNativeAd';
import Skeleton from '../components/Skeleton';
import Icon from 'react-native-vector-icons/Ionicons';
import { getCloudinaryImageUrl } from '../utils/helpers';
import { getWallpaperUnlockKey, loadWallpaperUnlocks } from '../services/local/wallpaperUnlockStorage';
import FontText from '../components/FontText';

interface WallpaperItem {
  url: string;
  preview?: string;
  theme: ThemeDefinition;
}

function LoadingSkeleton() {
  return (
    <FlatList
      data={[...Array(12)]}
      renderItem={() => (
        <View style={styles.wallpaperContainer}>
          <Skeleton borderRadius={Radius.sm} />
        </View>
      )}
      keyExtractor={(_, index) => `skeleton-${index}`}
      numColumns={2}
      contentContainerStyle={styles.grid}
      showsVerticalScrollIndicator={false}
      scrollEnabled={false}
      pointerEvents="none"
    />
  );
}

function flattenThemes(themes: ThemeDefinition[]): WallpaperItem[] {
  const items: WallpaperItem[] = [];
  themes.forEach(theme => {
    (theme.wallpapers || []).forEach(asset => {
      items.push({
        url: typeof asset === 'string' ? asset : asset.url,
        preview: typeof asset === 'string' ? undefined : asset.preview,
        theme,
      });
    });
  });
  return items;
}
const PAGE_SIZE = 20;
const WALLPAPERS_PER_ROW = 2;
const AD_AFTER_ROWS = 3;
const INITIAL_AD_WINDOW = { first: AD_AFTER_ROWS, last: AD_AFTER_ROWS };
const WALLPAPER_HEADER = {
  uri: 'https://res.cloudinary.com/q1mpw8j0/image/upload/v1795249878/59d85fdf5cd9aea7802a4b926ed2dd2b.jpg',
};

type WallpaperGridRow = {
  key: string;
  position: number;
  items: WallpaperItem[];
};

const WallpaperAdSlot = memo(function WallpaperAdSlotView({
  adUnitId,
  autoLoad,
}: {
  adUnitId: string;
  autoLoad: boolean;
}) {
  const { nativeAd } = useNativeAd({ adUnitId, autoLoad });
  return nativeAd ? <WallpaperNativeAd ad={nativeAd} /> : null;
});

const WallpaperTile = memo(function WallpaperTileView({
  item,
  isPremium,
  isUnlocked,
  onSelect,
}: {
  item: WallpaperItem;
  isPremium: boolean;
  isUnlocked: boolean;
  onSelect: (item: WallpaperItem) => void;
}) {
  const preview = item.preview || getCloudinaryImageUrl(item.url, 360, 640);

  const badge = item.theme.isPremium
    ? isPremium ? null : 'PRO'
    : isPremium || isUnlocked ? 'Free' : 'Unlock';

  return (
    <TouchableOpacity
      style={styles.wallpaperContainer}
      onPress={() => onSelect(item)}
      activeOpacity={1}
    >
      <Image source={{ uri: preview }} resizeMethod="resize" style={styles.wallpaperImage} />
      {badge && (
        <View style={styles.premiumBadge}>
          {badge !== 'Free' && <Icon name="lock-closed" size={9} color="white" />}
          <FontText color="#FFFFFF" size={10} name="bold" style={styles.uppercaseText}>{badge}</FontText>
        </View>
      )}
    </TouchableOpacity>
  );
});

const getWallpaperRowKey = (row: WallpaperGridRow) => row.key;

export default function WallpaperScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { isPremium, loading: subscriptionLoading } = useSubscription();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const [wallpapers, setWallpapers] = useState<WallpaperItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [unlockedWallpapers, setUnlockedWallpapers] = useState<Set<string>>(new Set());
  const [selectedWallpaper, setSelectedWallpaper] = useState<WallpaperItem | null>(null);

  const [adWindow, setAdWindow] = useState(INITIAL_AD_WINDOW);
  const hasAdRow = wallpapers.length >= WALLPAPERS_PER_ROW * AD_AFTER_ROWS;
  const adUnitId = isFocused && !subscriptionLoading && !isPremium && (loading || hasAdRow)
    ? currentAdIds.wallpapersNative
    : null;
  const { nativeAd: firstAd } = useNativeAd({ adUnitId, autoLoad: !selectedWallpaper });

  const rows = useMemo(() => {
    const gridRows: WallpaperGridRow[] = [];
    for (let index = 0; index < wallpapers.length; index += WALLPAPERS_PER_ROW) {
      gridRows.push({
        key: `${wallpapers[index].url}-${index}`,
        position: gridRows.length + 1,
        items: wallpapers.slice(index, index + WALLPAPERS_PER_ROW),
      });
    }
    return gridRows;
  }, [wallpapers]);

  const onViewableItemsChanged = useCallback(({ viewableItems }: {
    viewableItems: { item: WallpaperGridRow }[];
  }) => {
    if (viewableItems.length === 0) return;
    const positions = viewableItems.map(({ item }) => item.position);
    const first = Math.ceil(Math.min(...positions) / AD_AFTER_ROWS) * AD_AFTER_ROWS;
    const last = Math.floor(Math.max(...positions) / AD_AFTER_ROWS) * AD_AFTER_ROWS + AD_AFTER_ROWS;
    setAdWindow(previous => previous.first === first && previous.last === last
      ? previous
      : { first, last });
  }, []);

  const backgroundColor = Colors.background;
  const textColor = Colors.textPrimary;

  const loadWallpapers = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    try {
      const result = await fetchPublicThemes(1, PAGE_SIZE);
      setWallpapers(flattenThemes(result.data));
      setPage(1);
      setHasMore(result.hasMore);
    } catch (e) {
      console.error('Failed to load wallpapers:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadMoreWallpapers = useCallback(async () => {
    if (loading || refreshing || loadingMore || !hasMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const result = await fetchPublicThemes(nextPage, PAGE_SIZE);
      setWallpapers(prev => [...prev, ...flattenThemes(result.data)]);
      setPage(nextPage);
      setHasMore(result.hasMore);
    } catch (e) {
      console.error('Failed to load more wallpapers:', e);
    } finally {
      setLoadingMore(false);
    }
  }, [loading, refreshing, loadingMore, hasMore, page]);

  useFocusEffect(
    useCallback(() => {
      loadWallpapers(true);
      return undefined;
    }, [loadWallpapers]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadWallpaperUnlocks().then(keys => {
        if (active) setUnlockedWallpapers(previous => new Set([...previous, ...keys]));
      }).catch(error => console.warn('Could not load wallpaper unlocks:', error));
      return () => { active = false; };
    }, []),
  );

  const handleWallpaperUnlocked = useCallback((key: string) => {
    setUnlockedWallpapers(previous => new Set(previous).add(key));
  }, []);

  const isPreviewOpen = selectedWallpaper !== null;
  const renderWallpaperRow = useCallback(({ item }: { item: WallpaperGridRow }) => {
    const hasAdSlot = adUnitId !== null &&
      item.position % AD_AFTER_ROWS === 0 && item.items.length === WALLPAPERS_PER_ROW;

    return (
      <View>
        <View style={styles.wallpaperRow}>
          {item.items.map((wallpaper, index) => (
            <WallpaperTile
              key={`${wallpaper.url}-${index}`}
              item={wallpaper}
              isPremium={isPremium}
              isUnlocked={unlockedWallpapers.has(getWallpaperUnlockKey(wallpaper.theme.id, wallpaper.url))}
              onSelect={setSelectedWallpaper}
            />
          ))}
        </View>
        {hasAdSlot && (item.position === AD_AFTER_ROWS
          ? firstAd && <WallpaperNativeAd ad={firstAd} />
          : <WallpaperAdSlot
              adUnitId={adUnitId}
              autoLoad={!isPreviewOpen && item.position >= adWindow.first && item.position <= adWindow.last}
            />
        )}
      </View>
    );
  }, [adUnitId, adWindow, firstAd, isPremium, isPreviewOpen, unlockedWallpapers]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor }]} edges={['bottom', 'left', 'right']}>
      {/* @ts-ignore */}
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />
      <View style={[styles.header, { paddingTop: insets.top + Spacing.sm, minHeight: insets.top + Spacing.xl * 3 }]}>
        <Image source={WALLPAPER_HEADER} blurRadius={16} resizeMode="cover" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.headerTint]} />
        <FontText color={textColor} size={Typography.sizes.h1} name="bold">Wallpapers</FontText>
      </View>
      {loading ? (
        <LoadingSkeleton />
      ) : (
        <FlatList
          data={rows}
          renderItem={renderWallpaperRow}
          keyExtractor={getWallpaperRowKey}
          onViewableItemsChanged={onViewableItemsChanged}
          initialNumToRender={4}
          maxToRenderPerBatch={4}
          windowSize={7}
          contentContainerStyle={styles.grid}
          showsVerticalScrollIndicator={false}
          onEndReached={loadMoreWallpapers}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                size="small"
                color={Colors.primary}
                style={styles.activityIndicator}
              />
            ) : undefined
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadWallpapers(true)}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
        />
      )}

      {selectedWallpaper && (
        <WallpaperSelectionModal
          key={`${selectedWallpaper.theme.id}:${selectedWallpaper.url}`}
          wallpaperUrl={selectedWallpaper.url}
          themeId={selectedWallpaper.theme.id}
          isPremiumTheme={selectedWallpaper.theme.isPremium}
          onUnlocked={handleWallpaperUnlocked}
          onClose={() => setSelectedWallpaper(null)}
          onUpgrade={() => {
            setSelectedWallpaper(null);
            navigation.navigate('Premium');
          }}
          onApplyTheme={() => {
            setSelectedWallpaper(null);
            navigation.navigate('ThemeDetail', { theme: selectedWallpaper.theme });
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: Layout.screenPadding,
    paddingVertical: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.backgroundSecondary,
    overflow: 'hidden',
    position: 'relative',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 2,
  },
  headerTint: { backgroundColor: 'rgba(255,255,255,0.18)' },
  uppercaseText: { textTransform: 'uppercase' },
  activityIndicator: { marginVertical: 16 },
  grid: {
    paddingBottom: Spacing.xxxl,
  },
  wallpaperRow: {
    flexDirection: 'row',
  },
  wallpaperContainer: {
    flex: 1,
    margin: Spacing.xs / 2,
    aspectRatio: 9 / 16,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    position: 'relative',
  },
  wallpaperImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  premiumBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    gap: 2,
    borderWidth: 1,
    borderColor: Colors.primary,
    zIndex: 10,
  },
});