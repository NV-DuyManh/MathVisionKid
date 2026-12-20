import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FONTS } from '../../constants/theme';
import type { PrimaryGrade } from '../../data/primaryMathLessons';

export function LearningGradePicker({ current, selected, onChange }: {
  current: PrimaryGrade; selected: PrimaryGrade; onChange: (grade: PrimaryGrade) => void;
}) {
  const [focused, setFocused] = useState<number>();
  return <View style={styles.panel}>
    <Text style={styles.copy}>{selected === current ? `Chương trình lớp ${current}` : `Đang ôn lớp ${selected} · Lớp hiện tại: ${current}`}</Text>
    <View style={styles.choices} accessibilityLabel="Chương trình và ôn tập">
      {([1, 2, 3, 4, 5] as const).filter(grade => grade <= current).map(grade => <Pressable key={grade}
        accessibilityRole="button" accessibilityLabel={grade === current ? `Học lớp ${grade} hiện tại` : `Ôn lớp ${grade}`}
        accessibilityState={{ selected: grade === selected }} aria-pressed={grade === selected}
        onFocus={() => setFocused(grade)} onBlur={() => setFocused(undefined)}
        style={({ pressed }) => [styles.button, grade === selected && styles.selected, focused === grade && styles.focused, pressed && { opacity: .75 }]}
        onPress={() => onChange(grade)}>
        <Text style={[styles.label, grade === selected && styles.selectedLabel]}>{grade === current ? `Lớp ${grade} hiện tại` : `Ôn lớp ${grade}`}</Text>
      </Pressable>)}
    </View>
    {selected !== current && <Text style={styles.copy}>Ôn tập không thay đổi lớp trong hồ sơ của em.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 10, marginVertical: 12 }, choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  copy: { fontFamily: FONTS.regular, color: '#62516F', fontSize: 14, lineHeight: 22 },
  button: { minHeight: 44, paddingHorizontal: 15, paddingVertical: 11, borderWidth: 1, borderColor: '#B5A1CC', borderRadius: 14, backgroundColor: '#FFFFFF' },
  selected: { backgroundColor: '#7041B4', borderColor: '#7041B4' }, label: { color: '#5B3489', fontFamily: FONTS.semiBold, fontSize: 14 },
  selectedLabel: { color: '#FFFFFF' }, focused: { outlineWidth: 2, outlineStyle: 'solid', outlineColor: '#352046', outlineOffset: 2 },
});
