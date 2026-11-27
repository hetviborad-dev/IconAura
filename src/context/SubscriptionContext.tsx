import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import { Alert, AppState, AppStateStatus } from 'react-native';
import Purchases, { CustomerInfo, type PurchasesOffering } from 'react-native-purchases';
import { SubscriptionConfig } from '../constants/subscriptions';
import { syncProAssets } from '../services/proAssetService';

export interface SubscriptionState {
  isPremium: boolean;
  loading: boolean;
  planType: 'none' | 'monthly' | 'yearly' | 'lifetime';
  expirationDate: string | null;
  currentOffering: PurchasesOffering | null;
  offeringLoading: boolean;
}

interface SubscriptionContextType extends SubscriptionState {
  purchasePackage: (packageToBuy: any) => Promise<{ success: boolean; isPremium: boolean; error?: string }>;
  restorePurchases: () => Promise<{ success: boolean; isPremium: boolean; error?: string }>;
  getManageSubscriptionUrl: () => Promise<{ success: boolean; url?: string; error?: string }>;
  refreshSubscription: () => Promise<void>;
  updateSubscriptionState: (customerInfo: CustomerInfo) => void;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const lastKnownPremium = useRef<boolean | null>(null);
  const [state, setState] = useState<SubscriptionState>({
    isPremium: false,
    loading: true,
    planType: 'none',
    expirationDate: null,
    currentOffering: null,
    offeringLoading: true,
  });

  const updateStateFromCustomerInfo = useCallback((customerInfo: CustomerInfo) => {
    if (!customerInfo || !customerInfo.entitlements) return;
    const activeEntitlements = customerInfo.entitlements.active || {};
    const entitlement = activeEntitlements[SubscriptionConfig.premiumEntitlementId];
    const isPremium = entitlement !== undefined;

    let planType: 'none' | 'monthly' | 'yearly' | 'lifetime' = 'none';
    let expirationDate: string | null = null;

    if (entitlement) {
      expirationDate = entitlement.expirationDate || null;

      const productId = entitlement.productIdentifier || '';
      if (productId.toLowerCase().includes('lifetime')) {
        planType = 'lifetime';
      } else if (productId.toLowerCase().includes('yearly') || productId.toLowerCase().includes('annual')) {
        planType = 'yearly';
      } else if (productId.toLowerCase().includes('monthly')) {
        planType = 'monthly';
      } else if (!expirationDate) {
        planType = 'lifetime';
      }
    }

    const previousPremium = lastKnownPremium.current;
    lastKnownPremium.current = isPremium;
    const shouldExplainManualRemoval = !isPremium && previousPremium !== false;

    syncProAssets(isPremium)
      .then(({ manualRemovalLabels, shortcutsDisabled }) => {
        if (shouldExplainManualRemoval && manualRemovalLabels.length > 0) {
          const labels = manualRemovalLabels.slice(0, 5).join(', ');
          const additionalCount = manualRemovalLabels.length - 5;
          const suffix = additionalCount > 0 ? ` and ${additionalCount} more` : '';
          const instructions = shortcutsDisabled
            ? 'The Pro shortcuts and widgets are disabled, but Android cannot remove pinned items for you.'
            : 'This Android version cannot disable pinned shortcuts automatically.';
          Alert.alert(
            'Pro assets disabled',
            `${instructions} Long-press and remove.`,
          );
        }
      })
      .catch(error => {
        console.error('Failed to sync Pro assets:', error);
        if (lastKnownPremium.current === isPremium) {
          lastKnownPremium.current = previousPremium;
        }
      });

    setState(prev => ({
      ...prev,
      isPremium,
      loading: false,
      planType,
      expirationDate,
    }));
  }, []);

  const checkSubscription = useCallback(async () => {
    await Promise.all([
      Purchases.getCustomerInfo()
        .then(updateStateFromCustomerInfo)
        .catch(error => {
          console.error('RevenueCat Customer Info Error:', error);
          setState(prev => ({ ...prev, loading: false }));
        }),
      Purchases.getOfferings()
        .then(offerings => {
          const offering = offerings.current;
          setState(prev => ({
            ...prev,
            currentOffering: offering?.availablePackages.length ? offering : null,
            offeringLoading: false,
          }));
        })
        .catch(error => {
          console.error('RevenueCat Offerings Error:', error);
          setState(prev => ({ ...prev, currentOffering: null, offeringLoading: false }));
        }),
    ]);
  }, [updateStateFromCustomerInfo]);

  useEffect(() => {
    checkSubscription();

    const customerInfoListener = (info: CustomerInfo) => {
      updateStateFromCustomerInfo(info);
    };
    Purchases.addCustomerInfoUpdateListener(customerInfoListener);

    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        checkSubscription();
      }
    });

    return () => {
      Purchases.removeCustomerInfoUpdateListener(customerInfoListener);
      subscription.remove();
    };
  }, [checkSubscription, updateStateFromCustomerInfo]);

  const purchasePackage = async (packageToBuy: any) => {
    try {
      const { customerInfo } = await Purchases.purchasePackage(packageToBuy);
      updateStateFromCustomerInfo(customerInfo);

      const entitlement = customerInfo.entitlements.active[SubscriptionConfig.premiumEntitlementId];
      return { success: true, isPremium: entitlement !== undefined };
    } catch (e: any) {
      if (e.userCancelled) {
        return { success: false, isPremium: false, error: 'User cancelled' };
      }
      return { success: false, isPremium: false, error: e.message };
    }
  };

  const restorePurchases = async () => {
    try {
      const customerInfo = await Purchases.restorePurchases();
      updateStateFromCustomerInfo(customerInfo);

      const entitlement = customerInfo.entitlements.active[SubscriptionConfig.premiumEntitlementId];
      return { success: true, isPremium: entitlement !== undefined };
    } catch (e: any) {
      return { success: false, isPremium: false, error: e.message };
    }
  };

  const getManageSubscriptionUrl = async () => {
    try {
      const purchasesAny = Purchases as any;
      if (typeof purchasesAny.getManagementURL === 'function') {
        const url = await purchasesAny.getManagementURL();
        if (url) return { success: true, url };
      }

      
      return {
        success: true,
        url: 'https://play.google.com/store/account/subscriptions'
      };
    } catch (e: any) {
      return { success: false, isPremium: false, error: e.message };
    }
  };

  return (
    <SubscriptionContext.Provider
      value={{
        ...state,
        purchasePackage,
        restorePurchases,
        getManageSubscriptionUrl,
        refreshSubscription: checkSubscription,
        updateSubscriptionState: updateStateFromCustomerInfo,
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  const context = useContext(SubscriptionContext);
  if (context === undefined) {
    throw new Error('useSubscription must be used within a SubscriptionProvider');
  }
  return context;
}
