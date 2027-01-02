import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { COLORS, FONTS } from '../../../constants/theme';
import { AuthContext } from '../../../context/AuthContext';
import { StudentPageHeader } from '../../../components/ui/StudentPageHeader';
import { RecoveryNotice } from '../../../components/ui/RecoveryNotice';
import { ProtectedAssessmentImage } from '../../../features/assessments/ProtectedAssessmentImage';
import { useExamFocusProtection } from '../../../features/assessments/useExamFocusProtection';
import { attemptDraftStorage } from '../../../features/assessments/attemptDraftStorage';
import {
  computeClockOffsetMs,
  computeRemainingMs,
  extractExamApiError,
  formatCountdown,
  generateUuid,
  studentExamApi,
  type NativeImageAsset,
  type StudentAttemptDetail,
  type StudentSubmitReceipt,
} from '../../../services/api/studentExamApi';

export default function TimedExamAttemptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const auth = useContext(AuthContext);
  const accountId = String(auth?.user?.id || auth?.user?.userId || '');
  if (!id || !accountId) return null;

  return <TimedExamAttempt key={JSON.stringify([accountId, id])} id={id} accountId={accountId} />;
}

function TimedExamAttempt({ id, accountId }: { id: string; accountId: string }) {
  const router = useRouter();
  const [attempt, setAttempt] = useState<StudentAttemptDetail | null>(null);
  const [receipt, setReceipt] = useState<StudentSubmitReceipt | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<'upload' | 'submit' | 'delete' | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [submitRequestId, setSubmitRequestId] = useState<string>(() => generateUuid());
  const webFileInputRef = useRef<HTMLInputElement | null>(null);
  const loadSequence = useRef(0);

  const loadAttempt = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setErrorBanner(null);
    try {
      const detail = await studentExamApi.startOrResumeAttempt(id);
      const offset = computeClockOffsetMs(detail.serverNow);
      if (sequence !== loadSequence.current) return;
      const draft = await attemptDraftStorage.loadDraft(accountId, detail.attemptId);
      if (sequence !== loadSequence.current) return;
      setAttempt(detail);
      setClockOffsetMs(offset);
      setNowTick(Date.now());
      setSubmitRequestId(draft?.submitRequestId ?? generateUuid());
      setReceipt(detail.receiptCode && detail.submittedAt ? {
        attemptId: detail.attemptId,
        examSubmissionId: detail.uploadedPages[0]?.examSubmissionId || '',
        status: 'SUBMITTED',
        submittedAt: detail.submittedAt,
        receiptCode: detail.receiptCode,
      } : null);
    } catch (error) {
      if (sequence === loadSequence.current) {
        setErrorBanner(extractExamApiError(error, 'Chưa thể mở bài làm có giờ.').message);
      }
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [id, accountId]);

  useEffect(() => {
    void loadAttempt();
    return () => { loadSequence.current++; };
  }, [loadAttempt]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const workRemainingMs = computeRemainingMs(attempt?.workEndsAt, clockOffsetMs, nowTick);
  const submitRemainingMs = computeRemainingMs(attempt?.submitEndsAt, clockOffsetMs, nowTick);
  const isSubmitted = attempt?.status === 'SUBMITTED' || Boolean(receipt);
  const isExpired = !isSubmitted && (attempt?.status === 'EXPIRED' || Boolean(attempt?.submitEndsAt && submitRemainingMs <= 0));
  const isWorkActive = attempt?.status === 'IN_PROGRESS' && !isSubmitted && workRemainingMs > 0;
  const focus = useExamFocusProtection(isWorkActive);

  const handleUploadAsset = async (asset: File | NativeImageAsset) => {
    if (!attempt) return;
    setBusyAction('upload');
    setErrorBanner(null);
    try {
      const updated = await studentExamApi.uploadAttemptPage(attempt.attemptId, asset);
      setAttempt(updated);
      setClockOffsetMs(computeClockOffsetMs(updated.serverNow));
    } catch (error) {
      setErrorBanner(extractExamApiError(error, 'Chưa tải lên được ảnh bài làm.').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleCaptureCamera = async () => {
    if (Platform.OS === 'web') {
      webFileInputRef.current?.click();
      return;
    }
    setErrorBanner(null);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        setErrorBanner('Em chưa cấp quyền máy ảnh. Em có thể chọn ảnh từ thư viện bên cạnh nhé.');
        return;
      }
      const picked = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!picked.canceled && picked.assets[0]) {
        const asset = picked.assets[0];
        await handleUploadAsset({
          uri: asset.uri,
          name: asset.fileName || `bai_lam_${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        });
      }
    } catch {
      setErrorBanner('Không mở được máy ảnh lúc này. Em thử chọn ảnh từ thư viện nhé.');
    }
  };

  const handlePickLibrary = async () => {
    if (Platform.OS === 'web') {
      webFileInputRef.current?.click();
      return;
    }
    setErrorBanner(null);
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!picked.canceled && picked.assets[0]) {
        const asset = picked.assets[0];
        await handleUploadAsset({
          uri: asset.uri,
          name: asset.fileName || `bai_lam_${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        });
      }
    } catch {
      setErrorBanner('Chưa chọn được ảnh từ thư viện.');
    }
  };

  const handleDeletePage = async (pageId: string) => {
    if (!attempt) return;
    setBusyAction('delete');
    setErrorBanner(null);
    try {
      await studentExamApi.deleteAttemptPage(attempt.attemptId, pageId);
      setAttempt(prev => prev ? {
        ...prev,
        uploadedPages: prev.uploadedPages.filter(p => p.pageId !== pageId),
      } : prev);
    } catch (error) {
      setErrorBanner(extractExamApiError(error, 'Chưa xóa được ảnh này.').message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSubmit = async () => {
    if (!attempt) return;
    setBusyAction('submit');
    setErrorBanner(null);
    const reqId = submitRequestId;
    if (accountId) {
      await attemptDraftStorage.saveDraft({
        accountId,
        attemptId: attempt.attemptId,
        submitRequestId: reqId,
        updatedAt: new Date().toISOString(),
      });
    }
    try {
      const submitted = await studentExamApi.submitAttempt(attempt.attemptId, reqId);
      setReceipt(submitted);
      setAttempt(prev => prev ? {
        ...prev,
        status: 'SUBMITTED',
        tutorLocked: false,
        submittedAt: submitted.submittedAt,
        receiptCode: submitted.receiptCode,
      } : prev);
      if (accountId) {
        await attemptDraftStorage.saveDraft({
          accountId,
          attemptId: attempt.attemptId,
          submitRequestId: reqId,
          receiptCode: submitted.receiptCode,
          submittedAt: submitted.submittedAt,
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (error) {
      setErrorBanner(extractExamApiError(error, 'Chưa gửi được bài làm. Em kiểm tra kết nối và nhấn Nộp lại nhé.').message);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.container}>
        <StudentPageHeader
          compact
          title={attempt?.title || 'Làm bài có giờ'}
          backLabel="Quay lại danh sách bài"
          onBack={() => router.replace('/assessments' as never)}
        />

        {Platform.OS === 'web'
          ? React.createElement('input', {
              ref: webFileInputRef,
              type: 'file',
              accept: 'image/jpeg,image/png,image/*',
              capture: 'environment',
              'aria-label': 'Chọn tệp ảnh bài làm',
              style: { display: 'none' },
              onChange: (event: { target: HTMLInputElement }) => {
                const file = event.target?.files?.[0];
                event.target.value = '';
                if (file) {
                  void handleUploadAsset(file);
                }
              },
            })
          : null}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.primaryDark} />
            <Text style={styles.mutedText}>Đang đồng bộ thời gian làm bài...</Text>
          </View>
        ) : !attempt ? (
          <RecoveryNotice
            title="Chưa mở được bài làm"
            message={errorBanner || 'Không tải được dữ liệu bài làm.'}
            actions={[
              { label: 'Thử lại', onPress: () => void loadAttempt() },
              { label: 'Quay lại', onPress: () => router.replace('/assessments' as never) },
            ]}
          />
        ) : (
          <>
            <View style={styles.timerCard} accessibilityLiveRegion="polite">
              <View style={styles.timerRow}>
                <View>
                  <Text style={styles.timerLabel}>
                    {isSubmitted
                      ? 'Trạng thái: Đã nộp bài'
                      : workRemainingMs > 0
                        ? 'Thời gian làm bài còn lại'
                        : submitRemainingMs > 0
                          ? 'Hết giờ làm · Còn hạn chụp nộp ảnh'
                          : 'Đã hết thời gian nộp bài'}
                  </Text>
                  <Text style={styles.timerValue} testID="timed-countdown">
                    {isSubmitted
                      ? receipt?.receiptCode || attempt.receiptCode || 'Đã ghi nhận'
                      : workRemainingMs > 0
                        ? formatCountdown(workRemainingMs)
                        : formatCountdown(submitRemainingMs)}
                  </Text>
                </View>

                {Platform.OS === 'web' && !isSubmitted ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={focus.isFullscreen ? 'Thoát toàn màn hình' : 'Bật toàn màn hình tập trung'}
                    onPress={() => void focus.requestFullscreen()}
                    style={styles.focusBtn}
                  >
                    <Ionicons name={focus.isFullscreen ? 'contract-outline' : 'expand-outline'} size={18} color={COLORS.primaryDark} accessible={false} />
                    <Text style={styles.focusBtnText}>{focus.isFullscreen ? 'Thu nhỏ' : 'Tập trung'}</Text>
                  </Pressable>
                ) : null}
              </View>

              {attempt.tutorLocked && isWorkActive ? (
                <View style={styles.lockBanner}>
                  <Ionicons name="lock-closed-outline" size={16} color={COLORS.warning} accessible={false} />
                  <Text style={styles.lockText}>
                    Hỏi AI tạm khóa trong giờ làm bài. Em vẫn chụp và nộp ảnh bình thường.
                  </Text>
                </View>
              ) : null}

              {Platform.OS !== 'web' && focus.screenCaptureState === 'protected' ? (
                <Text style={styles.subtleNotice}>Chế độ bảo vệ màn hình trong lúc làm bài đang bật.</Text>
              ) : null}

              {focus.focusMessage ? (
                <Text style={styles.focusWarn}>{focus.focusMessage}</Text>
              ) : null}
            </View>

            {errorBanner ? (
              <View style={styles.errorBox} accessibilityLiveRegion="assertive">
                <Text style={styles.errorText}>{errorBanner}</Text>
              </View>
            ) : null}

            {isSubmitted ? (
              <View style={styles.receiptCard} testID="submission-receipt">
                <Ionicons name="checkmark-circle" size={40} color={COLORS.success} accessible={false} />
                <Text style={styles.receiptTitle}>Nộp bài thành công!</Text>
                <Text style={styles.receiptCode}>Mã biên nhận: {receipt?.receiptCode || attempt.receiptCode}</Text>
                <Text style={styles.mutedText}>
                  Bài của em đã được gửi cho giáo viên. Khi thầy cô chấm xong, em có thể xem điểm và khung sửa lỗi ở mục Bài đã chấm.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Quay lại danh sách bài"
                  onPress={() => router.replace('/assessments' as never)}
                  style={styles.primaryBtn}
                >
                  <Text style={styles.primaryBtnText}>Quay lại danh sách bài</Text>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.sectionCard}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>
                Đề bài ({attempt.variantCode === 'DEFAULT' ? 'Đề chuẩn' : `Mã đề ${attempt.variantCode}`})
              </Text>
              {attempt.promptPages.map(page => (
                <View key={page.sourcePageId} style={styles.promptBlock}>
                  <ProtectedAssessmentImage
                    path={`/student/assessments/attempts/${encodeURIComponent(attempt.attemptId)}/prompt-pages/${encodeURIComponent(page.sourcePageId)}/file`}
                    accessibilityLabel={`Trang đề số ${page.pageIndex}`}
                  />
                  {page.extractedText ? <Text style={styles.promptText}>{page.extractedText}</Text> : null}
                </View>
              ))}
              {attempt.questions.map(q => (
                <View key={q.questionId} style={styles.questionItem}>
                  <Text style={styles.questionTitle}>
                    {q.questionCode} ({q.maxScore} điểm)
                  </Text>
                  <Text style={styles.questionPrompt}>{q.promptText}</Text>
                </View>
              ))}
            </View>

            {!isSubmitted ? (
              <View style={styles.sectionCard}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  Ảnh bài làm của em ({attempt.uploadedPages.length} trang)
                </Text>

                {!isExpired ? (
                  <View style={styles.uploadActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Chụp ảnh bài làm"
                      disabled={busyAction !== null}
                      onPress={() => void handleCaptureCamera()}
                      style={styles.secondaryBtn}
                    >
                      <Ionicons name="camera-outline" size={20} color={COLORS.primaryDark} accessible={false} />
                      <Text style={styles.secondaryBtnText}>
                        {Platform.OS === 'web' ? 'Chụp / chọn ảnh bài làm' : 'Chụp ảnh bài làm'}
                      </Text>
                    </Pressable>
                    {Platform.OS !== 'web' ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Chọn ảnh từ thư viện"
                        disabled={busyAction !== null}
                        onPress={() => void handlePickLibrary()}
                        style={styles.secondaryBtn}
                      >
                        <Ionicons name="images-outline" size={20} color={COLORS.primaryDark} accessible={false} />
                        <Text style={styles.secondaryBtnText}>Chọn thư viện</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}

                {busyAction === 'upload' ? (
                  <Text style={styles.mutedText}>Đang tải ảnh bài làm lên...</Text>
                ) : null}

                {attempt.uploadedPages.length === 0 ? (
                  <Text style={styles.mutedText}>Chưa có ảnh bài làm nào. Em hãy chụp hoặc chọn ít nhất 1 ảnh rõ nét trước khi bấm Nộp bài.</Text>
                ) : (
                  <View style={styles.pagesGrid}>
                    {attempt.uploadedPages.map((pg, idx) => (
                      <View key={pg.pageId} style={styles.pagePreviewCard}>
                        <ProtectedAssessmentImage
                          path={`/student/assessments/results/${encodeURIComponent(pg.examSubmissionId)}/pages/${encodeURIComponent(pg.pageId)}/image`}
                          widthPx={pg.widthPx}
                          heightPx={pg.heightPx}
                          accessibilityLabel={`Ảnh bài làm trang ${idx + 1}`}
                        />
                        <View style={styles.pageFooter}>
                          <Text style={styles.pageCaption}>Trang {idx + 1}</Text>
                          {!isExpired ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Xóa trang ${idx + 1}`}
                              disabled={busyAction !== null}
                              onPress={() => void handleDeletePage(pg.pageId)}
                              style={styles.deleteBtn}
                            >
                              <Text style={styles.deleteBtnText}>Xóa</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Nộp bài"
                  disabled={busyAction !== null || isExpired || attempt.uploadedPages.length === 0}
                  onPress={() => void handleSubmit()}
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    (busyAction !== null || isExpired || attempt.uploadedPages.length === 0) && styles.disabledBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.primaryBtnText}>
                    {busyAction === 'submit' ? 'Đang gửi bài...' : 'Nộp bài'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: 16, paddingBottom: 48, maxWidth: 880, width: '100%', alignSelf: 'center', gap: 14 },
  centerBox: { alignItems: 'center', paddingVertical: 40, gap: 10 },
  timerCard: { backgroundColor: COLORS.surface, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 16, gap: 10 },
  timerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  timerLabel: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.textSecondary },
  timerValue: { fontFamily: FONTS.black, fontSize: 28, color: COLORS.primaryDark, marginTop: 2 },
  focusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: COLORS.primaryLight,
  },
  focusBtnText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primaryDark },
  lockBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.warningLight, padding: 10, borderRadius: 12 },
  lockText: { flex: 1, fontFamily: FONTS.bold, fontSize: 12, color: '#92400E' },
  subtleNotice: { fontFamily: FONTS.semiBold, fontSize: 12, color: COLORS.success },
  focusWarn: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primaryDark },
  errorBox: { backgroundColor: COLORS.errorLight, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.error },
  errorText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.errorText },
  receiptCard: { backgroundColor: COLORS.successLight, borderRadius: 18, borderWidth: 1, borderColor: COLORS.success, padding: 20, alignItems: 'center', gap: 10 },
  receiptTitle: { fontFamily: FONTS.extraBold, fontSize: 18, color: COLORS.success },
  receiptCode: { fontFamily: FONTS.black, fontSize: 16, color: COLORS.textPrimary },
  sectionCard: { backgroundColor: COLORS.surface, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 16, gap: 12 },
  sectionTitle: { fontFamily: FONTS.extraBold, fontSize: 16, color: COLORS.textPrimary },
  promptBlock: { gap: 8 },
  promptText: { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textPrimary, backgroundColor: COLORS.surfaceSubdued, padding: 10, borderRadius: 10 },
  questionItem: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, gap: 4, borderWidth: 1, borderColor: COLORS.border },
  questionTitle: { fontFamily: FONTS.extraBold, fontSize: 14, color: COLORS.primaryDark },
  questionPrompt: { fontFamily: FONTS.regular, fontSize: 14, color: COLORS.textPrimary },
  uploadActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  secondaryBtn: {
    flex: 1,
    minWidth: 150,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.primaryDark,
    backgroundColor: COLORS.primaryLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  secondaryBtnText: { fontFamily: FONTS.extraBold, fontSize: 13, color: COLORS.primaryDark },
  pagesGrid: { gap: 12 },
  pagePreviewCard: { gap: 6 },
  pageFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pageCaption: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.textSecondary },
  deleteBtn: { minHeight: 34, paddingHorizontal: 12, borderRadius: 8, backgroundColor: COLORS.errorLight, justifyContent: 'center' },
  deleteBtnText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.errorText },
  primaryBtn: { minHeight: 48, borderRadius: 14, backgroundColor: COLORS.primaryDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  disabledBtn: { backgroundColor: '#CBD5E1' },
  primaryBtnText: { fontFamily: FONTS.extraBold, fontSize: 15, color: '#FFFFFF' },
  mutedText: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSecondary },
  pressed: { opacity: 0.8 },
});
