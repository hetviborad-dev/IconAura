import { useEffect } from 'react';
import { useInterstitialAd as useGoogleInterstitialAd } from 'react-native-google-mobile-ads';
import { currentAdIds } from '../constants/ads';

export function useInterstitialAd(enabled: boolean) {
  const { status, load, show } = useGoogleInterstitialAd({
    adUnitId: enabled ? currentAdIds.interstitial : null,
  });

  useEffect(() => {
    if (enabled && status === 'closed') load();
  }, [enabled, status, load]);

  const showAd = () => {
    if (!enabled) return;

    if (status === 'loaded') {
      show();
    } else if (status === 'idle' || status === 'no-fill' || status === 'error') {
      load();
    }
  };

  return { showAd };
}
