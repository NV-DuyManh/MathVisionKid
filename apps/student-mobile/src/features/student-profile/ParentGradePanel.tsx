import React, { useContext, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppButton } from '../../components/ui/AppButton';
import { COLORS, FONTS } from '../../constants/theme';
import { AuthContext } from '../../context/AuthContext';
import { submissionId } from '../quiz/quizInput';
import { gradeError, notifyGradeChanged, promoteStudentGrade, readStudentGrade, type GradeStatus } from './gradeApi';
import { parentControlError } from './parentControlApi';
import { ParentPinInput } from './ParentPinInput';
import { ParentPinModal } from './ParentPinModal';

const date = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'long', timeStyle: 'short' });

export function ParentGradePanel({ owner }: { owner: string }) {
  const auth = useContext(AuthContext);
  const [status, setStatus] = useState<GradeStatus>();
  const [draft, setDraft] = useState<{ snapshot: GradeStatus; operation: string }>();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const request = new AbortController();
    void readStudentGrade(request.signal).then(value => {
      if (!request.signal.aborted) setStatus(value);
    }).catch(() => { if (!request.signal.aborted) setError('Chưa tải được lớp hiện tại. Vui lòng thử lại.'); });
    return () => { request.abort(); pending.current?.abort(); pending.current = null; };
  }, [owner, reload]);

  function cancel() {
    setDraft(undefined);
    setPin('');
    setError('');
  }

  function reloadGrade() {
    cancel();
    setStatus(undefined);
    setReload(value => value + 1);
  }

  async function save() {
    if (!draft || pending.current) return;
    if (!/^\d{6}$/.test(pin)) { setError('Nhập mã PIN phụ huynh gồm 6 chữ số.'); input.current?.focus(); return; }
    const request = new AbortController();
    pending.current = request;
    setBusy(true);
    setError('');
    try {
      const next = await promoteStudentGrade(draft.snapshot, pin, draft.operation, request.signal);
      if (request.signal.aborted) return;
      setStatus(next);
      setDraft(undefined);
      notifyGradeChanged(draft.operation);
      setNotice(`Đã lưu lớp ${next.gradeLevel}. Tiến độ, bài làm và sao được giữ nguyên.`);
      // Session refresh updates the remaining native consumers as well.
      void auth?.refreshUser?.().catch(() => {});
    } catch (cause) {
      if (!request.signal.aborted) setError(gradeError(cause) ??
        (parentControlError(cause) === 'Chưa kết nối được với tài khoản. Vui lòng thử lại.'
          ? 'Chưa xác nhận được kết quả. Nhập lại PIN để thử lại cùng yêu cầu, hoặc tải lại lớp để kiểm tra.'
          : parentControlError(cause)));
    } finally {
      if (!request.signal.aborted) { setPin(''); setBusy(false); }
      if (pending.current === request) pending.current = null;
    }
  }

  const confirmation = draft && <View style={Platform.OS === 'web' ? styles.dialogConfirmation : styles.confirmation}>
    <Text accessibilityRole="header" aria-level={3} style={styles.title}>Xác nhận lớp {draft.snapshot.gradeLevel} → lớp {draft.snapshot.nextGrade}</Text>
    <Text style={styles.body}>Phụ huynh không thể tự hạ lớp sau khi xác nhận. Nếu chọn nhầm, hãy liên hệ quản trị viên để được sửa.</Text>
    <View style={Platform.OS === 'web' ? undefined : styles.pinField}>
      <ParentPinInput label="Mã PIN để lên lớp" inputRef={input} autoFocus value={pin} disabled={busy}
        error={error || undefined} onChange={value => { setPin(value); setError(''); }} onSubmit={() => { void save(); }} />
    </View>
    <AppButton title="Xác nhận lên lớp bằng PIN" loading={busy} onPress={() => { void save(); }} />
    {Platform.OS === 'web' && !!error && <AppButton title="Tải lại lớp để kiểm tra" variant="secondary" disabled={busy} onPress={reloadGrade} />}
    <AppButton title="Hủy lên lớp" variant={Platform.OS === 'web' ? 'ghost' : 'secondary'} disabled={busy} onPress={cancel} />
  </View>;

  return <View style={styles.card} aria-busy={busy}>
    <Text accessibilityRole="header" aria-level={2} style={styles.title}>Lớp và chương trình học</Text>
    <Text style={styles.body}>{status?.schoolYearLimitExempt
      ? status.cooldownDays === 0
        ? 'Mỗi lần tăng một lớp, tối đa đến lớp 5. Tài khoản này được miễn giới hạn một lần mỗi năm học và thời gian chờ 90 ngày.'
        : 'Mỗi lần tăng một lớp, tối đa đến lớp 5 và cách lần lên lớp trước ít nhất 90 ngày. Tài khoản này được miễn giới hạn một lần mỗi năm học.'
      : status?.cooldownDays === 0
      ? 'Mỗi lần tăng một lớp, tối đa một lần mỗi năm học. Tài khoản này được miễn thời gian chờ 90 ngày. Năm học tính từ 01/09 đến 31/08.'
      : 'Mỗi lần tăng một lớp, tối đa một lần mỗi năm học và cách lần lên lớp trước ít nhất 90 ngày. Năm học tính từ 01/09 đến 31/08.'}</Text>
    {status ? <>
      <Text style={styles.title}>Lớp hiện tại: {status.gradeLevel} · Năm học {status.academicYear}</Text>
      <Text style={styles.body}>Chương, bài học, ví dụ và luyện tập sẽ theo lớp mới. Con vẫn có thể ôn lớp cũ. Việc này không chuyển lớp do giáo viên quản lý.</Text>
      {!status.canPromote && <Text style={styles.body}>{status.gradeLevel === 5
        ? 'Con đang ở lớp 5, là lớp cao nhất của chương trình. Con vẫn có thể học và ôn tập.'
        : status.nextEligibleAt ? `Có thể xác nhận lần tiếp theo từ ${date.format(new Date(status.nextEligibleAt))}.` : 'Chưa thể xác nhận lên lớp.'}</Text>}
      {(!draft || Platform.OS === 'web') && status.canPromote && <AppButton title={`Xác nhận lên lớp ${status.nextGrade}`} onPress={() => {
        setNotice(''); setError(''); setDraft({ snapshot: status, operation: submissionId() });
      }} />}
    </> : !error ? <Text accessibilityLiveRegion="polite" style={styles.body}>Đang tải lớp hiện tại…</Text> : null}
    {confirmation && (Platform.OS === 'web'
      ? <ParentPinModal title="Nhập mã PIN" label="Xác nhận lên lớp" onExit={cancel} busy={busy}>{confirmation}</ParentPinModal>
      : confirmation)}
    {!!error && !draft && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    {!!notice && <Text accessibilityRole={Platform.OS === 'web' ? 'status' : undefined} accessibilityLiveRegion="polite" style={styles.body}>{notice}</Text>}
    <AppButton title="Tải lại lớp" variant="secondary" disabled={busy} onPress={reloadGrade} />
  </View>;
}

const styles = StyleSheet.create({
  card: { padding: 20, borderRadius: 20, backgroundColor: '#FFFFFF', gap: 14, borderWidth: 1, borderColor: '#E6DDEF' },
  title: { fontFamily: FONTS.bold, fontSize: 17, lineHeight: 25, color: COLORS.textPrimary },
  body: { fontFamily: FONTS.regular, fontSize: 14, lineHeight: 22, color: COLORS.textSecondary },
  confirmation: { gap: 12, borderTopWidth: 1, borderColor: '#E6DDEF', paddingTop: 16 },
  dialogConfirmation: { gap: 12 },
  pinField: { width: '100%', maxWidth: 420 },
  error: { fontFamily: FONTS.semiBold, fontSize: 14, lineHeight: 22, color: '#9B2239' },
});
