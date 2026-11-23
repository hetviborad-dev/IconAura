import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  AdEventType,
  RewardedAd,
  RewardedAdEventType,
} from 'react-native-google-mobile-ads';
import { currentAdIds } from '../constants/ads';

type AdOutcome = 'earned' | 'closed' | 'unavailable' | 'cancelled';

export function useRewardedAd() {
  const cancelAd = useRef<(() => void) | null>(null);

  useFocusEffect(useCallback(() => () => cancelAd.current?.(), []));

  function showRewardedAd(onEarned: () => void): Promise<AdOutcome> {
    if (cancelAd.current) return Promise.resolve('unavailable');

    return new Promise(resolve => {
      let ad: RewardedAd | undefined;
      let earned = false;
      const loadTimeout = setTimeout(() => finish('unavailable'), 15000);

      function finish(outcome: AdOutcome) {
        if (cancelAd.current !== cancel) return;
        cancelAd.current = null;
        clearTimeout(loadTimeout);
        ad?.destroy();
        resolve(earned ? 'earned' : outcome);
      }

      const cancel = () => finish('cancelled');
      cancelAd.current = cancel;

      try {
        const rewarded = RewardedAd.createForAdRequest(currentAdIds.rewarded);
        ad = rewarded;
        rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
          if (!earned) {
            earned = true;
            onEarned();
          }
        });
        rewarded.addAdEventListener(AdEventType.CLOSED, () => finish('closed'));
        rewarded.addAdEventListener(AdEventType.ERROR, () => finish('unavailable'));
        rewarded.addAdEventListener(RewardedAdEventType.LOADED, async () => {
          clearTimeout(loadTimeout);
          try {
            await rewarded.show();
          } catch {
            finish('unavailable');
          }
        });
        rewarded.load();
      } catch {
        finish('unavailable');
      }
    });
  }

  return showRewardedAd;
}
