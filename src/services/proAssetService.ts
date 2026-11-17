import { NativeModules, Platform } from 'react-native';

const { HomeShortcut, WallpaperModule } = NativeModules;

export interface ProAssetSyncResult {
  manualRemovalLabels: string[];
  shortcutsDisabled: boolean;
}

export async function syncProAssets(isPremium: boolean): Promise<ProAssetSyncResult> {
  if (Platform.OS !== 'android') {
    return { manualRemovalLabels: [], shortcutsDisabled: true };
  }
  if (!HomeShortcut?.setProAccess) {
    throw new Error('Pro shortcut cleanup is not available');
  }

  const result = await HomeShortcut.setProAccess(isPremium);
  if (!isPremium) {
    if (!WallpaperModule?.cleanupExpiredProWallpaper) {
      throw new Error('Pro wallpaper cleanup is not available');
    }
    try {
      await WallpaperModule.cleanupExpiredProWallpaper();
    } catch (error) {
      console.error('Failed to clean up the Pro wallpaper:', error);
    }
  }

  return {
    manualRemovalLabels: result?.manualRemovalLabels ?? [],
    shortcutsDisabled: result?.shortcutsDisabled ?? false,
  };
}
