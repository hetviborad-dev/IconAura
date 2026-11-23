

import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  useColorScheme,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  FlatList,
  TextInput,
  Image,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from '@sbaiahmed1/react-native-blur';
import WhatsAppIcon from '../assets/icons/simple-icons--whatsapp.svg';
import LogoIcon from '../assets/appsIcons/logo.svg';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import SkeletonPlaceholder from 'react-native-skeleton-placeholder';
import {
  Colors,
  Spacing,
  Typography,
  Radius,
  Layout,
} from '../constants/design';
import { RootStackParamList } from '../types/navigation';
import { useSubscription } from '../context/SubscriptionContext';
import type { AppId } from '../types/data';
import { getAllApps } from '../data/apps';
import { getEnabledIcons } from '../services/local/iconStorage';
import { saveTheme, unsaveTheme, isThemeSaved } from '../services/local/themeStorage';
import ShortcutIconCapture from '../components/ShortcutIconCapture';
import { useAppDetection } from '../hooks/useAppDetection';
import { useRewardedAd } from '../hooks/useRewardedAd';
import { getThemeIconAccess } from '../services/themeIconAccess';
import {
  getIconUnlockKey,
  isIconUnlocked,
  loadIconUnlocks,
  saveIconUnlock,
} from '../services/local/iconUnlockStorage';
import {
  createShortcut,
  createSquareWidget,
  generateShortcutId,
  onShortcutPinned,
  usesTransparentShortcutBadge,
} from '../services/shortcutCreation';
import { fetchAllInstalledApps } from '../services/appDetection';
import { getContrastColor } from '../utils/helpers';
import AdBanner from '../components/AdBanner';
import AppSelectionRow from '../components/AppSelectionRow';
import PickerAppIcon from '../components/PickerAppIcon';
import PrimaryButton from '../components/PrimaryButton';
import ShapeNameSelectionModal from '../components/ShapeNameSelectionModal';
import { getWallpaperUnlockKey, loadWallpaperUnlocks } from '../services/local/wallpaperUnlockStorage';
import WallpaperSelectionModal from '../components/WallpaperSelectionModal';
import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FontText from '../components/FontText';

const { HomeShortcut } = NativeModules;

const SUPPORTED_APPS = getAllApps();

type IconPlacement =
  | { type: 'bulk'; themeId: string }
  | { type: 'single'; themeId: string; appId: AppId; packageName: string; unlockKey: string };

type ThemeDetailScreenProps = NativeStackScreenProps<RootStackParamList, 'ThemeDetail'>;

