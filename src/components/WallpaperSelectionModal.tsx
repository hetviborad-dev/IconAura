import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Image,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Colors } from '../constants/design';
import Ionicons from 'react-native-vector-icons/Ionicons';
import FontText from './FontText';
import { useSubscription } from '../context/SubscriptionContext';
import { useRewardedAd } from '../hooks/useRewardedAd';
import { setWallpaper, type WallpaperTarget } from '../services/wallpaperService';
import {
  getWallpaperUnlockKey,
  isWallpaperUnlocked,
  saveWallpaperUnlock,
} from '../services/local/wallpaperUnlockStorage';

type UnlockStatus = 'locked' | 'unlocked' | 'unavailable';

interface WallpaperSelectionModalProps {
  onClose: () => void;
  onUpgrade: () => void;
  wallpaperUrl: string;
  themeId: string;
  isPremiumTheme: boolean;
  onUnlocked?: (key: string) => void;
  onApplyTheme?: () => void;
}

export default function WallpaperSelectionModal({
  onClose,
  onUpgrade,
  wallpaperUrl,
  themeId,
  isPremiumTheme,
  onUnlocked,
  onApplyTheme,
}: WallpaperSelectionModalProps) {
  const insets = useSafeAreaInsets();
  const { isPremium, loading: subscriptionLoading } = useSubscription();
  const showRewardedAd = useRewardedAd();
  const [selected, setSelected] = useState<WallpaperTarget>('both');
  const [isWorking, setIsWorking] = useState(false);
  const [unlock, setUnlock] = useState<{ key: string; status: UnlockStatus } | null>(null);
  const [unlockReadAttempt, setUnlockReadAttempt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const isActive = useRef(false);
  const working = useRef(false);

  const unlockKey = getWallpaperUnlockKey(themeId, wallpaperUrl);
  const canUseReward = !subscriptionLoading && !isPremiumTheme && !isPremium;
  const unlockStatus = unlock?.key === unlockKey ? unlock.status : null;
  const checkingUnlock = canUseReward && unlockStatus === null;
  const unlockCheckFailed = canUseReward && unlockStatus === 'unavailable';
  const needsReward = canUseReward && unlockStatus !== 'unlocked';
  const isLocked = isPremiumTheme && !isPremium;
  const isLoading = subscriptionLoading || checkingUnlock || isWorking;
  const buttonLabel = isLocked
    ? 'Unlock with PRO'
    : unlockCheckFailed ? 'Retry unlock check' : needsReward ? 'Unlock Wallpaper' : 'Apply wallpaper';
  const actionError = unlockCheckFailed ? 'Could not check whether this wallpaper is unlocked.' : error;

  useFocusEffect(useCallback(() => {
    isActive.current = true;
    return () => { isActive.current = false; };
  }, []));

  useEffect(() => {
    if (!canUseReward) return;
    let cancelled = false;

    isWallpaperUnlocked(unlockKey).then(isUnlocked => {
      if (!cancelled) setUnlock({ key: unlockKey, status: isUnlocked ? 'unlocked' : 'locked' });
    }).catch(loadError => {
      if (cancelled) return;
      console.warn('Could not load the wallpaper unlock:', loadError);
      setUnlock({ key: unlockKey, status: 'unavailable' });
    });

    return () => { cancelled = true; };
  }, [canUseReward, unlockKey, unlockReadAttempt]);

  const handleApply = async () => {
    if (!isActive.current || isLoading || working.current) return;
    if (isLocked) {
      isActive.current = false;
      onUpgrade();
      return;
    }
    if (unlockCheckFailed) {
      setUnlock(null);
      setUnlockReadAttempt(attempt => attempt + 1);
      return;
    }

    working.current = true;
    setIsWorking(true);
    setError(null);
    try {
      if (needsReward) {
        let saveUnlock: Promise<void> | undefined;
        const outcome = await showRewardedAd(() => {
          saveUnlock = saveWallpaperUnlock(unlockKey).catch(saveError => {
            console.warn('Could not save the wallpaper unlock:', saveError);
          });
        });
        await saveUnlock;
        if (!isActive.current) return;
        if (outcome !== 'earned') {
          if (outcome === 'unavailable') setError('Ad unavailable. Please try again.');
          return;
        }
        setUnlock({ key: unlockKey, status: 'unlocked' });
        onUnlocked?.(unlockKey);
      }

      const result = await setWallpaper(wallpaperUrl, selected, isPremiumTheme);
      if (!isActive.current) return;
      if (result.success) {
        onClose();
        Alert.alert('Success', `Wallpaper applied to ${selected === 'both' ? 'both screens' : `your ${selected} screen`}.`);
      } else {
        setError(result.error || 'Failed to apply wallpaper.');
      }
    } catch (applyError) {
      console.warn('Wallpaper apply failed:', applyError);
      if (isActive.current) setError('Could not apply the wallpaper. Please try again.');
    } finally {
      working.current = false;
      if (isActive.current) setIsWorking(false);
    }
  };

  const handleClose = () => {
    isActive.current = false;
    onClose();
  };

  const font = Platform.select({ ios: 'DM Sans', android: 'sans-serif', default: 'System' });

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.root}>
        {wallpaperUrl ? (
          <Image
            source={{ uri: wallpaperUrl }}
            style={styles.wallpaperFill}
            resizeMode="cover"
          />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: Colors.background }]} />
        )}

        <View style={[styles.topBar, { top: insets.top + 20 }]}>
          {isLocked && (
            <View style={styles.premiumPill}>
              <Ionicons name="star" size={16} color={Colors.primary} />
              <FontText style={[styles.premiumText, { fontFamily: font }]}>PRO</FontText>
            </View>
          )}
          <TouchableOpacity
            style={styles.closeButton}
            onPress={handleClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close wallpaper preview"
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={[styles.sheetWrap, { bottom: insets.bottom + 12 }]}>
          <View style={styles.sheet}>
            <View style={styles.handle} />

            <View style={styles.headerRow}>
              <FontText style={[styles.title, { fontFamily: font }]}>Set wallpaper</FontText>
              <FontText style={[styles.subtitle, { fontFamily: font }]}>Choose where</FontText>
            </View>

            <View style={styles.segmentContainer}>
              {(['home', 'lock', 'both'] as const).map((key) => {
                const isSelected = selected === key;
                const icon =
                  key === 'home' ? 'home-outline' : key === 'lock' ? 'phone-portrait-outline' : 'layers-outline';
                const label = key === 'home' ? 'Home' : key === 'lock' ? 'Lock' : 'Both';
                const segmentLabelDynamic = {
                  fontFamily: font,
                  color: isSelected ? '#FFFFFF' : '#FFF5EE',
                };
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.segment, isSelected && styles.segmentSelected]}
                    onPress={() => setSelected(key)}
                    disabled={isWorking}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: isSelected }}
                    activeOpacity={0.8}
                  >
                    <Ionicons name={icon} size={22} color={isSelected ? '#FFFFFF' : '#FFF5EE'} />
                    <FontText
                      style={[
                        styles.segmentLabel,
                        segmentLabelDynamic,
                      ]}
                    >
                      {label}
                    </FontText>
                  </TouchableOpacity>
                );
              })}
            </View>

            {canUseReward && unlockStatus === 'locked' && (
              <FontText style={[styles.subtitle, { fontFamily: font }]}>
                Watch an ad to unlock and apply this wallpaper.
              </FontText>
            )}

            {actionError && (
              <FontText accessibilityLiveRegion="polite" style={[styles.errorText, { fontFamily: font }]}>
                {actionError}
              </FontText>
            )}

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleApply}
              accessibilityRole="button"
              accessibilityLabel={buttonLabel}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Ionicons
                    name={isLocked ? 'star' : unlockCheckFailed ? 'refresh' : needsReward ? 'play-circle' : 'checkmark'}
                    size={20}
                    color="#FFFFFF"
                  />
                  <FontText style={[styles.primaryText, { fontFamily: font }]}>
                    {buttonLabel}
                  </FontText>
                </>
              )}
            </TouchableOpacity>

            {onApplyTheme && (
              <TouchableOpacity style={styles.secondaryButton} onPress={onApplyTheme} disabled={isWorking} activeOpacity={0.8}>
                <View style={styles.swatches}>
                  <View style={[styles.swatch, styles.swatchBrown]} />
                  <View style={[styles.swatch, styles.swatchPink]} />
                  <View style={[styles.swatch, styles.swatchDark]} />
                </View>
                <FontText style={[styles.secondaryText, { fontFamily: font }]}>Apply matching theme</FontText>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 20,
  },
  premiumPill: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(20,20,22,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,0,122,0.45)',
  },
  premiumText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.96,
    color: Colors.textPrimary,
  },
  closeButton: {
    marginLeft: 'auto',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,20,22,0.6)',
  },
  sheetWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: 'rgba(28,28,30,0.9)',
  },
  sheet: {
    padding: 12,
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 16,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,245,238,0.35)',
    alignSelf: 'center',
    marginTop: 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFF5EE',
  },
  subtitle: {
    fontSize: 13,
    color: '#E6CFC4',
  },
  errorText: {
    fontSize: 13,
    color: '#FFB4B4',
  },
  segmentContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,245,238,0.1)',
    borderRadius: 18,
    padding: 4,
    gap: 4,
  },
  segment: {
    flex: 1,
    height: 64,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  segmentSelected: {
    backgroundColor: Colors.primary,
  },
  segmentLabel: {
    fontSize: 13,
  },
  primaryButton: {
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryButton: {
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255,245,238,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  swatches: {
    flexDirection: 'row',
    marginLeft: -4,
  },
  swatch: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginLeft: -4,
    borderWidth: 1.5,
    borderColor: '#262020',
  },
  wallpaperFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  swatchBrown: {
    backgroundColor: '#B58A5A',
  },
  swatchPink: {
    backgroundColor: '#F2B8AA',
  },
  swatchDark: {
    backgroundColor: '#2A1710',
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#FFF5EE',
  },
});