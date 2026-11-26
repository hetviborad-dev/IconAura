import type { AppDefinition } from '../types/data';
import type { InstalledApp } from '../types/native';

export type RequestRow = Pick<InstalledApp, 'packageName' | 'appName'> & { rejectionReason?: string | null };
export type RequestStatus = 'fulfilled' | 'requested' | 'rejected' | 'available';

export function buildIconRequestSections(
  apps: AppDefinition[],
  installedApps: InstalledApp[],
  requested: ReadonlyMap<string, string>,
  search: string,
  rejections: ReadonlyMap<string, string | null> = new Map(),
) {
  const catalog = new Map<string, string>();
  for (const app of apps) {
    for (const pkg of [app.packageName, ...Object.values(app.packageAlternatives ?? {})]) {
      if (!catalog.has(pkg)) catalog.set(pkg, app.name);
    }
  }
  const installed = new Map(installedApps.map(app => [app.packageName, app]));
  const fulfilled: RequestRow[] = [];
  const pending: RequestRow[] = [];
  const rejected: RequestRow[] = [];
  for (const [packageName, savedName] of requested) {
    const appName = installed.get(packageName)?.appName || catalog.get(packageName) || savedName || 'App icon request';
    if (rejections.has(packageName)) {
      rejected.push({ packageName, appName, rejectionReason: rejections.get(packageName) });
    } else {
      (catalog.has(packageName) ? fulfilled : pending).push({ packageName, appName });
    }
  }
  const available = installedApps.filter(app => app.installed && app.launchable &&
    app.packageName !== 'com.hetvi.iconaura' && !catalog.has(app.packageName) && !requested.has(app.packageName));
  const query = search.trim().toLowerCase();
  const sections: { key: RequestStatus; title: string; data: RequestRow[] }[] = [
    { key: 'fulfilled', title: 'Fulfilled', data: fulfilled },
    { key: 'requested', title: 'Requested', data: pending },
    { key: 'rejected', title: 'Rejected', data: rejected },
    { key: 'available', title: 'Available to request', data: available },
  ];
  return sections.map(section => ({
    ...section,
    data: section.data.filter(app => app.appName.toLowerCase().includes(query) ||
      app.packageName.toLowerCase().includes(query)).sort((a, b) => a.appName.localeCompare(b.appName)),
  })).filter(section => section.data.length > 0);
}
