import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import RevenueCatUI from 'react-native-purchases-ui';
import Icon from 'react-native-vector-icons/Ionicons';
import FontText from '../components/FontText';
import { Colors, Layout, Radius, Spacing, TouchTarget, Typography } from '../constants/design';
import { useSubscription } from '../context/SubscriptionContext';
import type { RootStackParamList } from '../types/navigation';

const FEATURE_GRAPHIC = require('../assets/images/aura_feature_graphic.png');
const { body, bodySmall, caption, h1, h3, h4 } = Typography.sizes;

const BENEFITS = [
  { icon: 'sparkles', text: '100+ premium icon themes' },
  { icon: 'layers-outline', text: 'Exclusive icon styles & layouts' },
  { icon: 'images-outline', text: 'HD matching wallpapers' },
  { icon: 'volume-mute-outline', text: 'Completely ad-free experience' },
  { icon: 'flash-outline', text: 'Priority updates & new themes' },
];

const PLAN_NAMES = {
  lifetime: 'Lifetime access',
  yearly: 'Yearly subscription',
  monthly: 'Monthly subscription',
  none: 'Premium access',
};

export default function PremiumScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'Premium'>) {
  const {
    isPremium,
    planType,
    expirationDate,
    restorePurchases,
    getManageSubscriptionUrl,
    updateSubscriptionState,
    currentOffering,
    offeringLoading,
    refreshSubscription,
  } = useSubscription();

  const [retryingPlans, setRetryingPlans] = useState(false);

  const handleRetryPlans = async () => {
    setRetryingPlans(true);
    try {
      await refreshSubscription();
    } finally {
      setRetryingPlans(false);
    }
  };

  const handleClose = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('HomeStack');
    }
  };

  const handleManageSubscription = async () => {
    const result = await getManageSubscriptionUrl();
    if (result.success && result.url) {
      Linking.openURL(result.url).catch(() => {
        Alert.alert('Error', 'Could not open subscription management page.');
      });
    } else {
      Alert.alert('Error', result.error || 'Could not retrieve management URL.');
    }
  };

  const handleRestore = async () => {
    const result = await restorePurchases();
    if (!result.success) {
      Alert.alert('Restore failed', result.error || 'Could not restore purchases.');
    } else if (result.isPremium) {
      Alert.alert('Success', 'Purchases restored successfully.');
    } else {
      Alert.alert('No purchases found', 'We could not find an active premium subscription.');
    }
  };

  const expiry = expirationDate ? new Date(expirationDate) : null;
  const daysLeft = expiry ? Math.max(0, Math.ceil((expiry.getTime() - Date.now()) / 86_400_000)) : null;

  return (
    <SafeAreaView
      edges={isPremium ? ['top', 'bottom', 'left', 'right'] : ['top', 'left', 'right']}
      style={styles.container}
    >
      <View style={styles.header}>
        <FontText accessibilityRole="header" color="textPrimary" size={h4} name="bold" allowFontScaling>
          Premium
        </FontText>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Close Premium"
          onPress={handleClose}
          style={styles.closeButton}
        >
          <Icon name="close" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {isPremium ? (
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          <View style={styles.featureGraphic}>
            <Image source={FEATURE_GRAPHIC} style={styles.featureImage} resizeMode="contain" />
          </View>

          <View style={styles.hero}>
            <View style={styles.heroHeading}>
              <View style={styles.proIcon}>
                <Icon name="diamond" size={21} color={Colors.primary} />
              </View>
              <FontText accessibilityRole="header" color="textPrimary" size={h1} name="bold" style={styles.heroTitle} allowFontScaling>
                IconAura PRO
              </FontText>
            </View>
            <FontText color="textSecondary" size={bodySmall} lineHeightFactor={1.4} allowFontScaling>
              Your premium benefits are active.
            </FontText>
          </View>

          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <FontText color="textSecondary" size={bodySmall} name="semibold" allowFontScaling>
                Current plan
              </FontText>
              <View style={styles.activeBadge}>
                <Icon name="checkmark-circle" size={15} color={Colors.secondary} />
                <FontText color="secondary" size={caption} name="bold" allowFontScaling>Active</FontText>
              </View>
            </View>
            <FontText color="textPrimary" size={h3} name="bold" allowFontScaling>
              {PLAN_NAMES[planType]}
            </FontText>
            {planType === 'lifetime' ? (
              <View style={styles.planDetails}>
                <Icon name="infinite" size={19} color={Colors.secondary} />
                <FontText color="textSecondary" size={bodySmall} style={styles.flexText} allowFontScaling>
                  Lifetime access with no renewals.
                </FontText>
              </View>
            ) : expiry && daysLeft !== null ? (
              <View style={styles.planDetails}>
                <View style={styles.detailItem}>
                  <FontText color="textSecondary" size={caption} allowFontScaling>Expires on</FontText>
                  <FontText color="textPrimary" size={bodySmall} name="bold" allowFontScaling>
                    {expiry.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                  </FontText>
                </View>
                <View style={styles.detailItem}>
                  <FontText color="textSecondary" size={caption} allowFontScaling>Remaining</FontText>
                  <FontText color="textPrimary" size={bodySmall} name="bold" allowFontScaling>
                    {daysLeft} {daysLeft === 1 ? 'day' : 'days'}
                  </FontText>
                </View>
              </View>
            ) : null}
          </View>

          <View style={styles.card}>
            <FontText accessibilityRole="header" color="textPrimary" size={body} name="bold" allowFontScaling>
              Your PRO benefits
            </FontText>
            {BENEFITS.map(({ icon, text }) => (
              <View key={text} style={styles.benefitRow}>
                <View style={styles.benefitIcon}>
                  <Icon name={icon} size={17} color={Colors.primary} />
                </View>
                <FontText color="textPrimary" size={bodySmall} style={styles.flexText} allowFontScaling>
                  {text}
                </FontText>
              </View>
            ))}
          </View>

          <View style={styles.actions}>
            <TouchableOpacity accessibilityRole="button" style={styles.manageButton} onPress={handleManageSubscription}>
              <Icon name="card-outline" size={20} color={Colors.textPrimary} />
              <FontText color="textPrimary" size={bodySmall} name="bold" style={styles.flexText} allowFontScaling>
                Manage subscription
              </FontText>
              <Icon name="chevron-forward" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" style={styles.restoreButton} onPress={handleRestore}>
              <FontText color="textSecondary" size={bodySmall} name="semibold" allowFontScaling>
                Restore purchases
              </FontText>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : offeringLoading || retryingPlans ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <FontText color="textSecondary" size={bodySmall} name="semibold" allowFontScaling>
            Preparing premium plans…
          </FontText>
        </View>
      ) : currentOffering?.availablePackages.length ? (
        <RevenueCatUI.Paywall
          options={{ offering: currentOffering }}
          onPurchaseCompleted={({ customerInfo }) => updateSubscriptionState(customerInfo)}
          onRestoreCompleted={({ customerInfo }) => updateSubscriptionState(customerInfo)}
        />
      ) : (
        <View style={styles.loadingContainer}>
          <FontText color="textPrimary" size={h4} name="bold" style={styles.unavailableText}>
            Premium plans are unavailable right now
          </FontText>
          <TouchableOpacity accessibilityRole="button" style={styles.restoreButton} onPress={handleRetryPlans}>
            <FontText color={Colors.primary} size={body} name="bold">Try again</FontText>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.restoreButton} onPress={handleRestore}>
            <FontText color="textSecondary" size={bodySmall} name="semibold">Restore purchases</FontText>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    minHeight: TouchTarget.min + Spacing.sm * 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: TouchTarget.min + Spacing.lg,
  },
  closeButton: {
    position: 'absolute',
    right: Spacing.lg,
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radius.full,
    backgroundColor: Colors.backgroundSecondary,
    borderColor: Colors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, paddingHorizontal: Layout.screenPadding },
  unavailableText: { textAlign: 'center' },
  scrollView: { flex: 1 },
  scrollContent: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: Layout.maxContentWidth,
    paddingHorizontal: Layout.screenPadding,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  featureGraphic: {
    aspectRatio: 1024 / 500,
    overflow: 'hidden',
    borderRadius: Radius.xl,
    backgroundColor: Colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  featureImage: { width: '100%', height: '100%' },
  hero: { gap: Spacing.sm },
  heroHeading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  heroTitle: { flexShrink: 1 },
  proIcon: {
    width: TouchTarget.min,
    height: TouchTarget.min,
    borderRadius: Radius.md,
    backgroundColor: Colors.backgroundSecondary,
    borderColor: Colors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    padding: Spacing.lg,
    gap: Spacing.md,
    borderRadius: Radius.xl,
    backgroundColor: Colors.backgroundSecondary,
    borderColor: Colors.border,
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: Colors.surface,
    borderRadius: Radius.full,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  planDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  detailItem: { flex: 1, minWidth: 94, gap: Spacing.xs },
  flexText: { flex: 1 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  benefitIcon: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { gap: Spacing.xs },
  manageButton: {
    minHeight: TouchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: Radius.lg,
    borderColor: Colors.border,
    borderWidth: 1,
  },
  restoreButton: {
    minHeight: TouchTarget.min,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.sm,
  },
});
