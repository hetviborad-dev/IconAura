import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, SectionList, Image, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import FontText from '../components/FontText';
import { fonts } from '../assets';
import { Colors, Radius, Spacing, Typography } from '../constants/design';
import { useAppDetection } from '../context/AppDetectionContext';
import { useSubscription } from '../context/SubscriptionContext';
import { fetchAllInstalledApps, fetchInstalledAppIcon } from '../services/appDetection';
import { loadRequestedPackages, loadRequestRejections, requestAppIcon } from '../services/iconRequests';
import { buildIconRequestSections, type RequestRow } from '../data/iconRequestSections';
import type { InstalledApp } from '../types/native';
import type { RootStackParamList } from '../types/navigation';

const PENDING_REQUEST_LIMIT = 3;
const requestLimitMessage = 'You can have up to 3 pending icon requests.';
const requestWaitMessage = 'Wait for the current request to finish.';

function RequestAppIcon({ app }: { app: RequestRow }) {
  const [icon, setIcon] = useState<{ packageName: string; uri: string }>();
  const { packageName } = app;

  useEffect(() => {
    let active = true;
    fetchInstalledAppIcon(packageName).then(uri => {
      if (active && uri) setIcon({ packageName, uri });
    }).catch(() => {});
    return () => { active = false; };
  }, [packageName]);

  return (
    <View style={styles.appIcon} importantForAccessibility="no-hide-descendants">
      {icon?.packageName === packageName
        ? <Image source={{ uri: icon.uri }} style={styles.appIconImage} resizeMode="contain" />
        : <FontText name="semibold" size={16} pureColor={Colors.textSecondary}>
            {Array.from(app.appName.trim())[0]?.toUpperCase() ?? '?'}
          </FontText>}
    </View>
  );
}

