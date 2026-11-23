import React from 'react';
import { Dimensions, FlatList } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import PrimaryButton from '../src/components/PrimaryButton';
import { useSubscription } from '../src/context/SubscriptionContext';
import { useInterstitialAd } from '../src/hooks/useInterstitialAd';
import ThemeExploreScreen from '../src/screens/ThemeExploreScreen';
import { fetchPublicThemes } from '../src/services/themeService';
import type { ThemeDefinition } from '../src/types/data';

const mockNavigate = jest.fn();

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
  useNavigation: () => ({ navigate: mockNavigate }),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue('true'),
}));
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('../src/components/FontText', () => jest.requireActual('react-native').Text);
jest.mock('../src/components/Skeleton', () => () => null);
jest.mock('../src/components/ThemePreviewCard', () => () => null);
jest.mock('../src/components/WallpaperSelectionModal', () => () => null);
jest.mock('../src/context/SubscriptionContext', () => ({ useSubscription: jest.fn() }));
jest.mock('../src/hooks/useInterstitialAd', () => ({ useInterstitialAd: jest.fn() }));
jest.mock('../src/services/local/themeStorage', () => ({
  getSavedThemes: jest.fn().mockResolvedValue([]),
}));
jest.mock('../src/services/themeService', () => ({ fetchPublicThemes: jest.fn() }));
jest.mock('../src/services/wallpaperService', () => ({ setWallpaper: jest.fn() }));

const themes = Array.from({ length: 14 }, (_, index): ThemeDefinition => ({
  id: `theme-${index + 1}`,
  name: `Theme ${index + 1}`,
  description: '',
  category: 'simple',
  featuredApps: [],
  icon: { type: 'color', value: '#fff' },
  background: { type: 'color', value: '#000' },
  isPremium: false,
  preview: { featuredApps: [], subtitle: '' },
  wallpapers: [],
}));
const showAd = jest.fn();
const pageHeight = Dimensions.get('window').height;

describe('Themes tab access and interstitials', () => {
  let renderer: ReactTestRenderer;
  let currentPage: number;

  async function openExplore(isPremium = false) {
    currentPage = 0;
    mockNavigate.mockClear();
    showAd.mockClear();
    jest.mocked(useSubscription).mockReturnValue({
      isPremium, loading: false,
    } as ReturnType<typeof useSubscription>);
    jest.mocked(useInterstitialAd).mockReturnValue({ showAd });
    jest.mocked(fetchPublicThemes).mockReset().mockResolvedValue({ data: themes, hasMore: true });

    await act(async () => {
      renderer = create(<ThemeExploreScreen />);
    });
  }

  const scrollEvent = (index: number) => ({
    nativeEvent: { contentOffset: { y: index * pageHeight } },
  });

  const getFeed = () => renderer.root.findByType(FlatList).props;

  function swipeTo(index: number) {
    const feed = getFeed();
    act(() => {
      feed.onScrollBeginDrag(scrollEvent(currentPage));
      feed.onScroll(scrollEvent(index));
      feed.onMomentumScrollEnd(scrollEvent(index));
    });
    currentPage = index;
  }

  afterEach(() => act(() => renderer.unmount()));

  it('ends the free feed at ten themes and opens PRO from the final page', async () => {
    await openExplore();

    expect(getFeed().data).toEqual(themes.slice(0, 10));
    expect(getFeed().onEndReached).toBeUndefined();
    expect(fetchPublicThemes).toHaveBeenCalledTimes(1);

    swipeTo(10);
    expect(showAd).not.toHaveBeenCalled();
    const buyPro = renderer.root.findByType(PrimaryButton);
    expect(buyPro.props.title).toBe('Buy PRO');
    act(() => buyPro.props.onPress());
    expect(mockNavigate).toHaveBeenCalledWith('Premium');
  });

  it('shows ads after every two new forward swipes and skips duplicates, revisits, and the PRO page', async () => {
    await openExplore();

    swipeTo(1);
    act(() => getFeed().onMomentumScrollEnd(scrollEvent(1)));
    expect(showAd).not.toHaveBeenCalled();

    swipeTo(2);
    swipeTo(1);
    swipeTo(2);
    expect(showAd).toHaveBeenCalledTimes(1);

    for (let index = 3; index <= 10; index++) swipeTo(index);

    expect(showAd).toHaveBeenCalledTimes(4);
  });

  it('counts a slow swipe that rests exactly on a page without double-counting momentum', async () => {
    await openExplore();

    for (const index of [1, 2]) {
      const feed = getFeed();
      act(() => {
        feed.onScrollBeginDrag(scrollEvent(index - 1));
        feed.onScrollEndDrag(scrollEvent(index));
        feed.onMomentumScrollEnd(scrollEvent(index));
      });
    }
    expect(showAd).toHaveBeenCalledTimes(1);
  });

  it('unlocks the rest of the feed and enables pagination after upgrading', async () => {
    await openExplore();
    swipeTo(10);

    jest.mocked(useSubscription).mockReturnValue({
      isPremium: true, loading: false,
    } as ReturnType<typeof useSubscription>);
    act(() => renderer.update(<ThemeExploreScreen />));

    expect(getFeed().data).toEqual(themes);
    expect(renderer.root.findAllByType(PrimaryButton)).toHaveLength(0);
    expect(useInterstitialAd).toHaveBeenLastCalledWith(false);

    swipeTo(11);
    swipeTo(12);
    expect(showAd).not.toHaveBeenCalled();

    jest.mocked(fetchPublicThemes).mockResolvedValueOnce({ data: [], hasMore: false });
    await act(async () => getFeed().onEndReached());
    expect(fetchPublicThemes).toHaveBeenLastCalledWith(2, 20);
  });
});
