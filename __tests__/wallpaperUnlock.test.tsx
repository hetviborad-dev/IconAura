import React from 'react';
import { Alert, TouchableOpacity } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import WallpaperSelectionModal from '../src/components/WallpaperSelectionModal';
import { useSubscription } from '../src/context/SubscriptionContext';
import { useRewardedAd } from '../src/hooks/useRewardedAd';
import { getWallpaperUnlockKey } from '../src/services/local/wallpaperUnlockStorage';
import { setWallpaper } from '../src/services/wallpaperService';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (effect: () => void) => jest.requireActual('react').useEffect(effect, [effect]),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('react-native-vector-icons/Ionicons', () => () => null);
jest.mock('../src/components/FontText', () => jest.requireActual('react-native').Text);
jest.mock('../src/context/SubscriptionContext', () => ({ useSubscription: jest.fn() }));
jest.mock('../src/hooks/useRewardedAd', () => ({ useRewardedAd: jest.fn() }));
jest.mock('../src/services/wallpaperService', () => ({ setWallpaper: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

const wallpaperUrl = 'https://example.org/wallpaper.png';
const themeId = 'free-theme';
const unlockKey = getWallpaperUnlockKey(themeId, wallpaperUrl);

describe('wallpaper unlock and apply', () => {
  const onUpgrade = jest.fn();
  const onClose = jest.fn();
  const showRewardedAd = jest.fn<ReturnType<ReturnType<typeof useRewardedAd>>, [() => void]>();
  let renderer: ReactTestRenderer;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(AsyncStorage.getItem).mockResolvedValue(null);
    jest.mocked(AsyncStorage.setItem).mockResolvedValue(undefined);
    jest.mocked(setWallpaper).mockResolvedValue({ success: true });
    jest.mocked(useRewardedAd).mockReturnValue(showRewardedAd);
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  });

  afterEach(() => {
    act(() => renderer.unmount());
    jest.restoreAllMocks();
  });

  async function openPreview(isPremium = false, isPremiumTheme = false) {
    jest.mocked(useSubscription).mockReturnValue({ isPremium, loading: false } as ReturnType<typeof useSubscription>);
    await act(async () => {
      renderer = create(
        <WallpaperSelectionModal
          wallpaperUrl={wallpaperUrl}
          themeId={themeId}
          isPremiumTheme={isPremiumTheme}
          onClose={onClose}
          onUpgrade={onUpgrade}
        />,
      );
    });
  }

  function button(label: string) {
    const buttonInstance = renderer.root.findAllByType(TouchableOpacity).find(
      element => element.props.accessibilityLabel === label,
    );
    expect(buttonInstance).toBeDefined();
    return buttonInstance!.props;
  }

  it('waits for the earned reward and applies to the chosen screen once', async () => {
    let finishAd: ((outcome: 'earned') => void) | undefined;
    let earnReward: (() => void) | undefined;
    showRewardedAd.mockImplementation(onEarned => new Promise(resolve => {
      finishAd = resolve;
      earnReward = onEarned;
    }));

    await openPreview();
    act(() => button('Lock').onPress());
    const unlock = button('Unlock Wallpaper');
    act(() => {
      unlock.onPress();
      unlock.onPress();
    });

    expect(showRewardedAd).toHaveBeenCalledTimes(1);
    expect(setWallpaper).not.toHaveBeenCalled();

    await act(async () => {
      earnReward?.();
      finishAd?.('earned');
    });
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(unlockKey, '1');
    expect(setWallpaper).toHaveBeenCalledTimes(1);
    expect(setWallpaper).toHaveBeenCalledWith(wallpaperUrl, 'lock', false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('leaves the wallpaper locked and the preview open when the ad is skipped', async () => {
    showRewardedAd.mockResolvedValue('closed');
    await openPreview();

    await act(async () => button('Unlock Wallpaper').onPress());

    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(setWallpaper).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(button('Unlock Wallpaper').disabled).toBe(false);
  });

  it('does not apply to the device after the user closes the preview', async () => {
    let finishAd: ((outcome: 'earned') => void) | undefined;
    let earnReward: (() => void) | undefined;
    showRewardedAd.mockImplementation(onEarned => new Promise(resolve => {
      finishAd = resolve;
      earnReward = onEarned;
    }));
    await openPreview();

    act(() => { button('Unlock Wallpaper').onPress(); });
    act(() => { button('Close wallpaper preview').onPress(); });
    await act(async () => {
      earnReward?.();
      finishAd?.('earned');
    });

    expect(setWallpaper).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(unlockKey, '1');
  });

  it('can retry the unlock check following a storage error without showing an ad', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(AsyncStorage.getItem)
      .mockRejectedValueOnce(new Error('Storage unavailable'))
      .mockResolvedValueOnce('1');
    await openPreview();

    await act(async () => button('Retry unlock check').onPress());

    expect(button('Apply wallpaper').disabled).toBe(false);
    expect(showRewardedAd).not.toHaveBeenCalled();
  });

  it('reapplies a previously unlocked wallpaper from the device without another ad', async () => {
    jest.mocked(AsyncStorage.getItem).mockResolvedValue('1');
    await openPreview();

    await act(async () => button('Apply wallpaper').onPress());

    expect(AsyncStorage.getItem).toHaveBeenCalledWith(unlockKey);
    expect(showRewardedAd).not.toHaveBeenCalled();
    expect(setWallpaper).toHaveBeenCalledWith(wallpaperUrl, 'both', false);
  });

  it('routes free users to PRO for a PRO theme even if an old unlock exists', async () => {
    jest.mocked(AsyncStorage.getItem).mockResolvedValue('1');
    await openPreview(false, true);

    await act(async () => button('Unlock with PRO').onPress());

    expect(onUpgrade).toHaveBeenCalledTimes(1);
    expect(showRewardedAd).not.toHaveBeenCalled();
    expect(setWallpaper).not.toHaveBeenCalled();
  });

  it('applies a PRO theme wallpaper directly for subscribers', async () => {
    await openPreview(true, true);

    await act(async () => button('Apply wallpaper').onPress());

    expect(showRewardedAd).not.toHaveBeenCalled();
    expect(setWallpaper).toHaveBeenCalledWith(wallpaperUrl, 'both', true);
  });

  it('keeps the earned unlock when applying fails so the free user can retry', async () => {
    showRewardedAd.mockImplementation(async onEarned => {
      onEarned();
      return 'earned';
    });
    jest.mocked(setWallpaper).mockResolvedValueOnce({ success: false, error: 'Try again' });
    await openPreview();

    await act(async () => button('Unlock Wallpaper').onPress());
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => button('Apply wallpaper').onPress());
    expect(showRewardedAd).toHaveBeenCalledTimes(1);
    expect(setWallpaper).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