export default function ThemeDetailScreen({
  navigation,
  route,
}: ThemeDetailScreenProps) {
  const isDarkMode = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { theme } = route.params;
  const { isPremium, loading: subscriptionLoading } = useSubscription();
  const iconAccess = getThemeIconAccess(theme.isPremium, isPremium, subscriptionLoading);
  const showRewardedAd = useRewardedAd();
  const [unlockedIcons, setUnlockedIcons] = useState<Set<string>>(new Set());
  const [pendingUnlock, setPendingUnlock] = useState<string | null>(null);
  const unlocking = React.useRef(false);
  const mounted = React.useRef(false);
  const access = React.useRef({ themeId: theme.id, iconAccess });

  useLayoutEffect(() => {
    access.current = { themeId: theme.id, iconAccess };
  }, [theme.id, iconAccess]);

  useEffect(() => {
    mounted.current = true;
    loadIconUnlocks().then(keys => {
      if (mounted.current) {
        setUnlockedIcons(previous => new Set([...previous, ...keys]));
      }
    }).catch(error => console.warn('Could not load rewarded icon unlocks:', error));

    return () => {
      mounted.current = false;
    };
  }, []);
  const [enabledIcons, setEnabledIcons] = useState<Set<AppId>>(new Set());
  const { appStatus, loading } = useAppDetection();
  const [isSaved, setIsSaved] = useState(false);
  const installedApps = useMemo(
    () => SUPPORTED_APPS.filter(app => appStatus[app.id]?.installed),
    [appStatus],
  );

  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      async function loadIcons() {
        try {
          const icons = await getEnabledIcons();
          if (isMounted) {
            setEnabledIcons(icons);
          }
        } catch (e) {
          console.error('Failed to load enabled icons:', e);
        }
      }
      loadIcons();

      
      isThemeSaved(theme.id).then(saved => {
        if (isMounted) setIsSaved(saved);
      });

      return () => {
        isMounted = false;
      };
    }, [theme.id]),
  );

  
  const [selectedApps, setSelectedApps] = useState<Set<AppId>>(new Set());
  const [currentIcons, setCurrentIcons] = useState<Record<string, string>>({});
  const [isPickerVisible, setIsPickerVisible] = useState(false);
  const [proxyAppId, setProxyAppId] = useState<AppId | null>(null);
  const [appMappings, setAppMappings] = useState<Record<AppId, AppId>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [allInstalledApps, setAllInstalledApps] = useState<any[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isShapePickerVisible, setIsShapePickerVisible] = useState(false);
  const [placement, setPlacement] = useState<IconPlacement | null>(null);
  const [showRoundShortcutBadge, setShowRoundShortcutBadge] = useState(true);
  const [selectedShape, setSelectedShape] = useState<'round' | 'square' | undefined>(undefined);
  const [isNamePickerVisible, setIsNamePickerVisible] = useState(false);
  const [isApplyingIcons, setIsApplyingIcons] = useState(false);
  const hasInitializedSelection = React.useRef(false);

  const [capturingAppId, setCapturingAppId] = useState<AppId | undefined>(undefined);
  const [selectedWallpaperUrl, setSelectedWallpaperUrl] = useState<
    string | null
  >(null);
  const [unlockedWallpapers, setUnlockedWallpapers] = useState<Set<string>>(new Set());
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadWallpaperUnlocks().then(keys => {
        if (active) setUnlockedWallpapers(previous => new Set([...previous, ...keys]));
      }).catch(error => console.warn('Could not load wallpaper unlocks:', error));
      return () => { active = false; };
    }, []),
  );
  const confirmationTimers = React.useRef<
    Record<string, ReturnType<typeof setTimeout>>
  >({});
  const captureIcons = React.useRef<
    Partial<Record<AppId, () => Promise<string>>>
  >({});
  const registerCapture = useCallback(
    (appId: AppId, capture: () => Promise<string>) => {
      captureIcons.current[appId] = capture;
    },
    [],
  );

  
  useEffect(() => {
    if (
      !hasInitializedSelection.current &&
      enabledIcons.size > 0 &&
      selectedApps.size === 0
    ) {
      const enabledAndInstalled = installedApps.filter(app =>
        enabledIcons.has(app.id),
      );

      if (enabledAndInstalled.length > 0) {
        const shuffled = [...enabledAndInstalled].sort(
          () => 0.5 - Math.random(),
        );
        setSelectedApps(new Set(shuffled.slice(0, 1).map(app => app.id)));
        hasInitializedSelection.current = true;
      }
    }
  }, [installedApps, enabledIcons, selectedApps.size]);

  
  useEffect(() => {
    setSelectedApps(prev => {
      const next = new Set<string>();
      prev.forEach(id => {
        if (enabledIcons.has(id)) {
          next.add(id);
        }
      });
      return next.size !== prev.size ? next : prev;
    });
  }, [enabledIcons]);

  
  useEffect(() => {
    const fetchIcons = async () => {
      const installedPackageNames = new Set(
        installedApps.map((app: any) => appStatus[app.id]?.packageName || app.packageName),
      );

      let cachedIcons: Record<string, string> = {};
      try {
        const stored = await AsyncStorage.getItem('currentAppIcons');
        if (stored) cachedIcons = JSON.parse(stored);
      } catch {}
      // Prune cached icons for apps that are no longer installed.
      Object.keys(cachedIcons).forEach((pkg) => {
        if (!installedPackageNames.has(pkg)) delete cachedIcons[pkg];
      });
      if (Object.keys(cachedIcons).length) {
        setCurrentIcons(prev => ({ ...cachedIcons, ...prev }));
      }

      const icons: Record<string, string> = { ...cachedIcons };
      let changed = Object.keys(cachedIcons).length !== Object.keys(icons).length;
      for (const app of installedApps) {
        try {
          const pkgName = appStatus[app.id]?.packageName || app.packageName;
          if (!icons[pkgName]) {
            const result = await HomeShortcut.getCurrentAppIcon({
              packageName: pkgName,
            });
            icons[pkgName] = result.base64;
            changed = true;
            setCurrentIcons(prev => ({ ...prev, [pkgName]: result.base64 }));
          }
        } catch (e) {
          console.error(`Failed to fetch icon for ${app.id}`, e);
        }
      }
      if (changed) {
        try {
          await AsyncStorage.setItem('currentAppIcons', JSON.stringify(icons));
        } catch {}
      }
    };

    fetchIcons();
  }, [installedApps, appStatus]);

  
  useEffect(() => {
    const preloadAllApps = async () => {
      try {
        const apps = await fetchAllInstalledApps();
        setAllInstalledApps(apps);
      } catch (e) {
        console.error('Failed to preload all apps for picker', e);
      }
    };
    preloadAllApps();
  }, []);


  
  useEffect(() => {
    const subscription = onShortcutPinned(event => {
      const app = SUPPORTED_APPS.find(a => {
        const primaryId = generateShortcutId(a.packageName, theme.id);
        if (
          event.shortcutId === primaryId ||
          event.shortcutId === `${primaryId}_named` ||
          event.shortcutId === `${primaryId}_unnamed` ||
          event.shortcutId.startsWith(`${primaryId}_named_`) ||
          event.shortcutId.startsWith(`${primaryId}_unnamed_`)
        ) {
          return true;
        }

        if (a.packageAlternatives) {
          return Object.values(a.packageAlternatives).some(
            pkg => {
              const altBase = generateShortcutId(pkg, theme.id);
              return (
                event.shortcutId === altBase ||
                event.shortcutId === `${altBase}_named` ||
                event.shortcutId === `${altBase}_unnamed` ||
                event.shortcutId.startsWith(`${altBase}_named_`) ||
                event.shortcutId.startsWith(`${altBase}_unnamed_`)
              );
            },
          );
        }
        return false;
      });

      if (app) {
        clearTimeout(confirmationTimers.current[app.id]);
        delete confirmationTimers.current[app.id];
      }
    });

    return () => {
      subscription.remove();
      Object.values(confirmationTimers.current).forEach(clearTimeout);
      confirmationTimers.current = {};
    };
  }, [theme.id]);

  const textColor = Colors.textPrimary;
  const secondaryTextColor = Colors.textSecondary;

  const openShapePicker = async (nextPlacement: IconPlacement) => {
    const hasTransparentBadge = await usesTransparentShortcutBadge().catch(() => false);
    const current = access.current;
    if (
      !mounted.current ||
      !navigation.isFocused() ||
      current.themeId !== nextPlacement.themeId ||
      current.iconAccess !== (nextPlacement.type === 'bulk' ? 'subscription' : 'rewarded')
    ) return;

    setShowRoundShortcutBadge(!hasTransparentBadge);
    setPlacement(nextPlacement);
    setIsShapePickerVisible(true);
  };

  const handleSetIcons = () => {
    if (iconAccess === 'loading' || unlocking.current) return;
    if (iconAccess !== 'subscription') {
      navigation.navigate('Premium');
      return;
    }
    if (!SUPPORTED_APPS.some(app => selectedApps.has(app.id))) {
      Alert.alert(
        'No apps selected',
        'Please select at least one app to apply the theme.',
      );
      return;
    }
    openShapePicker({ type: 'bulk', themeId: theme.id });
  };

  const handleIndividualIcon = async (appId: AppId, packageName?: string) => {
    if (iconAccess !== 'rewarded' || unlocking.current || isApplyingIcons) return;
    if (!packageName) {
      handleOpenPicker(appId);
      return;
    }

    const unlockKey = getIconUnlockKey(theme.id, appId, packageName);
    const nextPlacement: IconPlacement = { type: 'single', themeId: theme.id, appId, packageName, unlockKey };
    if (unlockedIcons.has(unlockKey)) {
      openShapePicker(nextPlacement);
      return;
    }

    unlocking.current = true;
    setPendingUnlock(unlockKey);
    try {
      if (await isIconUnlocked(unlockKey)) {
        if (mounted.current) {
          setUnlockedIcons(previous => new Set(previous).add(unlockKey));
          openShapePicker(nextPlacement);
        }
        return;
      }

      if (
        !mounted.current ||
        !navigation.isFocused() ||
        access.current.themeId !== theme.id ||
        access.current.iconAccess !== 'rewarded'
      ) return;

      let saved: Promise<boolean> | undefined;
      const outcome = await showRewardedAd(() => {
        saved = saveIconUnlock(unlockKey).then(
          () => true,
          error => {
            console.warn('Could not save rewarded icon unlock:', error);
            return false;
          },
        );
      });
      const persisted = await saved;
      if (!mounted.current) return;

      const showFeedback = access.current.themeId === theme.id &&
        access.current.iconAccess === 'rewarded' && navigation.isFocused();
      if (outcome === 'earned') {
        setUnlockedIcons(previous => new Set(previous).add(unlockKey));
        if (!persisted && showFeedback) {
          Alert.alert('Icon unlocked', 'This unlock is available for this visit. It could not be saved on this device.', [
            { text: 'OK', onPress: () => openShapePicker(nextPlacement) },
          ]);
        } else if (showFeedback) {
          await openShapePicker(nextPlacement);
        }
      } else if (outcome === 'unavailable' && showFeedback) {
        Alert.alert('Video unavailable', 'Please try again in a moment.');
      }
    } catch (error) {
      console.warn('Could not check the rewarded icon unlock:', error);
      if (mounted.current && navigation.isFocused() && access.current.themeId === theme.id) {
        Alert.alert('Could not check icon access', 'Please try again in a moment.');
      }
    } finally {
      unlocking.current = false;
      if (mounted.current) setPendingUnlock(null);
    }
  };

  const handleShapeSelection = (shape: 'round' | 'square') => {
    setSelectedShape(shape);
    setIsShapePickerVisible(false);
    setIsNamePickerVisible(true);
  };

  const cancelPlacement = () => {
    setIsShapePickerVisible(false);
    setIsNamePickerVisible(false);
    setSelectedShape(undefined);
    setPlacement(null);
  };

  const captureIcon = async (appId: AppId) => {
    delete captureIcons.current[appId];
    setCapturingAppId(appId);

    let attempts = 0;
    while (!captureIcons.current[appId] && attempts < 20) {
      await new Promise<void>(resolve => setTimeout(resolve, 50));
      attempts++;
    }
    const capture = captureIcons.current[appId];
    if (!capture) throw new Error('Capture function not ready');

    await new Promise<void>(resolve => setTimeout(resolve, 100));
    const png = await capture();
    if (!png) throw new Error('Could not capture icon');
    return png;
  };

  const finalApplyTheme = async (withName: boolean, color: string) => {
    try {
      if (!placement || !selectedShape) return;

      const isSingle = placement.type === 'single';
      const canApply = () => {
        const current = access.current;
        return mounted.current &&
          navigation.isFocused() &&
          current.themeId === placement.themeId &&
          (placement.type === 'single'
            ? current.iconAccess === 'rewarded' && unlockedIcons.has(placement.unlockKey)
            : current.iconAccess === 'subscription');
      };
      const appsToApply = SUPPORTED_APPS.filter(app =>
        placement.type === 'single' ? app.id === placement.appId : selectedApps.has(app.id),
      );
      let requested = 0;
      let placementError: string | undefined;

      for (const app of appsToApply) {
        if (!canApply()) break;

        try {
          const defaultPackage = appStatus[app.id]?.packageName || app.packageName;
          const mappedId = appMappings[app.id];
          const appPackageName = placement.type === 'single'
            ? placement.packageName
            : selectedShape === 'round' && mappedId
              ? SUPPORTED_APPS.find(candidate => candidate.id === mappedId)?.packageName || mappedId
              : defaultPackage;
          const shortcutBaseId = placement.type === 'single'
            ? `rewarded_${encodeURIComponent(placement.unlockKey)}`
            : generateShortcutId(defaultPackage, theme.id);
          const iconPngBase64 = await captureIcon(app.id);
          if (!canApply()) break;

          const config = {
            appPackageName,
            shortcutId: shortcutBaseId,
            label: withName ? app.name : '',
            iconColor: theme.icon.value,
            backgroundColor: theme.background.value,
            iconPngBase64,
            themeId: theme.id,
            isPro: !isSingle && theme.isPremium,
          };

          const colorSuffix = color.trim().toLowerCase() || 'none';
          const result = selectedShape === 'round'
            ? await createShortcut({
                ...config,
                shortcutId: `${shortcutBaseId}_${withName ? 'named' : 'unnamed'}_${colorSuffix}`,
                labelColor: color,
              })
            : await createSquareWidget({
                ...config,
                showLabel: withName,
                labelColor: withName
                  ? color === 'white' ? '#FFFFFF' : color === 'black' ? '#000000' : color || getContrastColor(theme.background.value)
                  : '#FFFFFF',
              });

          if (result.success) {
            requested++;
            if (selectedShape === 'round' && !isSingle) {
              confirmationTimers.current[app.id] = setTimeout(() => {
                delete confirmationTimers.current[app.id];
              }, 15000);
            }
          } else {
            placementError = result.message;
          }
        } catch (error) {
          console.error(`Could not place icon for ${app.id}:`, error);
        } finally {
          setCapturingAppId(undefined);
        }
      }

      if (!mounted.current || !navigation.isFocused() || access.current.themeId !== placement.themeId) return;
      if (requested > 0) {
        showToast(isSingle ? 'Confirm placement on your home screen' : `Theme applied as ${selectedShape} ${withName ? 'with' : 'without'} names!`);
      } else if (canApply()) {
        Alert.alert('Could not add icons', placementError || 'Please try again.');
      } else if (
        access.current.iconAccess === 'locked' ||
        (!isSingle && access.current.iconAccess === 'rewarded')
      ) {
        navigation.navigate('Premium');
      }
    } finally {
      setIsApplyingIcons(false);
      cancelPlacement();
    }
  };

  const handleToggleSave = async () => {
    if (isSaved) {
      const success = await unsaveTheme(theme.id);
      if (success) setIsSaved(false);
    } else {
      const result = await saveTheme(theme);
      if (result.success) setIsSaved(true);
    }
  };

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  const toggleSelection = useCallback(
    (appId: AppId) => {
      const isInstalled = appStatus[appId]?.installed;
      const mappedId = appMappings[appId];
      const isMappedSelected = mappedId ? selectedApps.has(mappedId) : false;

      if (!isInstalled && (!mappedId || !isMappedSelected)) {
        showToast('You need to select the default app to check');
        return;
      }

      setSelectedApps(prev => {
        const next = new Set(prev);
        if (next.has(appId)) {
          next.delete(appId);
        } else {
          next.add(appId);
          
          const targetMappedId = appMappings[appId];
          if (targetMappedId) {
            next.add(targetMappedId);
          }
        }
        return next;
      });
    },
    [appStatus, appMappings, selectedApps, showToast],
  );

  const sortedApps = useMemo(() => {
    return SUPPORTED_APPS.filter(app => enabledIcons.has(app.id)).sort(
      (a, b) => {
        const aInstalled = appStatus[a.id]?.installed;
        const bInstalled = appStatus[b.id]?.installed;

        if (aInstalled && !bInstalled) return -1;
        if (!aInstalled && bInstalled) return 1;
        return a.name.localeCompare(b.name);
      },
    );
  }, [appStatus, enabledIcons]);

  const filteredInstalledApps = useMemo(() => {
    const sourceList = isPickerVisible ? allInstalledApps : installedApps;
    return sourceList.filter(app => {
      const name = app?.appName || '';
      return name.toLowerCase().includes(searchQuery.toLowerCase());
    });
  }, [installedApps, allInstalledApps, searchQuery, isPickerVisible]);

  const handleOpenPicker = (appId: AppId) => {
    setProxyAppId(appId);
    setIsPickerVisible(true);
    setSearchQuery('');
  };

  const containerDynamic = { backgroundColor: isDarkMode ? '#121212' : Colors.background };
  const headerImage = (theme.background?.type === 'pattern' ? theme.background.value : undefined) || theme.previewUrl;

  return (
    <SafeAreaView
      style={[styles.container, containerDynamic]}
      edges={['bottom', 'left', 'right']}
    >
      {/* @ts-ignore */}
      {/* <StatusBar translucent backgroundColor="transparent" barStyle={isDarkMode ? 'light-content' : 'dark-content'} /> */}
      <>
        <View style={styles.hiddenCaptures} pointerEvents="none">
          <ShortcutIconCapture
            appId={capturingAppId}
            theme={theme}
            shape={selectedShape}
            onCaptureReady={registerCapture}
          />
        </View>

        <View style={[styles.fixedHeader, { position: 'relative', overflow: 'hidden', minHeight: insets.top, backgroundColor: theme.icon.value }]}>
          {headerImage && (
            <Image
              source={{ uri: 'https://res.cloudinary.com/q1mpw8j0/image/upload/v1795249878/59d85fdf5cd9aea7802a4b926ed2dd2b.jpg' }}
              style={[StyleSheet.absoluteFill]}
              resizeMode="cover"
            />
          )}
          <View style={[styles.header, { overflow: 'hidden', paddingTop: insets.top + Spacing.sm, paddingBottom: Spacing.sm, backgroundColor: 'transparent' }]}>
            {/* {theme.previewUrl && ( */}
              <BlurView
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
                blurType={isDarkMode ? 'dark' : 'light'}
                blurAmount={14}
                blurRounds={8}
                overlayColor={'transparent'}
              />
            {/* )} */}
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backButton}
            >
              <Ionicons name="chevron-back" size={28} color={textColor} />
            </TouchableOpacity>
            <FontText color={textColor} size={Typography.sizes.h2} name="bold" style={styles.textAlignCenter}>
              {theme.name}
            </FontText>
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.headerAction}
                onPress={handleToggleSave}
              >
                <Ionicons
                  name={isSaved ? 'heart' : 'heart-outline'}
                  size={24}
                  color={isSaved ? '#FF4B4B' : textColor}
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {theme.wallpapers && theme.wallpapers.length > 0 && (
          <View style={styles.wallpapersSection}>
            <View style={[styles.sectionHeader, styles.sectionHeaderInline]}>
              <FontText color={textColor} size={Typography.sizes.h3} name="semibold">
                Matching Wallpapers
              </FontText>
              <TouchableOpacity
                style={styles.wallpaperSectionBadge}
                onPress={() => navigation.navigate('ThemeHomeScreenPreview', { theme })}
              >
                <Ionicons name="eye-outline" size={14} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.wallpapersList}
            >
              {theme.wallpapers.map((asset, index) => {
                const url = typeof asset === 'string' ? asset : asset.url;
                const isUnlocked = unlockedWallpapers.has(getWallpaperUnlockKey(theme.id, url));
                const badge = theme.isPremium
                  ? isPremium ? null : 'PRO'
                  : isPremium || isUnlocked ? 'Free' : 'Unlock';
                return (
                <TouchableOpacity
                  key={index}
                  style={styles.wallpaperThumbnail}
                  activeOpacity={1}
                  onPress={() => setSelectedWallpaperUrl(url)}
                >
                  <Image
                    source={{ uri: url }}
                    style={styles.wallpaperImageThumbnail}
                    resizeMode="cover"
                  />
                  {badge && (
                    <View style={styles.wallpaperLockBadge}>
                      {badge !== 'Free' && <Ionicons name="lock-closed" size={8} color="white" />}
                      <FontText color="#FFFFFF" size={10} name="bold" style={styles.uppercaseText}>{badge}</FontText>
                    </View>
                  )}
                </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}
        <AdBanner />
        <View style={styles.sectionHeader}>
          <FontText color={textColor} size={Typography.sizes.h3} name="semibold">
            Choose icons
          </FontText>
          <View style={styles.rowCenter}>
            <TouchableOpacity
              onPress={() => navigation.navigate('IconManagement')}
              style={styles.manageIconsButton}
            >
              <Ionicons
                name="add-circle-outline"
                size={16}
                color={Colors.primary}
              />
              <FontText color={Colors.primary} size={Typography.sizes.caption} name="medium" style={styles.ml4}>Manage Icons</FontText>
            </TouchableOpacity>
          </View>
        </View>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View>
            {loading ? (
              <View style={styles.mtMd}>
                <SkeletonPlaceholder
                  borderRadius={4}
                  highlightColor={isDarkMode ? '#2A2A2A' : '#E1E1E1'}
                  backgroundColor={isDarkMode ? '#1E1E1E' : '#F0F0F0'}
                >
                  {[...Array(6)].map((_, i) => (
                    <View
                      key={i}
                      style={styles.skeletonRow}
                    >
                      <View
                        style={styles.skeletonIcon}
                      />
                      <View
                        style={styles.skeletonBar}
                      />
                      <View style={styles.skeletonDot} />
                    </View>
                  ))}
                </SkeletonPlaceholder>
              </View>
            ) : (
              sortedApps.map(app => {
                const isInstalled = appStatus[app.id]?.installed;
                const mappedId = appMappings[app.id];
                const isMappedSelected = mappedId
                  ? selectedApps.has(mappedId)
                  : false;
                const disabled = !isInstalled && (!mappedId || !isMappedSelected);
                const targetPackage = mappedId || (isInstalled
                  ? appStatus[app.id]?.packageName || app.packageName
                  : undefined);
                const unlockKey = targetPackage && getIconUnlockKey(theme.id, app.id, targetPackage);
                const isUnlocked = !!unlockKey && unlockedIcons.has(unlockKey);

                return (
                  <AppSelectionRow
                    key={app.id}
                    appId={app.id}
                    theme={theme}
                    isSelected={selectedApps.has(app.id)}
                    onToggle={() => toggleSelection(app.id)}
                    currentIconBase64={
                      currentIcons[
                        mappedId ||
                          appStatus[app.id]?.packageName ||
                          app.packageName
                      ]
                    }
                    onPlusPress={iconAccess === 'locked' ? undefined : () => handleOpenPicker(app.id)}
                    disabled={isPremium && disabled}
                    isDarkMode={isDarkMode}
                    showSelection={iconAccess === 'subscription'}
                    individualAction={iconAccess === 'locked' ? {
                      label: 'Get PRO',
                      onPress: () => navigation.navigate('Premium'),
                      disabled: false,
                      loading: false,
                    } : iconAccess === 'rewarded' ? {
                      label: !targetPackage ? 'Choose app' : isUnlocked ? 'Apply' : 'Unlock',
                      onPress: () => handleIndividualIcon(app.id, targetPackage),
                      disabled: pendingUnlock !== null || isApplyingIcons,
                      loading: (pendingUnlock !== null && pendingUnlock === unlockKey) ||
                        (isApplyingIcons && placement?.type === 'single' && placement.unlockKey === unlockKey),
                    } : undefined}
                  />
                );
              })
            )}
          </View>
        </ScrollView>

        <View style={styles.footer}>
          {!subscriptionLoading && isPremium && (
            <View style={styles.selectedCountBlock}>
              <FontText color={textColor} size={Typography.sizes.h2} name="bold" style={styles.selectedCountNumber}>
                {selectedApps.size}
              </FontText>
              <FontText color={secondaryTextColor} size={Typography.sizes.caption} name="medium" style={styles.selectedCountLabel}>
                Selected
              </FontText>
            </View>
          )}
          <PrimaryButton
            title="Set Icons"
            onPress={handleSetIcons}
            style={styles.applyButton}
            disabled={pendingUnlock !== null}
            loading={subscriptionLoading || (isApplyingIcons && placement?.type === 'bulk')}
            icon={!isPremium ? { name: 'lock-closed' } : undefined}
          />
        </View>
      </>

      {toastMessage && (
        <View style={styles.toast}>
          <FontText color="#FFF" size={Typography.sizes.body} style={styles.textAlignCenter}>{toastMessage}</FontText>
        </View>
      )}

      {selectedWallpaperUrl && (
        <WallpaperSelectionModal
          key={`${theme.id}:${selectedWallpaperUrl}`}
          wallpaperUrl={selectedWallpaperUrl}
          themeId={theme.id}
          isPremiumTheme={theme.isPremium}
          onUnlocked={key => setUnlockedWallpapers(previous => new Set(previous).add(key))}
          onClose={() => setSelectedWallpaperUrl(null)}
          onUpgrade={() => {
            setSelectedWallpaperUrl(null);
            navigation.navigate('Premium');
          }}
        />
      )}

      <ShapeNameSelectionModal
        visible={isNamePickerVisible}
        isDarkMode={isDarkMode}
        onClose={cancelPlacement}
        onSelect={(withName, color) => {
          setIsApplyingIcons(true);
          setIsNamePickerVisible(false);

          requestAnimationFrame(() => {
            finalApplyTheme(withName, color);
          });
        }}
      />

      <Modal visible={isShapePickerVisible} onRequestClose={cancelPlacement} transparent animationType="fade">
        <View style={[styles.modalOverlay, styles.justifyCenter, styles.alignCenter]}>
          <View style={styles.modalContentShapePicker}>
            <FontText color={textColor} size={Typography.sizes.h3} name="bold" style={styles.textAlignCenter}>
              Which style do you want to set?
            </FontText>
            {placement?.type === 'bulk' && (
              <FontText color={secondaryTextColor} size={Typography.sizes.bodySmall} name="regular" style={styles.textCenterMb24}>
                You can add both at once.
              </FontText>
            )}

            <View style={styles.shapeOptionsRow}>
              <TouchableOpacity
                style={styles.shapeOption}
                onPress={() => handleShapeSelection('round')}
              >
                <FontText color={textColor} size={Typography.sizes.body} name="semibold">Round</FontText>
                <View style={styles.shapePreviewContainer}>
                  <View style={styles.roundShapePreview}>
                    <WhatsAppIcon width={'65%'} height="65%" />
                  </View>
                  {showRoundShortcutBadge && (
                    <View style={styles.previewBadge}>
                      <LogoIcon width="15" height="15" />
                    </View>
                  )}
                </View>
                <View style={styles.infoContainer}>
                  <View style={styles.infoRow}>
                    <Ionicons
                      name={showRoundShortcutBadge ? 'alert-circle' : 'checkmark-circle'}
                      size={14}
                      color={showRoundShortcutBadge ? '#FFC107' : Colors.success}
                    />
                    <FontText color={secondaryTextColor} size={Typography.sizes.caption} name="regular" style={styles.lh14}>
                      {showRoundShortcutBadge ? 'Badge depends on the launcher' : 'No Watermark'}
                    </FontText>
                  </View>
                  <View style={styles.infoRow}>
                    <Ionicons name="checkmark-circle" size={14} color={Colors.success} />
                    <FontText color={secondaryTextColor} size={Typography.sizes.caption} name="regular" style={styles.lh14}>Can be added to the Dock & Folder</FontText>
                  </View>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.shapeOption}
                onPress={() => handleShapeSelection('square')}
              >
                <FontText color={textColor} size={Typography.sizes.body} name="semibold">Square</FontText>
                <View style={styles.shapePreviewContainer}>
                  <View style={styles.squareShapePreview}>
                    <WhatsAppIcon width={'65%'} height="65%" />
                  </View>
                </View>
                <View style={styles.infoContainer}>
                  <View style={styles.infoRow}>
                    <Ionicons name="checkmark-circle" size={14} color={Colors.success} />
                    <FontText color={secondaryTextColor} size={Typography.sizes.caption} name="regular" style={styles.lh14}>No Watermark</FontText>
                  </View>
                  <View style={styles.infoRow}>
                    <Ionicons name="alert-circle" size={14} color="#FFC107" />
                    <FontText color={secondaryTextColor} size={Typography.sizes.caption} name="regular" style={styles.lh14}>Cannot be added to Dock & Folder</FontText>
                  </View>
                </View>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.closeShapePicker}
              onPress={cancelPlacement}
            >
              <FontText color={secondaryTextColor} size={Typography.sizes.caption} style={styles.mt10}>Cancel</FontText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={isPickerVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.modalContent,
              { backgroundColor: Colors.surface },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={styles.searchContainer}>
                <Ionicons
                  name="search"
                  size={20}
                  color={secondaryTextColor}
                  style={styles.searchIcon}
                />
                <TextInput
                  style={[styles.searchInput, { color: textColor }]}
                  placeholder="Choose the app to open on..."
                  placeholderTextColor={secondaryTextColor}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
              </View>
              <TouchableOpacity
                onPress={() => {
                  setIsPickerVisible(false);
                  setSearchQuery('');
                }}
              >
                <Ionicons name="close" size={24} color={textColor} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalListContainer}>
              {allInstalledApps.length === 0 ? (
                <View style={styles.loadingState}>
                  <ActivityIndicator size="large" color={Colors.primary} />
                  <FontText color={secondaryTextColor} size={Typography.sizes.body} style={styles.mtMd}>
                    Fetching apps from device...
                  </FontText>
                </View>
              ) : (
                <FlatList
                  data={filteredInstalledApps}
                  keyExtractor={item => item.id}
                  renderItem={({ item }) => {
                    const pkgName = item.packageName || item.id;

                    return (
                      <TouchableOpacity
                        style={styles.appOption}
                        onPress={async () => {
                          if (proxyAppId) {
                            let iconBase64 = currentIcons[pkgName];

                            if (!iconBase64) {
                              try {
                                const result =
                                  await HomeShortcut.getCurrentAppIcon({
                                    packageName: pkgName,
                                  });
                                iconBase64 = result.base64;
                                setCurrentIcons(prev => ({
                                  ...prev,
                                  [pkgName]: iconBase64,
                                }));
                              } catch (e) {
                                console.error(
                                  'Failed to fetch selected app icon',
                                  e,
                                );
                              }
                            }

                            const selectedAppId = item.id;
                            setAppMappings(prev => ({
                              ...prev,
                              [proxyAppId]: selectedAppId,
                            }));
                            if (isPremium) {
                              setSelectedApps(prev => {
                                const next = new Set(prev);
                                next.add(selectedAppId);
                                return next;
                              });
                            }
                          }
                          setIsPickerVisible(false);
                        }}
                      >
                        <View style={styles.appOptionContent}>
                          <PickerAppIcon
                            appId={pkgName}
                            currentIcons={currentIcons}
                            setCurrentIcons={setCurrentIcons}
                            isDarkMode={isDarkMode}
                          />
                          <FontText color={textColor} size={Typography.sizes.body} name="medium" style={styles.flex1}>
                            {item.appName}
                          </FontText>
                          <FontText color={secondaryTextColor} size={Typography.sizes.caption} style={styles.opacity6}>
                            {' '}
                            (Default)
                          </FontText>
                        </View>
                      </TouchableOpacity>
                    );
                  }}
                />
              )}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  hiddenCaptures: { position: 'absolute', left: -600, top: 0 },
  scrollContent: {
    paddingHorizontal: Layout.screenPadding,
    paddingBottom: Spacing.xl,
  },
  fixedHeader: { },
  headerBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 0,
  },
  header: {
    paddingHorizontal: Layout.screenPadding,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    overflow: 'hidden',
    // marginBottom: Spacing.lg,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerAction: {
    padding: 4,
  },
  backButton: {
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  themePreviewImage: {
    flex: 1,
    height: 110,
    marginBottom: Spacing.md,
    backgroundColor: '#333',
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  previewButtonSmall: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  appsSection: { marginTop: Spacing.xl },
  sectionHeader: {
    paddingHorizontal: Layout.screenPadding,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
  selectionCount: {
    fontSize: Typography.sizes.caption,
    fontWeight: Typography.weights.regular,
  },
  manageIconsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 4,
    borderRadius: Radius.sm,
  },
  footer: {
    padding: Spacing.lg,
    paddingBottom: Spacing.xxl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  selectedCountBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 48,
  },
  selectedCountNumber: { textAlign: 'center', lineHeight: 24 },
  selectedCountLabel: { textAlign: 'center' },
  applyButton: { flex: 1 },
  wallpapersSection: {
    marginBottom: Spacing.xl,
    paddingHorizontal: Layout.screenPadding,
    marginTop: Spacing.xl,
  },
  wallpapersList: { paddingRight: Layout.screenPadding },
  wallpaperThumbnail: {
    width: 100,
    height: 160,
    borderRadius: Radius.md,
    marginRight: Spacing.md,
    overflow: 'hidden',
    backgroundColor: '#333',
    position: 'relative',
  },
  wallpaperImageThumbnail: {
    width: '100%',
    height: '100%',
  },
  wallpaperLockBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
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
  wallpaperSectionBadge: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 2,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  toast: {
    position: 'absolute',
    bottom: 100,
    left: 20,
    right: 20,
    backgroundColor: '#333',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderRadius: 24,
    padding: 24,
    width: '100%',
    height: '82%',
    alignSelf: 'center',
    justifyContent: 'flex-start',
    paddingBottom: 40,
  },
  modalListContainer: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  shapeOptionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
    marginBottom: 30,
  },
  shapeOption: {
    alignItems: 'center',
    gap: 12,
    width: 140,
  },
  shapePreviewContainer: {
    width: 80,
    height: 80,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    position: 'relative',
  },
  previewBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    backgroundColor: Colors.background,
    borderRadius: 7,
    padding: 3,
  },
  infoContainer: {
    gap: 6,
    alignItems: 'flex-start',
    width: '100%',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 28,
  },
  roundShapePreview: {
    width: 60,
    height: 60,
    borderRadius: 25,
    backgroundColor: Colors.primary,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareShapePreview: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: Colors.primary,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeShapePicker: {
    marginTop: 10,
    padding: 10,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flex: 1,
    marginRight: 12,
  },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '400',
  },
  loadingState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 40,
  },
  appOption: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  appOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  appOptionIcon: {
    width: 32,
    height: 32,
    borderRadius: 6,
    marginRight: 12,
  },
  appOptionIconPlaceholder: {
    width: 32,
    height: 32,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  textAlignCenter: { textAlign: 'center' },
  uppercaseText: { textTransform: 'uppercase' },
  rowCenter: { flexDirection: 'row', alignItems: 'center' },
  ml4: { marginLeft: 4 },
  mtMd: { marginTop: Spacing.md },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm },
  skeletonIcon: { width: 40, height: 40, borderRadius: 8, marginRight: Spacing.sm },
  skeletonBar: { width: '70%', height: 20, borderRadius: 4, marginRight: Spacing.sm },
  skeletonDot: { width: 20, height: 20, borderRadius: 10 },
  textCenterMb24: { textAlign: 'center', marginBottom: 24 },
  lh14: { lineHeight: 14 },
  mt10: { marginTop: 10 },
  flex1: { flex: 1 },
  opacity6: { opacity: 0.6 },

  justifyCenter: { justifyContent: 'center' },
  alignCenter: { alignItems: 'center' },
  modalContentShapePicker: {
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    height: 'auto',
    maxHeight: '75%',
    width: '92%',
    padding: 24,
    borderRadius: 24,
  },
  sectionHeaderInline: { paddingHorizontal: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
});