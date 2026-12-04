import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, type AccessibilityState } from 'react-native';
import { FONTS, COLORS, SIZES, IS_STUDENT_WEB } from '../../constants/theme';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';

interface AppHeaderProps {
  title: string;
  showBack?: boolean;
  inWebWorkspace?: boolean;
  backFallback?: Href;
  backAction?: { onPress: () => void; accessibilityLabel: string };
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightPress?: () => void;
  rightAccessibilityLabel?: string;
  rightAccessibilityState?: AccessibilityState;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  title,
  showBack = false,
  inWebWorkspace = false,
  backFallback = '/',
  backAction,
  rightIcon,
  onRightPress,
  rightAccessibilityLabel,
  rightAccessibilityState,
}) => {
  const router = useRouter();

  return (
    <View style={[styles.container, IS_STUDENT_WEB && styles.webHeader, IS_STUDENT_WEB && inWebWorkspace && styles.workspaceHeader]}>
      {showBack ? (
        <TouchableOpacity
          style={styles.iconButton}
          onPress={backAction?.onPress ?? (() => router.canGoBack() ? router.back() : router.replace(backFallback))}
          accessibilityRole="button"
          accessibilityLabel={backAction?.accessibilityLabel ?? 'Quay lại'}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
      ) : (
        <View style={styles.placeholder} />
      )}

      <Text
        style={styles.title}
        numberOfLines={IS_STUDENT_WEB ? undefined : 1}
        accessibilityRole="header"
      >
        {title}
      </Text>

      {rightIcon ? (
        <TouchableOpacity
          style={styles.iconButton}
          onPress={onRightPress}
          accessibilityRole="button"
          accessibilityLabel={rightAccessibilityLabel || 'Tùy chọn'}
          accessibilityState={rightAccessibilityState}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name={rightIcon} size={24} color={COLORS.textPrimary} />
        </TouchableOpacity>
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  webHeader: { width: '100%', maxWidth: 1140, alignSelf: 'center', paddingVertical: 8 },
  workspaceHeader: { maxWidth: '100%', paddingHorizontal: 0 },
  container: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SIZES.medium,
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 20,
    fontFamily: FONTS.extraBold,
    color: COLORS.textPrimary,
    flex: 1,
    textAlign: 'center',
    paddingHorizontal: SIZES.small,
  },
  iconButton: {
    width: SIZES.minTouchTarget,
    height: SIZES.minTouchTarget,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: SIZES.minTouchTarget / 2,
    backgroundColor: COLORS.primaryLight,
  },
  placeholder: {
    width: SIZES.minTouchTarget,
  },
});
