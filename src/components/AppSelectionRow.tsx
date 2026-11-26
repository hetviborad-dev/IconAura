import React from 'react';
import { ActivityIndicator, View, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Colors, Radius, Spacing, TouchTarget, Typography } from '../constants/design';
import IconCanvas from './IconCanvas';
import FontText from './FontText';
import { getAllApps } from '../data/apps';
import Ionicons from 'react-native-vector-icons/Ionicons';

interface AppSelectionRowProps {
  appId: string;
  theme: any;
  isSelected: boolean;
  onToggle: () => void;
  currentIconBase64?: string;
  onPlusPress?: () => void;
  disabled?: boolean;
  isDarkMode: boolean;
  showSelection?: boolean;
  individualAction?: {
    label: 'Choose app' | 'Unlock' | 'Apply' | 'Get PRO';
    onPress: () => void;
    disabled: boolean;
    loading: boolean;
  };
}

export function SelectionCheckbox({ checked, disabled, isDarkMode }: {
  checked: boolean | 'mixed';
  disabled: boolean;
  isDarkMode: boolean;
}) {
  const borderColor = isDarkMode ? Colors.dark.border : Colors.border;
  return (
    <View style={[styles.checkboxOuter, {
      borderColor: checked ? Colors.primary : disabled ? borderColor : '#B9B0C9',
      backgroundColor: checked ? Colors.primary : 'transparent',
    }]}>
      {checked && (
        <Ionicons name={checked === 'mixed' ? 'remove' : 'checkmark'} size={16} color={Colors.textPrimary} />
      )}
    </View>
  );
}

export default function AppSelectionRow({
  appId,
  theme,
  isSelected,
  onToggle,
  currentIconBase64,
  onPlusPress,
  disabled = false,
  isDarkMode,
  showSelection = true,
  individualAction,
}: AppSelectionRowProps) {
  const borderColor = isDarkMode ? Colors.dark.border : Colors.border;
  const plusDynamic = { borderColor };
  const showPlayIcon = individualAction?.label === 'Unlock';
  const app = getAllApps().find((a: any) => a.id === appId);

  return (
    <View style={[styles.container, disabled && styles.disabledContainer]}>
      {showSelection && (
        <TouchableOpacity
          onPress={onToggle}
          style={[
            styles.checkbox,
            disabled && !isSelected && styles.disabledCheckbox
          ]}
        >
          <SelectionCheckbox checked={isSelected} disabled={disabled} isDarkMode={isDarkMode} />
        </TouchableOpacity>
      )}

      <View style={[styles.themeIconContainer, individualAction && styles.individualIconColumn]}>
        <IconCanvas appId={appId} theme={theme} size={48} />
        <FontText color={isDarkMode ? Colors.dark.textPrimary : Colors.textPrimary} size={10} name="medium" style={styles.appNameText}>
          {app?.name || appId}
        </FontText>
      </View>

      {individualAction ? (
        <View style={styles.actionColumn}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${individualAction.label} for ${app?.name || appId}`}
            accessibilityHint={showPlayIcon ? 'Watch an ad to unlock this icon' : undefined}
            accessibilityState={{
              busy: individualAction.loading,
              disabled: individualAction.disabled,
            }}
            disabled={individualAction.disabled}
            onPress={individualAction.onPress}
            style={[styles.individualAction, individualAction.disabled && styles.disabledCheckbox]}
          >
            {individualAction.loading ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <>
                {showPlayIcon && (
                  <View style={styles.playCircle}>
                    <Ionicons name="play" size={12} color={Colors.textPrimary} style={styles.playIcon} />
                  </View>
                )}
                {individualAction.label === 'Get PRO' && (
                  <Ionicons name="lock-closed" size={14} color={Colors.textPrimary} />
                )}
                <FontText color={Colors.textPrimary} size={Typography.sizes.caption} name="semibold">
                  {individualAction.label}
                </FontText>
              </>
            )}
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.line} />
      )}

      <TouchableOpacity
        accessibilityRole={onPlusPress ? 'button' : undefined}
        accessibilityLabel={onPlusPress ? `Choose target app for ${app?.name || appId}` : undefined}
        disabled={!onPlusPress}
        onPress={onPlusPress}
        style={[styles.currentIconContainer, individualAction && styles.individualIconColumn]}
      >
        {currentIconBase64 ? (
          <Image
            source={{ uri: `data:image/png;base64,${currentIconBase64}` }}
            style={styles.currentIcon}
          />
        ) : (
          <View style={[styles.plusContainer, plusDynamic]}>
            <Ionicons name="add" size={20} color={isDarkMode ? Colors.dark.textPrimary : Colors.textPrimary} />
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(150, 150, 150, 0.1)',
  },
  disabledContainer: {
    opacity: 0.6,
  },
  checkbox: {
    marginRight: Spacing.md,
  },
  disabledCheckbox: {
    opacity: 0.5,
  },
  checkboxOuter: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeIconContainer: {
    marginRight: Spacing.lg,
    alignItems: 'center',
  },
  appNameText: {
    marginTop: 4,
    textAlign: 'center',
  },
  line: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(150, 150, 150, 0.3)',
    marginHorizontal: Spacing.md,
  },
  currentIconContainer: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  individualIconColumn: {
    width: 64,
    marginRight: 0,
  },
  actionColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  individualAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    minWidth: 98,
    minHeight: TouchTarget.min,
    borderWidth: 1,
    borderColor: Colors.primary,
    borderRadius: Radius.full,
  },
  playCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIcon: {
    marginLeft: 1,
  },
  currentIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
  },
  plusContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderStyle: 'dashed',
  },
});
