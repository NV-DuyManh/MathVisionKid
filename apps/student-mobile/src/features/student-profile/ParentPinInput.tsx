import React, { useId, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS, FONTS } from '../../constants/theme';
import { STUDENT_WEB } from '../../constants/studentWebDesign';

const PIN_LENGTH = 6;

export function ParentPinInput({ label, inputRef, value, disabled, error, autoFocus, onChange, onSubmit }: {
  label: string;
  inputRef: React.Ref<React.ComponentRef<typeof TextInput>>;
  value: string;
  disabled?: boolean;
  error?: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onSubmit?: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const errorId = useId();
  return <View style={styles.field}>
    <Text style={styles.fieldLabel}>{label}</Text>
    <View testID="pin-cells" style={styles.pinCells}>
      {Array.from({ length: PIN_LENGTH }, (_, index) => <View key={index} testID="pin-cell" style={[
        styles.pinCell,
        focused && index === Math.min(value.length, PIN_LENGTH - 1) && styles.pinCellActive,
        !!error && styles.pinCellError,
      ]}>
        <Text style={styles.pinCellText}>{value[index] ? '•' : ''}</Text>
      </View>)}
      <TextInput ref={inputRef} testID={`pin-input-${label}`} accessibilityLabel={label}
        accessibilityHint="Nhập đủ 6 chữ số. Mã PIN sẽ được ẩn." aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined} autoFocus={autoFocus}
        autoCapitalize="none" autoCorrect={false} autoComplete="off" inputMode="numeric"
        maxLength={PIN_LENGTH} onSubmitEditing={onSubmit} secureTextEntry editable={!disabled} value={value}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onChangeText={text => onChange(text.replace(/[^0-9]/g, '').slice(0, PIN_LENGTH))}
        style={styles.pinCellInput} />
    </View>
    {!!error && <Text nativeID={errorId} accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  fieldLabel: { fontFamily: FONTS.bold, fontSize: 15, color: STUDENT_WEB.ink },
  pinCells: { position: 'relative', flexDirection: 'row', gap: 9 },
  pinCell: { flex: 1, minWidth: 0, height: 58, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: COLORS.border, borderRadius: 13 },
  pinCellActive: { borderWidth: 2, borderColor: COLORS.primaryDark, backgroundColor: COLORS.primaryLight },
  pinCellError: { borderColor: COLORS.errorText, backgroundColor: '#FFF5F7' },
  pinCellText: { fontFamily: FONTS.extraBold, fontSize: 26, lineHeight: 32, color: COLORS.textPrimary },
  pinCellInput: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.01, zIndex: 1,
    width: '100%', height: '100%', color: 'transparent', padding: 0 },
  error: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.errorText },
});
