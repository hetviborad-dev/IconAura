import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import type { RequestRow } from '../data/iconRequestSections';

const installKey = '@icon_aura_request_install';
const sentPrefix = '@icon_aura_requested:';
let installId: Promise<string> | undefined;

function getInstallId() {
  installId ??= (async () => {
    const stored = await AsyncStorage.getItem(installKey);
    if (stored) return stored;
    const token = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, char => {
      const number = Math.floor(Math.random() * 16);
      return (char === 'x' ? number : (number & 3) | 8).toString(16);
    });
    await AsyncStorage.setItem(installKey, token);
    return token;
  })().catch(error => {
    installId = undefined;
    throw error;
  });
  return installId;
}

export async function loadRequestedPackages() {
  const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(sentPrefix));
  const history = await Promise.all(keys.map(async key => {
    const value = await AsyncStorage.getItem(key);
    return [key.slice(sentPrefix.length), value === '1' ? '' : value ?? ''] as const;
  }));
  return new Map(history);
}

export async function loadRequestRejections() {
  const id = await AsyncStorage.getItem(installKey);
  if (!id) return new Map<string, string | null>();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  const { data, error } = await Promise.resolve(supabase.rpc('get_icon_request_rejections', { p_install_id: id })
    .abortSignal(controller.signal))
    .finally(() => clearTimeout(timeout));
  if (error) throw new Error(error.message);
  return new Map<string, string | null>(data.map((row: { package_name: string; rejection_reason: string | null }) =>
    [row.package_name, row.rejection_reason]));
}

export async function requestAppIcon(app: RequestRow, retry = false) {
  const { error } = await supabase.rpc(retry ? 'retry_app_icon_request' : 'request_app_icon', {
    p_package_name: app.packageName,
    p_app_name: Array.from(app.appName.trim() || app.packageName).slice(0, 100).join(''),
    p_install_id: await getInstallId(),
  });
  if (error) throw new Error(error.message);
  await AsyncStorage.setItem(sentPrefix + app.packageName, app.appName).catch(() => {});
}
