import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'rewarded-icon:';

export function getIconUnlockKey(
  themeId: string,
  iconId: string,
  packageName: string,
): string {
  return PREFIX + JSON.stringify([themeId, iconId, packageName]);
}

export async function loadIconUnlocks(): Promise<Set<string>> {
  const keys = await AsyncStorage.getAllKeys();
  return new Set(keys.filter(key => key.startsWith(PREFIX)));
}

export async function isIconUnlocked(key: string): Promise<boolean> {
  return (await AsyncStorage.getItem(key)) === '1';
}

export function saveIconUnlock(key: string): Promise<void> {
  return AsyncStorage.setItem(key, '1');
}
