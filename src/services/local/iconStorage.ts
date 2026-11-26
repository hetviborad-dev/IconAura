import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AppId } from '../../types/data';
import { getPublishedApps } from '../../data/publishedIcons';
import { getAllApps } from '../../data/apps';

const STORAGE_KEY = '@icon_aura_enabled_icons';

const defaultIcons = ['camera', 'settings', 'instagram', 'whatsapp', 'facebook',
  'gallery', 'phone', 'youtube', 'spotify', 'messages'];
const disabledKey = '@icon_aura_disabled_published_icons';

export async function getEnabledIcons(): Promise<Set<AppId>> {
  const icons = new Set(defaultIcons);
  try {
    const [stored, disabledStored] = await Promise.all([
      AsyncStorage.getItem(STORAGE_KEY), AsyncStorage.getItem(disabledKey),
    ]);
    const enabled = new Set<AppId>(stored ? JSON.parse(stored) : icons);
    const disabled = new Set<AppId>(disabledStored ? JSON.parse(disabledStored) : []);
    for (const app of getPublishedApps()) {
      if (!disabled.has(app.id)) enabled.add(app.id);
    }
    return enabled;
  } catch (error) {
    console.error('Failed to fetch enabled icons', error);
    return icons;
  }
}

export async function toggleIconEnabled(appId: AppId, enabled: boolean): Promise<void> {
  try {
    if (getPublishedApps().some(app => app.id === appId)) {
      const stored = await AsyncStorage.getItem(disabledKey);
      const disabled = new Set<AppId>(stored ? JSON.parse(stored) : []);
      if (enabled) disabled.delete(appId);
      else disabled.add(appId);
      await AsyncStorage.setItem(disabledKey, JSON.stringify([...disabled]));
      return;
    }
    const current = await getEnabledIcons();
    if (enabled) {
      current.add(appId);
    } else {
      current.delete(appId);
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify([...current].filter(id => !id.startsWith('published:'))));
  } catch (e) {
    console.error('Failed to toggle icon status', e);
  }
}

export async function setAllIconsEnabled(enabled: boolean): Promise<void> {
  try {
    const apps = getAllApps().map(app => app.id);
    await Promise.all([
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(enabled ? apps.filter(id => !id.startsWith('published:')) : [])),
      AsyncStorage.setItem(disabledKey, JSON.stringify(enabled ? [] : getPublishedApps().map(app => app.id))),
    ]);
  } catch (e) {
    console.error('Failed to set all icons status', e);
  }
}
