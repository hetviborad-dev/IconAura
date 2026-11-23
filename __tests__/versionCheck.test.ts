import { Linking, NativeModules } from 'react-native';
import { supabase } from '../src/lib/supabase';
import { checkForAppUpdate, openAppUpdate } from '../src/services/versionCheck';

jest.mock('react-native', () => ({
  Linking: { openURL: jest.fn() },
  NativeModules: { InstalledApps: { appVersion: '1.0.5' } },
  Platform: { OS: 'android' },
}));

jest.mock('../src/lib/supabase', () => ({
  supabase: { from: jest.fn() },
}));

const storeFallback = 'https://play.google.com/store/apps/details?id=com.hetvi.iconaura';
const configuredUrl = 'https://example.com/iconaura';
const openURL = jest.mocked(Linking.openURL);
const from = jest.mocked(supabase.from);

const versionData = { min_version: '1.0.5', latest_version: '1.0.5', force_update: true };

beforeEach(() => {
  jest.resetAllMocks();
  NativeModules.InstalledApps.appVersion = '1.0.5';
  Object.assign(versionData, { min_version: '1.0.5', latest_version: '1.0.5', force_update: true });
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({
      data: versionData,
      error: null,
    }),
  };
  from.mockReturnValue(query as unknown as ReturnType<typeof supabase.from>);
});

test.each([
  ['1.0.3', true],
  ['1.0.5', false],
  ['1.0.6', false],
])('checks installed version %s against the rollout rule', async (version, required) => {
  NativeModules.InstalledApps.appVersion = version;

  await expect(checkForAppUpdate()).resolves.toMatchObject({ currentVersion: version, required });
});

test.each([
  ['1.0.4', true, true],
  ['1.0.5', true, false],
  ['1.0.6', false, false],
])('checks optional update availability for installed version %s', async (version, available, required) => {
  NativeModules.InstalledApps.appVersion = version;
  versionData.latest_version = '1.0.6';
  versionData.force_update = false;

  await expect(checkForAppUpdate()).resolves.toMatchObject({ available, required });
});

test('keeps the app usable if the installed version is unavailable', async () => {
  NativeModules.InstalledApps.appVersion = undefined;
  await expect(checkForAppUpdate()).resolves.toMatchObject({ required: false });
  expect(from).not.toHaveBeenCalled();
});

test('opens the configured store URL first', async () => {
  await expect(openAppUpdate(configuredUrl)).resolves.toBe(true);
  expect(openURL.mock.calls).toEqual([[configuredUrl]]);
});

test('opens the Play Store listing when the configured URL is missing', async () => {
  await expect(openAppUpdate(null)).resolves.toBe(true);
  expect(openURL).toHaveBeenCalledWith(storeFallback);
});

test('tries the Play Store after the configured URL fails', async () => {
  openURL.mockRejectedValueOnce(new Error('Could not open URL'));
  await expect(openAppUpdate(configuredUrl)).resolves.toBe(true);
  expect(openURL.mock.calls).toEqual([[configuredUrl], [storeFallback]]);
});

test('reports failure when no store link can be opened', async () => {
  openURL.mockRejectedValue(new Error('Could not open URL'));
  await expect(openAppUpdate(configuredUrl)).resolves.toBe(false);
});
