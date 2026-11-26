import type { AppDefinition } from '../types/data';
import { scaleIconMask, type FurCatalogEntry } from './furRenderer';

export type PublishedIcon = FurCatalogEntry & { package_name: string; launch_package_name?: string | null; artwork_scale?: number; hidden?: boolean };

let availableApps: AppDefinition[] | undefined;
let entries = new Map<string, PublishedIcon>();
const listeners = new Set<() => void>();

export function subscribePublishedIcons(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setPublishedIcons(rows: PublishedIcon[], bundled: AppDefinition[]) {
  rows = rows.map(row => ({ ...row, mask: scaleIconMask(row.mask, row.artwork_scale ?? 100) }));
  const byPackage = new Map(rows.map(row => [row.package_name, row]));
  const next = new Map(rows.map(row => [`published:${row.package_name}`, row]));
  const claimed = new Set<string>();
  const apps = bundled.flatMap(app => {
    const packages = [app.packageName, ...Object.values(app.packageAlternatives ?? {})];
    packages.forEach(pkg => claimed.add(pkg));
    const row = packages.map(pkg => byPackage.get(pkg)).find(entry => entry !== undefined);
    if (!row) return [app];
    next.set(app.id, row);
    return row.hidden ? [] : [{
      ...app,
      name: row.name,
      packageName: row.launch_package_name ?? app.packageName,
      packageAlternatives: row.launch_package_name ? undefined : app.packageAlternatives,
      icon: { ...app.icon, fallbackColor: row.background },
    }];
  });
  for (const row of rows) {
    if (row.hidden || claimed.has(row.package_name)) continue;
    apps.push({
      id: `published:${row.package_name}`,
      name: row.name,
      packageName: row.launch_package_name ?? row.package_name,
      description: `${row.name} app`,
      icon: { fallbackColor: row.background },
    });
  }
  if (next.size === entries.size && Array.from(next).every(([id, row]) => {
    const old = entries.get(id);
    return old && old.name === row.name && old.icon === row.icon
      && old.background === row.background && old.mask === row.mask && old.hidden === row.hidden
      && old.launch_package_name === row.launch_package_name;
  })) return;
  entries = next;
  availableApps = apps;
  listeners.forEach(listener => listener());
}

export const getAvailableApps = () => availableApps;
export const getPublishedApps = () => availableApps?.filter(app => app.id.startsWith('published:')) ?? [];
export const getPublishedIcon = (id: string) => entries.get(id);
