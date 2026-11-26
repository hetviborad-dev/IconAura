import AsyncStorage from '@react-native-async-storage/async-storage';
import { APPS } from '../data/apps';
import { setPublishedIcons, type PublishedIcon } from '../data/publishedIcons';
import { supabase } from '../lib/supabase';

const cacheKey = 'publishedIcons.v1';
const pageSize = 100;
const bundledApps = Object.values(APPS);
let restored = false;

export async function restorePublishedIcons() {
  if (restored) return;
  const cache = await AsyncStorage.getItem(cacheKey);
  if (cache) setPublishedIcons(JSON.parse(cache), bundledApps);
  restored = true;
}

export async function refreshPublishedIcons() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const rows: PublishedIcon[] = [];
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from('published_icons')
        .select('package_name,name,icon,background,mask,hidden,launch_package_name,artwork_scale')
        .order('package_name')
        .range(offset, offset + pageSize - 1)
        .abortSignal(controller.signal);
      if (error) throw error;
      rows.push(...data);
      if (data.length < pageSize) break;
    }
    setPublishedIcons(rows, bundledApps);
    await AsyncStorage.setItem(cacheKey, JSON.stringify(rows));
  } finally {
    clearTimeout(timer);
  }
}
