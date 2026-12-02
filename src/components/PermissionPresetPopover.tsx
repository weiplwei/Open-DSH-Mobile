import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppIcon } from './AppIcon';
import {
  classifyPermissionPresetKind,
  permissionPresetLabel,
  type PermissionPresetOption,
} from '@/lib/permission-presets';
import { useTheme } from '@/state/theme';
import { shadow, type ThemePalette } from '@/theme';

/** Shield icon matching the active permission preset: checkmark, workspace edit, or `!` full access. */
export function PermissionShieldIcon({
  presetId,
  size = 19,
  color,
}: {
  presetId?: string;
  size?: number;
  color: string;
}) {
  const kind = classifyPermissionPresetKind(presetId || 'workspace-write');

  if (kind === 'read-only') {
    return <AppIcon name="shield-checkmark-outline" size={size} color={color} />;
  }

  if (kind === 'workspace-write') {
    return (
      <View style={[shieldStyles.wrap, { width: size, height: size }]}>
        <AppIcon name="shield-outline" size={size} color={color} />
        <View style={shieldStyles.badgeCenter} pointerEvents="none">
          <AppIcon name="create-outline" size={Math.max(8, Math.round(size * 0.48))} color={color} />
        </View>
      </View>
    );
  }

  if (kind === 'danger-full-access') {
    return (
      <View style={[shieldStyles.wrap, { width: size, height: size }]}>
        <AppIcon name="shield-outline" size={size} color={color} />
        <View style={shieldStyles.badgeCenter} pointerEvents="none">
          <Text
            style={[
              shieldStyles.exclamation,
              {
                color,
                fontSize: Math.max(9, Math.round(size * 0.54)),
                lineHeight: Math.max(10, Math.round(size * 0.58)),
              },
            ]}
          >
            !
          </Text>
        </View>
      </View>
    );
  }

  return <AppIcon name="shield-outline" size={size} color={color} />;
}

const shieldStyles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exclamation: {
    fontWeight: '800',
    includeFontPadding: false,
    textAlign: 'center',
  },
});

export function PermissionPresetPopover({
  visible,
  options,
  currentPresetId,
  defaultPresetId,
  canEditDefault,
  busy = false,
  defaultBusy = false,
  splitLayout = false,
  bottomOffset = 124,
  onSelectSessionPreset,
  onSelectDefaultPreset,
  onClose,
}: {
  visible: boolean;
  options: PermissionPresetOption[];
  currentPresetId: string;
  defaultPresetId?: string;
  canEditDefault: boolean;
  busy?: boolean;
  defaultBusy?: boolean;
  splitLayout?: boolean;
  bottomOffset?: number;
  onSelectSessionPreset: (presetId: string) => void;
  onSelectDefaultPreset?: (presetId: string) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [defaultExpanded, setDefaultExpanded] = useState(false);

  if (!visible) return null;

  const resolvedDefaultId = defaultPresetId || currentPresetId;
  const defaultLabel = permissionPresetLabel(resolvedDefaultId, options);

  const handleClose = () => {
    setDefaultExpanded(false);
    onClose();
  };

  return (
    <View style={styles.overlay}>
      <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
      <View
        style={[
          styles.card,
          { bottom: bottomOffset },
          splitLayout ? styles.cardSplit : styles.cardPhone,
        ]}
      >
        <View style={styles.section}>
          {options.map((option) => {
            const active = option.id === currentPresetId;
            const rowColor = active ? colors.accentBlue : colors.text;
            return (
              <Pressable
                key={option.id}
                disabled={busy}
                onPress={() => {
                  setDefaultExpanded(false);
                  onSelectSessionPreset(option.id);
                }}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <PermissionShieldIcon presetId={option.id} size={20} color={rowColor} />
                <Text style={[styles.rowLabel, { color: rowColor }, active && styles.rowLabelActive]} numberOfLines={1}>
                  {option.label}
                </Text>
                {busy && active && <ActivityIndicator size="small" color={colors.accentBlue} />}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.divider} />

        <Pressable
          disabled={defaultBusy}
          onPress={() => {
            if (!canEditDefault || !onSelectDefaultPreset) {
              Alert.alert('默认权限预设', '这台宿主当前只读，请在电脑端修改默认权限预设。');
              return;
            }
            setDefaultExpanded((prev) => !prev);
          }}
          style={({ pressed }) => [styles.defaultRow, pressed && styles.rowPressed]}
        >
          <AppIcon name="settings-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.defaultText} numberOfLines={1}>
            默认权限预设 · {defaultLabel}
          </Text>
          {defaultBusy ? (
            <ActivityIndicator size="small" color={colors.accentBlue} />
          ) : (
            <AppIcon
              name={defaultExpanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={colors.muted}
            />
          )}
        </Pressable>

        {defaultExpanded && canEditDefault && onSelectDefaultPreset && (
          <View style={styles.defaultList}>
            {options.map((option) => {
              const isDefault = option.id === resolvedDefaultId;
              return (
                <Pressable
                  key={`default-${option.id}`}
                  disabled={defaultBusy}
                  onPress={() => {
                    setDefaultExpanded(false);
                    onSelectDefaultPreset(option.id);
                  }}
                  style={({ pressed }) => [styles.defaultOptionRow, pressed && styles.rowPressed]}
                >
                  <PermissionShieldIcon
                    presetId={option.id}
                    size={16}
                    color={isDefault ? colors.accentBlue : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.defaultOptionLabel,
                      isDefault && { color: colors.accentBlue, fontWeight: '600' },
                    ]}
                    numberOfLines={1}
                  >
                    {option.label}
                  </Text>
                  {isDefault && <AppIcon name="checkmark" size={16} color={colors.accentBlue} />}
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemePalette) => StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 18,
  },
  card: {
    position: 'absolute',
    width: 248,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    ...shadow,
  },
  cardPhone: {
    left: 44,
  },
  cardSplit: {
    left: 356,
  },
  section: {
    paddingHorizontal: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: 12,
  },
  rowPressed: {
    backgroundColor: colors.cardPressed,
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
  },
  rowLabelActive: {
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: 6,
    marginHorizontal: 14,
  },
  defaultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    minHeight: 40,
  },
  defaultText: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13.5,
    fontWeight: '400',
  },
  defaultList: {
    marginTop: 4,
    marginHorizontal: 10,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  defaultOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    height: 36,
    borderRadius: 10,
  },
  defaultOptionLabel: {
    flex: 1,
    color: colors.textSecondary,
    fontSize: 13.5,
  },
});
