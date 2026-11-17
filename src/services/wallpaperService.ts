import { NativeModules } from 'react-native';

const { WallpaperModule } = NativeModules;

export type WallpaperTarget = 'home' | 'lock' | 'both';

export async function setWallpaper(
  url: string,
  target: WallpaperTarget,
  isPro = false,
): Promise<{ success: boolean; error?: string }> {
  try {
    if (!WallpaperModule) {
      throw new Error('WallpaperModule is not available');
    }

    if (target === 'both') {
      await WallpaperModule.setWallpaper(url, 'home', isPro);
      await WallpaperModule.setWallpaper(url, 'lock', isPro);
    } else {
      await WallpaperModule.setWallpaper(url, target, isPro);
    }

    return { success: true };
  } catch (e: any) {
    console.error('[WallpaperService] Error setting wallpaper:', e);
    return { success: false, error: e.message };
  }
}