export default function IconRequestsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { isPremium, loading: subscriptionLoading } = useSubscription();
  const { apps, refresh: refreshCatalog } = useAppDetection();
  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [requested, setRequested] = useState(new Map<string, string>());
  const [rejections, setRejections] = useState(new Map<string, string | null>());
  const pending = useRef(new Set<string>());
  const [sending, setSending] = useState(new Set<string>());
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const scan = useRef(0);
  const rejectionRevision = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++scan.current;
    const revision = rejectionRevision.current;
    setLoading(true);
    setError('');
    setSubmitError('');
    try {
      const [installed, sent, rejected] = await Promise.all([
        fetchAllInstalledApps({ throwOnError: true }), loadRequestedPackages().catch(() => new Map<string, string>()),
        loadRequestRejections().catch(() => undefined), refreshCatalog(),
      ]);
      if (request !== scan.current) return;
      setInstalledApps(installed);
      setRequested(previous => new Map([...sent, ...previous]));
      if (rejected && revision === rejectionRevision.current) setRejections(rejected);
    } catch {
      if (request === scan.current) setError('Could not load installed apps. Pull down to retry.');
    } finally {
      if (request === scan.current) setLoading(false);
    }
  }, [refreshCatalog]);

  useFocusEffect(useCallback(() => {
    void refresh();
    return () => { scan.current++; };
  }, [refresh]));

  const sections = useMemo(() => buildIconRequestSections(apps, installedApps, requested, search, rejections),
    [apps, installedApps, requested, search, rejections]);
  const pendingCount = useMemo(() => {
    const all = search.trim() ? buildIconRequestSections(apps, installedApps, requested, '', rejections) : sections;
    return all.find(section => section.key === 'requested')?.data.length ?? 0;
  }, [apps, installedApps, requested, search, rejections, sections]);
  const atLimit = pendingCount >= PENDING_REQUEST_LIMIT;

  async function sendRequest(app: RequestRow, retry: boolean) {
    if (subscriptionLoading) return;
    if (!isPremium) {
      navigation.navigate('Premium');
      return;
    }
    const pkg = app.packageName;
    if (pending.current.has(pkg) || (requested.has(pkg) && !retry) || atLimit) return;
    if (pendingCount + pending.current.size >= PENDING_REQUEST_LIMIT) {
      setSubmitError(requestWaitMessage);
      return;
    }
    pending.current.add(pkg);
    setSending(new Set(pending.current));
    setSubmitError('');
    try {
      await requestAppIcon(app, retry);
      if (retry) {
        rejectionRevision.current++;
        setRejections(previous => {
          const updated = new Map(previous);
          updated.delete(pkg);
          return updated;
        });
      }
      setRequested(previous => new Map(previous).set(pkg, app.appName));
    } catch (err) {
      setSubmitError(err instanceof Error && [requestLimitMessage, 'Daily icon request limit reached.'].includes(err.message)
        ? err.message : `Could not request ${app.appName}. Try again.`);
    } finally {
      pending.current.delete(pkg);
      setSending(new Set(pending.current));
      setSubmitError(message => message === requestWaitMessage ? '' : message);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <FontText accessibilityRole="header" name="bold" size={26} pureColor={Colors.textPrimary}>Icon Requests</FontText>
        <View style={styles.searchField}>
          <Icon name="search" size={20} color="#B9B0C9" style={styles.searchIcon} />
          <TextInput
            accessibilityLabel="Search apps"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Search apps"
            placeholderTextColor="#B9B0C9"
            returnKeyType="search"
            value={search}
            onChangeText={setSearch}
            style={styles.searchInput}
          />
          {search.length > 0 && (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setSearch('')} style={styles.clearSearch}>
              <Icon name="close-circle" size={19} color="#B9B0C9" />
            </Pressable>
          )}
        </View>
        {isPremium && atLimit && submitError !== requestLimitMessage ? (
          <FontText accessibilityLiveRegion="polite" size={14} pureColor={Colors.textSecondary}>
            {requestLimitMessage}
          </FontText>
        ) : null}
        {(submitError || (installedApps.length > 0 && error)) ? (
          <FontText accessibilityLiveRegion="polite" size={14} pureColor={Colors.error}>{submitError || error}</FontText>
        ) : null}
      </View>
      <SectionList
        sections={sections}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <FontText accessibilityRole="header" name="semibold" size={18} pureColor={Colors.textPrimary}>{section.title}</FontText>
            {section.key === 'requested' && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Request response time"
                onPress={() => Alert.alert('Request response time', 'You can expect a response to your icon request within 72 hours.')}
                style={styles.requestInfo}
              >
                <Icon name="information-circle-outline" size={20} color={Colors.textSecondary} />
              </Pressable>
            )}
          </View>
        )}
        ItemSeparatorComponent={() => <View style={styles.rowGap} />}
        keyExtractor={app => app.packageName}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshing={loading && installedApps.length > 0}
        onRefresh={refresh}
        ListEmptyComponent={loading ? <ActivityIndicator color={Colors.primary} /> : (
          <FontText size={14} pureColor={Colors.textSecondary}>
            {error || (search.trim() ? 'No matching apps.' : 'Your installed apps already have icons.')}
          </FontText>
        )}
        renderItem={({ item, section }) => {
          const busy = sending.has(item.packageName);
          const fulfilled = section.key === 'fulfilled';
          const rejected = section.key === 'rejected';
          const locked = !subscriptionLoading && !isPremium;
          const disabled = subscriptionLoading || busy || (isPremium && atLimit);
          const actionLabel = rejected ? 'Request again' : 'Request';
          return (
            <View style={styles.row}>
              <RequestAppIcon app={item} />
              <View style={styles.app}>
                <FontText name="semibold" size={16} pureColor={Colors.textPrimary} numberOfLines={1}>{item.appName}</FontText>
                {rejected && item.rejectionReason ? (
                  <FontText size={13} pureColor={Colors.textSecondary}>{item.rejectionReason}</FontText>
                ) : null}
              </View>
              {section.key === 'available' || rejected ? (
                <Pressable accessibilityRole="button"
                  accessibilityLabel={locked ? `View Pro to request the ${item.appName} icon` : `${actionLabel}: ${item.appName}`}
                  accessibilityState={{ disabled, busy }} disabled={disabled}
                  onPress={() => void sendRequest(item, rejected)}
                  style={[styles.button, disabled && styles.inactive, busy && styles.sendingButton]}>
                  {locked && <Icon name="lock-closed-outline" size={14} color={Colors.textPrimary} />}
                  <FontText name="semibold" size={13} pureColor={Colors.textPrimary}>
                    {busy ? 'Sending…' : locked ? 'Req With Pro' : actionLabel}
                  </FontText>
                </Pressable>
              ) : (
                <View style={[styles.status, fulfilled && styles.ready]}>
                  <FontText name="semibold" size={12} pureColor={fulfilled ? Colors.success : Colors.textSecondary}>
                    {fulfilled ? 'Ready to use' : 'Requested'}
                  </FontText>
                </View>
              )}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  header: { paddingTop: Spacing.lg, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xs, gap: Spacing.md },
  searchField: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1A1522',
    borderColor: '#2C2438',
    borderWidth: 1,
    borderRadius: Radius.lg,
    marginBottom: Spacing.sm,
  },
  searchIcon: { marginLeft: Spacing.md },
  searchInput: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    fontFamily: fonts.regular,
    fontSize: Typography.sizes.bodySmall,
    color: Colors.textPrimary,
  },
  clearSearch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: Spacing.lg, paddingBottom: 120 + Spacing.xl },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', paddingTop: Spacing.lg, paddingBottom: Spacing.md },
  requestInfo: { marginLeft: Spacing.xs, padding: Spacing.sm, marginVertical: -Spacing.sm },
  rowGap: { height: Spacing.sm },
  status: { backgroundColor: Colors.surface, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: 999 },
  ready: { backgroundColor: '#102820' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, padding: Spacing.md, backgroundColor: Colors.backgroundSecondary, borderRadius: 12 },
  appIcon: { width: 40, height: 40, borderRadius: 10, overflow: 'hidden', backgroundColor: Colors.surface, alignItems: 'center', justifyContent: 'center' },
  appIconImage: { width: 40, height: 40 },
  app: { flex: 1, gap: Spacing.xs },
  button: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, backgroundColor: Colors.primary, borderRadius: 12, minHeight: 44, paddingHorizontal: Spacing.md, justifyContent: 'center' },
  inactive: { backgroundColor: Colors.surface },
  sendingButton: { backgroundColor: Colors.primary, opacity: 0.65 },
});
