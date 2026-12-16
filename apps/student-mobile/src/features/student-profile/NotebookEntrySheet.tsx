import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppButton } from '../../components/ui/AppButton';
import { MathText } from '../../components/domain/MathText';
import { FONTS } from '../../constants/theme';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { LessonSheet } from '../tutoring/LessonSheet';
import { deleteNotebookEntry, saveLessonNote, type SavedLesson } from '../tutoring/learningHistory';
import { discardLearningProgress } from '../tutoring/learningProgress';
import type { NotebookTab } from './ProfileWeb';
import { ProblemSummary } from '../tutoring/ProblemSummary';

const collection = { saved: 'lessons', work: 'completed_lessons', notes: 'lesson_notes' } as const;

export function NotebookEntrySheet({ owner, lesson, tab, existingNote, onClose, onChanged, onOpen }: {
  owner?: string; lesson: SavedLesson; tab: NotebookTab; existingNote?: string;
  onClose: () => void; onChanged: () => void; onOpen: () => void;
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'delete'>('view');
  const [note, setNote] = useState(existingNote ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const isNote = tab === 'notes';
  const removeTitle = isNote ? 'Xóa ghi chú' : tab === 'work' ? 'Xóa khỏi bài đã học' : 'Bỏ lưu bài';
  const update = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(false);
    try { await action(); onChanged(); }
    catch { setError(true); setBusy(false); }
  };

  return <LessonSheet title={mode === 'delete' ? removeTitle : mode === 'edit' || isNote ? 'Ghi chú của em' : 'Bài học của em'}
    compact onClose={() => { if (!busy) onClose(); }}>
    <MathText style={styles.problem}>{lesson.problemText || lesson.workText}</MathText>
    {mode === 'delete' ? <>
      <Text style={styles.body}>{isNote ? 'Ghi chú này sẽ được xóa khỏi sổ học tập.'
        : tab === 'work' ? 'Bài này sẽ được xóa khỏi danh sách đã học trên thiết bị.' : 'Bài này sẽ được bỏ khỏi danh sách đã lưu.'}</Text>
      <AppButton title="Xác nhận xóa" variant="danger" loading={busy} onPress={() => void update(async () => {
        if (tab === 'work') await discardLearningProgress(owner, lesson.id);
        await deleteNotebookEntry(owner, lesson.id, collection[tab]);
      })} />
      <AppButton title="Quay lại" variant="ghost" disabled={busy} onPress={() => { setError(false); setMode('view'); }} />
    </> : mode === 'edit' ? <>
      <TextInput accessibilityLabel="Nội dung ghi chú" value={note} onChangeText={setNote} editable={!busy} multiline maxLength={2000}
        placeholder="Viết một điều em muốn nhớ…" placeholderTextColor={STUDENT_WEB.muted} style={styles.input} />
      <AppButton title="Lưu ghi chú" loading={busy} disabled={!note.trim()} onPress={() => void update(() => saveLessonNote(owner,
        { ...lesson, timestamp: Date.now(), reflection: note.trim() }))} />
      <AppButton title="Hủy" variant="ghost" disabled={busy} onPress={() => { setError(false); setNote(existingNote ?? ''); setMode('view'); }} />
    </> : <>
      {!isNote && lesson.problemSummary ? <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>Tóm tắt đề</Text>
        <ProblemSummary content={lesson.problemSummary} compact />
      </View> : null}
      {!isNote && lesson.workText && lesson.problemText ? <View style={styles.section}>
        <Text style={styles.heading}>Bài làm đã lưu</Text><MathText style={styles.body}>{lesson.workText}</MathText>
      </View> : null}
      {lesson.reflection ? <View style={styles.section}>
        {!isNote && <Text style={styles.heading}>{tab === 'work' ? 'Các bước đã học' : 'Tóm tắt bài giải'}</Text>}
        <MathText style={styles.body}>{lesson.reflection}</MathText>
      </View> : null}
      <AppButton title="Mở bài học" onPress={onOpen} />
      <AppButton title={existingNote ? 'Sửa ghi chú' : 'Viết ghi chú'} variant="secondary" onPress={() => setMode('edit')}
        icon={<Ionicons name="pencil-outline" size={18} color={STUDENT_WEB.primary} accessible={false} />} />
      <AppButton title={removeTitle} variant="ghost" onPress={() => setMode('delete')} textStyle={styles.remove} />
    </>}
    {error && <Text accessibilityRole="alert" style={styles.remove}>Chưa cập nhật được sổ học tập. Em thử lại nhé.</Text>}
  </LessonSheet>;
}

const styles = StyleSheet.create({
  problem: { fontFamily: FONTS.extraBold, color: STUDENT_WEB.ink, fontSize: 18, lineHeight: 27 },
  body: { fontFamily: FONTS.regular, color: STUDENT_WEB.ink, fontSize: 15, lineHeight: 24 },
  heading: { fontFamily: FONTS.extraBold, color: STUDENT_WEB.ink, fontSize: 14, lineHeight: 21 },
  section: { gap: 6, padding: 12, borderRadius: 14, backgroundColor: STUDENT_WEB.background },
  input: { minHeight: 100, textAlignVertical: 'top', borderRadius: 14, borderWidth: 1, borderColor: STUDENT_WEB.border,
    backgroundColor: STUDENT_WEB.surface, padding: 12, fontFamily: FONTS.regular, fontSize: 16, color: STUDENT_WEB.ink },
  remove: { color: '#A52E4F' },
});
