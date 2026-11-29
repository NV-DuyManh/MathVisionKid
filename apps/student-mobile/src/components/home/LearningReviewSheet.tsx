import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../../constants/theme';
import { getPrimaryChapters, type PrimaryGrade } from '../../data/primaryMathLessons';
import { LessonSheet } from '../../features/tutoring/LessonSheet';
import { MathText } from '../domain/MathText';
import { AppButton } from '../ui/AppButton';
import { RecoveryNotice } from '../ui/RecoveryNotice';

type ReviewProps = {
  grade?: PrimaryGrade;
  loading: boolean;
  onRetry: () => void;
  onClose: () => void;
  onPractice: () => void;
};

export function LearningReviewSheet({ grade, loading, onRetry, onClose, onPractice }: ReviewProps) {
  const chapters = grade ? getPrimaryChapters(grade) : [];
  const [chapterId, setChapterId] = useState<string>();
  const requestedIndex = chapters.findIndex(chapter => chapter.id === chapterId);
  const chapterIndex = requestedIndex >= 0 ? requestedIndex : Math.max(0, chapters.findIndex(chapter => chapter.icon === 'review'));
  const chapter = chapters[chapterIndex];
  const lesson = chapter?.lessons[0];
  return <LessonSheet title={grade ? `Ôn tập Toán lớp ${grade}` : 'Ôn tập Toán'} compact onClose={onClose}
    footer={lesson && <AppButton title="Sang luyện tập" onPress={onPractice} />}>
    {lesson ? <>
      <View accessibilityLiveRegion="polite" style={styles.topic}>
        <Text style={styles.chapter}>{chapter.title}</Text>
        <Text accessibilityRole="header" style={styles.heading}>{lesson.title}</Text>
        <MathText style={styles.copy}>{lesson.explanation}</MathText>
        <View style={styles.example}>
          <Text accessibilityRole="header" style={styles.chapter}>Ví dụ mẫu</Text>
          <MathText style={styles.copy}>{lesson.examples[0][0]}</MathText>
          <MathText style={styles.answer}>{lesson.examples[0][1]}</MathText>
        </View>
      </View>
      <View style={styles.actions}>
        <AppButton title="Chủ đề trước" variant="secondary" style={styles.action} disabled={chapterIndex === 0}
          onPress={() => setChapterId(chapters[chapterIndex - 1].id)} />
        <AppButton title="Chủ đề sau" variant="secondary" style={styles.action} disabled={chapterIndex === chapters.length - 1}
          onPress={() => setChapterId(chapters[chapterIndex + 1].id)} />
      </View>
    </> : loading
      ? <Text accessibilityLiveRegion="polite" style={styles.copy}>Đang tải lớp của em…</Text>
      : <RecoveryNotice title="Chưa tải được lớp của em" message="Em tải lại hồ sơ để ôn tập đúng lớp nhé."
        actions={[{ label: 'Tải lại hồ sơ', onPress: onRetry }]} />}
  </LessonSheet>;
}

const styles = StyleSheet.create({
  topic: { gap: 8 },
  chapter: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.primaryDark },
  heading: { fontFamily: FONTS.extraBold, fontSize: 20, lineHeight: 27, color: COLORS.textPrimary },
  copy: { fontFamily: FONTS.regular, fontSize: 16, lineHeight: 24, color: COLORS.textPrimary },
  example: { backgroundColor: COLORS.surfaceSubdued, padding: 14, borderRadius: 14, gap: 6, marginTop: 4 },
  answer: { fontFamily: FONTS.bold, fontSize: 16, lineHeight: 24, color: COLORS.textPrimary },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flexGrow: 1, flexBasis: 115, paddingHorizontal: 9 },
});
