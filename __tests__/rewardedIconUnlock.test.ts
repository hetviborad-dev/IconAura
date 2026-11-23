import * as React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AdEventType, RewardedAd, RewardedAdEventType } from 'react-native-google-mobile-ads';
import { useRewardedAd } from '../src/hooks/useRewardedAd';
import {
  getIconUnlockKey,
  isIconUnlocked,
  loadIconUnlocks,
  saveIconUnlock,
} from '../src/services/local/iconUnlockStorage';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: jest.requireActual('react').useEffect,
}));

jest.mock('react-native-google-mobile-ads', () => ({
  AdEventType: { CLOSED: 'closed', ERROR: 'error' },
  RewardedAdEventType: { LOADED: 'loaded', EARNED_REWARD: 'earned' },
  RewardedAd: { createForAdRequest: jest.fn() },
  TestIds: { REWARDED: 'test-unit-id' },
}));

jest.mock('@react-native-async-storage/async-storage', () => {
  const items = new Map<string, string>();
  return {
    getAllKeys: async () => [...items.keys()],
    getItem: async (key: string) => items.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      items.set(key, value);
    },
  };
});

describe('rewarded icon unlocks', () => {
  it('restores the unlocked icon for its theme and target app only', async () => {
    const key = getIconUnlockKey('paper', 'clock', 'app.clock');
    await saveIconUnlock(key);

    expect(await loadIconUnlocks()).toEqual(new Set([key]));
    expect(await isIconUnlocked(key)).toBe(true);
    expect(await isIconUnlocked(getIconUnlockKey('paper', 'clock', 'other.clock'))).toBe(false);
    expect(await isIconUnlocked(getIconUnlockKey('paper', 'calendar', 'app.clock'))).toBe(false);
    expect(await isIconUnlocked(getIconUnlockKey('glass', 'clock', 'app.clock'))).toBe(false);
  });
});

describe('rewarded ad lifecycle', () => {
  let renderer: ReactTestRenderer;
  let showAd: ReturnType<typeof useRewardedAd>;
  let listeners: Map<string, () => void>;
  const ad = {
    addAdEventListener: (event: string, listener: () => void) => {
      listeners.set(event, listener);
    },
    load: jest.fn(),
    show: jest.fn().mockResolvedValue(undefined),
    destroy: jest.fn(),
  };

  function TestComponent() {
    showAd = useRewardedAd();
    return null;
  }

  beforeEach(() => {
    jest.clearAllMocks();
    listeners = new Map();
    jest.mocked(RewardedAd.createForAdRequest).mockReturnValue(ad as unknown as RewardedAd);
    act(() => {
      renderer = create(React.createElement(TestComponent));
    });
  });

  afterEach(() => {
    act(() => renderer.unmount());
  });

  it('grants one reward and rejects another request while the ad is open', async () => {
    const earn = jest.fn();
    const result = showAd(earn);
    listeners.get(RewardedAdEventType.LOADED)?.();
    await expect(showAd(jest.fn())).resolves.toBe('unavailable');
    listeners.get(RewardedAdEventType.EARNED_REWARD)?.();
    listeners.get(RewardedAdEventType.EARNED_REWARD)?.();
    listeners.get(AdEventType.CLOSED)?.();

    await expect(result).resolves.toBe('earned');
    expect(earn).toHaveBeenCalledTimes(1);
    expect(ad.destroy).toHaveBeenCalledTimes(1);
  });

  it('leaves the icon locked when the ad closes without a reward', async () => {
    const earn = jest.fn();
    const result = showAd(earn);
    listeners.get(RewardedAdEventType.LOADED)?.();
    listeners.get(AdEventType.CLOSED)?.();

    await expect(result).resolves.toBe('closed');
    expect(earn).not.toHaveBeenCalled();
  });

  it('leaves the icon locked when the ad cannot load and allows a retry', async () => {
    const earn = jest.fn();
    const first = showAd(earn);
    listeners.get(AdEventType.ERROR)?.();

    await expect(first).resolves.toBe('unavailable');
    expect(earn).not.toHaveBeenCalled();

    const second = showAd(earn);
    expect(ad.load).toHaveBeenCalledTimes(2);
    listeners.get(AdEventType.CLOSED)?.();
    await expect(second).resolves.toBe('closed');
  });
});
