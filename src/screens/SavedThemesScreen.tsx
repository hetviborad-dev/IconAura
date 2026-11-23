import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useWindowDimensions } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import { ThemeDefinition } from '../types/data';
import { getSavedThemes, unsaveTheme } from '../services/local/themeStorage';
import { Colors, Spacing, Typography, Radius } from '../constants/design';
import Ionicons from 'react-native-vector-icons/Ionicons';
import IconCanvas from '../components/IconCanvas';
import FontText from '../components/FontText';

const HEADER_BUTTON_SIZE = 38;

export default function SavedThemesScreen({ navigation }: { navigation: NativeStackNavigationProp<RootStackParamList> }) {
  const [savedThemes, setSavedThemes] = useState<ThemeDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [isRemoving, setIsRemoving] = useState(false);
  const { width: screenWidth } = useWindowDimensions();

  const themeItemDynamicStyle = (width: number) => ({ width: (width - 48) / 3 });

  const previewDynamicStyle = (item: ThemeDefinition) => ({
    backgroundColor: item.background.type === 'color' ? item.background.value : 'transparent',
  });

  useEffect(() => {
    loadSavedThemes();
  }, []);

  async function loadSavedThemes() {
    setLoading(true);
    try {
      const themes = await getSavedThemes();
      setSavedThemes(themes);
    } catch (error) {
      console.error('Failed to load saved themes:', error);
    } finally {
      setLoading(false);
    }
  }

  const handleUnsave = async (themeId: string) => {
    setIsRemoving(true);
    try {
      const success = await unsaveTheme(themeId);
      if (success) {
        setSavedThemes(prev => prev.filter(t => t.id !== themeId));
      } else {
        Alert.alert('Error', 'Failed to unsave theme');
      }
    } finally {
      setIsRemoving(false);
    }
  };

  const confirmUnsave = (theme: ThemeDefinition) => {
    Alert.alert('Remove saved theme?', `Remove “${theme.name}” from Saved Themes?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => handleUnsave(theme.id) },
    ], { cancelable: true });
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <FontText
          accessibilityRole="header"
          color={Colors.textPrimary}
          size={Typography.sizes.h2}
          name="bold"
          textAlign="center"
          numberOfLines={1}
          style={styles.headerTitle}
        >
          Saved Themes
        </FontText>
        <View style={styles.headerSpacer} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : savedThemes.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="heart-outline" size={64} color="#888" />
          <FontText color={Colors.textSecondary} size={Typography.sizes.body} style={styles.emptyText}>
            No saved themes yet
          </FontText>
        </View>
      ) : (
        <FlatList
          data={savedThemes}
          keyExtractor={(item, index) => `${item.id}-${index}`}
          contentContainerStyle={styles.listContent}
          numColumns={3}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.themeItem, themeItemDynamicStyle(screenWidth)]}
              onPress={() => navigation.navigate('ThemeDetail', { theme: item })}
              activeOpacity={0.85}
            >
              <View
                style={[
                  styles.preview,
                  previewDynamicStyle(item),
                ]}
              >
                {(item.featuredApps || []).slice(0, 4).map((appId, index) => (
                  <View key={`${appId}-${index}`} style={styles.iconTile}>
                    <IconCanvas appId={appId} theme={item} size={55} />
                  </View>
                ))}
              </View>
              <FontText color={Colors.textPrimary} size={Typography.sizes.caption} name="semibold" style={styles.themeName} numberOfLines={1}>
                {item.name}
              </FontText>
              <TouchableOpacity
                onPress={() => confirmUnsave(item)}
                accessibilityRole="button"
                accessibilityLabel={`Remove saved theme ${item.name}`}
                disabled={isRemoving}
                style={styles.unsaveButton}
              >
                <Ionicons name="trash-outline" size={16} color="#FF4B4B" />
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.md,
  },
  headerTitle: { flex: 1 },
  headerSpacer: { width: HEADER_BUTTON_SIZE },
  backButton: {
    width: HEADER_BUTTON_SIZE,
    height: HEADER_BUTTON_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1A1612',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2C2620',
    overflow: 'hidden',
  },
  listContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxl,
  },
  themeItem: {
    margin: 4,
    padding: Spacing.xs,
    borderRadius: Radius.md,
    backgroundColor: Colors.backgroundSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    position: 'relative',
  },
  preview: {
    width: '100%',
    aspectRatio: 1,
    padding: Spacing.xs,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignContent: 'space-between',
    overflow: 'hidden',
  },
  iconTile: {
    width: '48%',
    height: '48%',
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  unsaveButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: 12,
    padding: 4,
    zIndex: 20,
  },
  emptyText: { marginTop: 12 },
  themeName: { marginTop: Spacing.xs, textAlign: 'center' },
});