import { useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '../../components/ui/AppButton';
import { COLORS, FONTS } from '../../constants/theme';
import { LessonSheet } from '../tutoring/LessonSheet';
import { StudentAvatar } from './ProfileCards';
import { defaultAvatars, type DefaultAvatarId } from './defaultAvatars';

export function AvatarPicker({ selected, busy, canSave, message, error, onSelect, onSave, onClose }: {
  selected: DefaultAvatarId; busy: boolean; canSave: boolean; message?: string; error: string;
  onSelect: (id: DefaultAvatarId) => void; onSave: () => void; onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const [focused, setFocused] = useState<DefaultAvatarId>();
  const tileWidth = width >= 620 ? '18%' : width >= 320 ? '30%' : '44%';
  const imageSize = width >= 620 ? 74 : width >= 360 ? 57 : 49;

  return <LessonSheet title="Chọn avatar mặc định" compact onClose={onClose} footer={
    <View style={styles.actions}>
      <AppButton title="Hủy" variant="secondary" disabled={busy} style={styles.action} onPress={onClose} />
      <AppButton title="Lưu avatar" loading={busy} loadingTitle="Đang lưu avatar…" disabled={!canSave} style={styles.action} onPress={onSave} />
    </View>
  }>
    {message ? <Text style={styles.help}>{message}</Text> : null}
    <View style={styles.grid}>
      {defaultAvatars.map(avatar => {
        const active = selected === avatar.id;
        return <Pressable key={avatar.id} accessibilityRole="button" accessibilityLabel={avatar.name}
          accessibilityState={{ selected: active, disabled: busy }} aria-pressed={active} disabled={busy}
          onPress={() => onSelect(avatar.id)} onFocus={() => setFocused(avatar.id)} onBlur={() => setFocused(undefined)}
          style={({ pressed }) => [styles.tile, { flexBasis: tileWidth }, active && styles.selected,
            pressed && styles.pressed, focused === avatar.id && styles.focused]}>
          <StudentAvatar id={avatar.id} size={imageSize} />
          <Text style={styles.label}>{avatar.name}</Text>
          {active && <View pointerEvents="none" style={styles.check}>
            <Ionicons name="checkmark" size={14} color="#FFF" accessible={false} aria-hidden />
          </View>}
        </Pressable>;
      })}
    </View>
    {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
  </LessonSheet>;
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flex: 1, minWidth: 96 },
  help: { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 20, color: COLORS.textSecondary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  tile: { position: 'relative', minHeight: 84, alignItems: 'center', gap: 5, paddingHorizontal: 4,
    paddingVertical: 7, borderWidth: 2, borderColor: 'transparent', borderRadius: 15, backgroundColor: COLORS.background },
  selected: { borderColor: COLORS.primaryDark, backgroundColor: COLORS.primaryLight },
  pressed: { opacity: .78 },
  focused: { outlineColor: COLORS.primaryDark, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 },
  label: { fontFamily: FONTS.bold, textAlign: 'center', fontSize: 12, lineHeight: 16, color: COLORS.textPrimary },
  check: { position: 'absolute', top: 4, right: 4, borderRadius: 10, width: 20, height: 20,
    alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.primaryDark },
  error: { fontFamily: FONTS.semiBold, fontSize: 14, color: COLORS.errorText },
});
