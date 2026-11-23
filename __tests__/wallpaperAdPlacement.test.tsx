import React from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useNativeAd, type NativeAd } from 'react-native-google-mobile-ads';
import { useSubscription } from '../src/context/SubscriptionContext';
import { fetchPublicThemes } from '../src/services/themeService';
import WallpaperScreen from '../src/screens/WallpaperScreen';
import WallpaperSelectionModal from '../src/components/WallpaperSelectionModal';
import { getWallpaperUnlockKey } from '../src/services/local/wallpaperUnlockStorage';
import WallpaperNativeAd from '../src/components/WallpaperNativeAd';
import type { ThemeDefinition } from '../src/types/data';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getAllKeys: async () => [],
}));

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: jest.fn() }),
}));

jest.mock('react-native-google-mobile-ads', () => ({
  TestIds: { NATIVE: 'test-native-id' },
  useNativeAd: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
  useSafeAreaInsets: () => ({ top: 0 }),
}));
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('../src/components/FontText', () => jest.requireActual('react-native').Text);
jest.mock('../src/components/Skeleton', () => () => null);
jest.mock('../src/components/WallpaperNativeAd', () => () => null);
jest.mock('../src/components/WallpaperSelectionModal', () => () => null);
jest.mock('../src/context/SubscriptionContext', () => ({ useSubscription: jest.fn() }));
jest.mock('../src/services/themeService', () => ({ fetchPublicThemes: jest.fn() }));
jest.mock('../src/services/wallpaperService', () => ({ setWallpaper: jest.fn() }));


type NativeAdResult = ReturnType<typeof useNativeAd>;
type Subscription = ReturnType<typeof useSubscription>;
const ad = { responseId: 'wallpapers-ad' } as NativeAd;

describe('Wallpapers native ad placement', () => {
  let renderer: ReactTestRenderer;

  async function renderWallpapers(count: number, isPremium = false, nativeAd: NativeAd | null = ad) {
    jest.mocked(useSubscription).mockReturnValue({ isPremium, loading: false } as Subscription);
    jest.mocked(useNativeAd).mockReturnValue({ nativeAd } as NativeAdResult);
    const theme: ThemeDefinition = {
      id: 'test-theme',
      name: 'Test theme',
      description: '',
      category: 'simple',
      featuredApps: [],
      icon: { type: 'color', value: '#fff' },
      background: { type: 'color', value: '#000' },
      isPremium: false,
      preview: { featuredApps: [], subtitle: '' },
      wallpapers: Array.from({ length: count }, (_, index) => ({
        url: `https://example.org/${index}.png`,
      })),
    };
    jest.mocked(fetchPublicThemes).mockResolvedValue({ data: [theme], hasMore: false });

    await act(async () => {
      renderer = create(<WallpaperScreen />);
    });
    return renderer.root.findByType(FlatList).props.data;
  }

  afterEach(() => {
    act(() => renderer?.unmount());
  });

  function getRowChildren(row: unknown) {
    const { renderItem } = renderer.root.findByType(FlatList).props;
    return React.Children.toArray(renderItem({ item: row }).props.children);
  }

  it('changes the selected wallpaper badge from Unlock to Free after earning a reward', async () => {
    await renderWallpapers(1);
    const hasBadge = (label: string) => renderer.root.findAllByType(Text)
      .some(node => node.props.children === label);
    expect(hasBadge('Unlock')).toBe(true);
    act(() => renderer.root.findByType(TouchableOpacity).props.onPress());
    act(() => renderer.root.findByType(WallpaperSelectionModal).props.onUnlocked(
      getWallpaperUnlockKey('test-theme', 'https://example.org/0.png'),
    ));
    expect(hasBadge('Free')).toBe(true);
    expect(hasBadge('Unlock')).toBe(false);
  });

  it('places one ad slot after every three complete wallpaper rows', async () => {
    const rows = await renderWallpapers(19);
    const adPositions = rows.flatMap((row: { position: number }) =>
      getRowChildren(row).length === 2 ? [row.position] : [],
    );
    expect(adPositions).toEqual([3, 6, 9]);
    expect(rows[3].items[0].url).toBe('https://example.org/6.png');
    expect(rows[9].items).toHaveLength(1);
    const wallpaperRow = getRowChildren(rows[0])[0] as React.ReactElement<{ style: object }>;
    expect(StyleSheet.flatten(wallpaperRow.props.style)).toMatchObject({ flexDirection: 'row' });
  });

  it('requests later ads when their slots are within three rows of the viewport', async () => {
    const rows = await renderWallpapers(19);
    const { onViewableItemsChanged } = renderer.root.findByType(FlatList).props;
    act(() => onViewableItemsChanged({ viewableItems: [{ item: rows[2] }] }));
    const sixthRowAd = getRowChildren(rows[5])[1] as React.ReactElement<{ autoLoad: boolean }>;
    const ninthRowAd = getRowChildren(rows[8])[1] as React.ReactElement<{ autoLoad: boolean }>;
    expect(sixthRowAd.props.autoLoad).toBe(true);
    expect(ninthRowAd.props.autoLoad).toBe(false);
  });

  it('keeps the row renderer stable when scrolling within the same ad window', async () => {
    const rows = await renderWallpapers(19);
    const { onViewableItemsChanged, renderItem } = renderer.root.findByType(FlatList).props;

    act(() => onViewableItemsChanged({ viewableItems: [{ item: rows[0] }, { item: rows[1] }] }));
    act(() => onViewableItemsChanged({ viewableItems: [{ item: rows[1] }] }));

    expect(renderer.root.findByType(FlatList).props.renderItem).toBe(renderItem);
  });

  it('shows no ad slots and makes no request for PRO subscribers', async () => {
    const rows = await renderWallpapers(19, true);
    expect(rows.every((row: unknown) => getRowChildren(row).length === 1)).toBe(true);
    expect(useNativeAd).toHaveBeenLastCalledWith({ adUnitId: null, autoLoad: true });
  });

  it('starts the ad request while the wallpapers are loading', async () => {
    jest.mocked(useNativeAd).mockClear();
    await renderWallpapers(9);
    expect(useNativeAd).toHaveBeenNthCalledWith(1, { adUnitId: 'test-native-id', autoLoad: true });
  });

  it('clears the ad request and leaves the grid intact if there are fewer than six wallpapers', async () => {
    const rows = await renderWallpapers(5);
    expect(rows).toHaveLength(3);
    expect(useNativeAd).toHaveBeenLastCalledWith({ adUnitId: null, autoLoad: true });
  });

  it('leaves no empty ad row when no ad loads', async () => {
    const rows = await renderWallpapers(19, false, null);
    expect(rows).toHaveLength(10);
    expect(getRowChildren(rows[2])).toHaveLength(1);
    expect(renderer.root.findAllByType(WallpaperNativeAd)).toHaveLength(0);
  });
});
