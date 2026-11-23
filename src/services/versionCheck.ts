import { Linking, NativeModules, Platform } from 'react-native';
import { supabase } from '../lib/supabase';

const ANDROID_STORE_URL = 'https://play.google.com/store/apps/details?id=com.hetvi.iconaura';

export interface VersionCheckResult {
  currentVersion: string;
  latestVersion: string;
  minVersion: string;
  available: boolean;
  required: boolean;
  storeUrl: string | null;
  message: string | null;
  error: string | null;
}

function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n.replace(/\D/g, ''), 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n.replace(/\D/g, ''), 10) || 0);
  const length = Math.max(pa.length, pb.length);
  for (let i = 0; i < length; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

export async function checkForAppUpdate(): Promise<VersionCheckResult> {
  const currentVersion: string = NativeModules.InstalledApps?.appVersion?.trim() ?? '';
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';

  try {
    if (!currentVersion) {
      throw new Error('Installed app version is unavailable');
    }

    const { data, error } = await supabase
      .from('app_versions')
      .select('min_version, latest_version, force_update, store_url, message')
      .eq('platform', platform)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return {
        currentVersion,
        latestVersion: currentVersion,
        minVersion: currentVersion,
        available: false,
        required: false,
        storeUrl: null,
        message: null,
        error: null,
      };
    }

    const minVersion = data.min_version ?? currentVersion;
    const latestVersion = data.latest_version ?? minVersion;
    const belowMin = compareVersions(currentVersion, minVersion) < 0;
    const belowLatest = compareVersions(currentVersion, latestVersion) < 0;
    const forceUpdate = Boolean(data.force_update);

    const required = belowMin || (belowLatest && forceUpdate);

    return {
      currentVersion,
      latestVersion,
      minVersion,
      available: belowLatest || required,
      required,
      storeUrl: data.store_url ?? null,
      message: data.message ?? null,
      error: null,
    };
  } catch (err) {
    return {
      currentVersion,
      latestVersion: currentVersion,
      minVersion: currentVersion,
      available: false,
      required: false,
      storeUrl: null,
      message: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function openAppUpdate(storeUrl: string | null): Promise<boolean> {
  const urls = new Set([
    storeUrl?.trim(),
    Platform.OS === 'android' ? ANDROID_STORE_URL : undefined,
  ]);

  for (const url of urls) {
    if (!url) continue;
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // Try the next store URL if this one could not be opened.
    }
  }

  return false;
}
