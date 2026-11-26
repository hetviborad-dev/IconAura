import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { AppId } from '../types/data';
import type { InstalledApp, AppToCheck } from '../types/native';
import { checkInstalledApps } from '../services/appDetection';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAvailableApps } from '../data/publishedIcons';
import { getAllApps } from '../data/apps';

import { AppState } from 'react-native';
import { refreshPublishedIcons, restorePublishedIcons } from '../services/publishedIconService';

let catalogRefresh: Promise<void> | undefined;
function syncCatalog() {
  if (!catalogRefresh) {
    catalogRefresh = restorePublishedIcons().catch(() => {}).then(refreshPublishedIcons)
      .catch(() => {}).finally(() => { catalogRefresh = undefined; });
  }
  return catalogRefresh;
}

export interface AppInstallationStatus {
  appId: AppId;
  packageName: string;
  appName: string;
  installed: boolean;
  loading: boolean;
  error: string | null;
}

interface AppDetectionContextType {
  appStatus: Record<AppId, AppInstallationStatus>;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  apps: ReturnType<typeof getAllApps>;
}

const AppDetectionContext = createContext<AppDetectionContextType | undefined>(undefined);

function createStatus(installedApps: InstalledApp[], error: string | null = null) {
  const statusMap: Record<AppId, AppInstallationStatus> = {} as Record<AppId, AppInstallationStatus>;

  getAllApps().forEach((app) => {
    
    const found = installedApps.find(
      (item) => item.id === app.id && item.installed === true && item.launchable !== false
    );

    statusMap[app.id] = {
      appId: app.id,
      packageName: found ? found.packageName : app.packageName,
      appName: app.name,
      installed: !!found,
      loading: false,
      error,
    };
  });

  return statusMap;
}

export const AppDetectionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appStatus, setAppStatus] = useState<Record<AppId, AppInstallationStatus>>({} as Record<AppId, AppInstallationStatus>);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [publishedApps, setPublishedApps] = useState(getAvailableApps);
  const apps = React.useMemo(getAllApps, [publishedApps]);

  const detect = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      setPublishedApps(getAvailableApps());
      const appsToCheck: AppToCheck[] = [];

      getAllApps().forEach((app) => {
        
        appsToCheck.push({
          id: app.id,
          packageName: app.packageName,
          appName: app.name,
        });

        
        if (app.packageAlternatives) {
          Object.values(app.packageAlternatives).forEach((pkg) => {
            appsToCheck.push({
              id: app.id,
              packageName: pkg,
              appName: app.name,
            });
          });
        }
      });

      const detectedApps = await checkInstalledApps(appsToCheck);
      const status = createStatus(detectedApps);
      setAppStatus(status);
      try {
        await AsyncStorage.setItem('appDetectionCache', JSON.stringify(status));
      } catch {}
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      setError(errorMessage);
      console.error('App detection failed:', err);
      setAppStatus(createStatus([], errorMessage));
    } finally {
      setLoading(false);
    }
  }, []);

  const refresh = useCallback(async () => {
    await syncCatalog();
    await detect();
  }, [detect]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    (async () => {
      try {
        const cached = await AsyncStorage.getItem('appDetectionCache');
        if (cached) {
          setAppStatus(JSON.parse(cached));
          setLoading(false);
        }
      } catch {}
      await restorePublishedIcons().catch(() => {});
      await detect();
      await refresh();
    })();
  }, [detect, refresh]);

  return (
    <AppDetectionContext.Provider value={{ apps, appStatus, loading, error, refresh }}>
      {children}
    </AppDetectionContext.Provider>
  );
};

export function useAppDetection() {
  const context = useContext(AppDetectionContext);
  if (context === undefined) {
    throw new Error('useAppDetection must be used within an AppDetectionProvider');
  }
  return context;
}
