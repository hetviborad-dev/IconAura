import AsyncStorage from '@react-native-async-storage/async-storage';

const WALLPAPER_UNLOCK_PREFIX = 'rewarded-wallpaper:';

export function getWallpaperUnlockKey(themeId: string, wallpaperUrl: string): string {
  return WALLPAPER_UNLOCK_PREFIX + JSON.stringify([themeId, wallpaperUrl]);
}

export async function isWallpaperUnlocked(key: string): Promise<boolean> {
  return (await AsyncStorage.getItem(key)) === '1';
}

export async function saveWallpaperUnlock(key: string): Promise<void> {
  await AsyncStorage.setItem(key, '1');
}

export async function loadWallpaperUnlocks(): Promise<string[]> {
  const keys = await AsyncStorage.getAllKeys();
  return keys.filter(key => key.startsWith(WALLPAPER_UNLOCK_PREFIX));
}
