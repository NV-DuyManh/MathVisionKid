import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { COLORS, FONTS } from '../../../constants/theme';
import { AuthContext } from '../../../context/AuthContext';
import { StudentPageHeader } from '../../../components/ui/StudentPageHeader';
import { RecoveryNotice } from '../../../components/ui/RecoveryNotice';
import { ProtectedAssessmentImage } from '../../../features/assessments/ProtectedAssessmentImage';
import {
  extractExamApiError,
  generateUuid,
  parseQuestionSnapshot,
  studentExamApi,
  type PublishedErrorAnnotation,
  type PublishedResultDetail,
} from '../../../services/api/studentExamApi';

function recheckStatusLabel(status: string, beforeScore?: number | null, afterScore?: number | null): string {
  switch (status) {
    case 'SUBMITTED':
      return 'Đã gửi';
    case 'REVIEWING':
      return 'Đang xem';
    case 'RESOLVED':
      if (beforeScore !== null && beforeScore !== undefined && afterScore !== null && afterScore !== undefined && beforeScore !== afterScore) {
        return 'Đã trả lời · Đổi điểm';
      }
      return 'Đã trả lời · Giữ nguyên';
    case 'RESOLVED_REVISED':
      return 'Đã trả lời · Đổi điểm';
    case 'RESOLVED_CONFIRMED':
      return 'Đã trả lời · Giữ nguyên';
    default:
      return status;
  }
}

export default function StudentResultDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const auth = useContext(AuthContext);
  const accountId = String(auth?.user?.id || auth?.user?.userId || '');
  if (!id || !accountId) return null;

  return <StudentResultDetail key={JSON.stringify([accountId, id])} id={id} />;
}

function StudentResultDetail({ id }: { id: string }) {
  const router = useRouter();
  const [detail, setDetail] = useState<PublishedResultDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [selectedAnnotation, setSelectedAnnotation] = useState<PublishedErrorAnnotation | null>(null);

  const [recheckQuestionId, setRecheckQuestionId] = useState<string | null>(null);
  const [recheckReason, setRecheckReason] = useState('');
  const [submittingRecheck, setSubmittingRecheck] = useState(false);
  const [recheckNotice, setRecheckNotice] = useState<string | null>(null);
  const [recheckError, setRecheckError] = useState<string | null>(null);
  const pendingRecheck = useRef<{ requestId: string; questionId: string | null; reason: string } | null>(null);
  const recheckInFlight = useRef(false);


  const loadDetail = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await studentExamApi.getPublishedResult(id);
      setDetail(data);
      setActivePageIndex(0);
      const firstPage = data.pages[0];
      const firstBox = firstPage
        ? data.annotations.find(a => a.pageId === firstPage.pageId && a.pageVersion === firstPage.pageVersion) || null
        : null;
      setSelectedAnnotation(firstBox);
    } catch (error) {
      setErrorMsg(extractExamApiError(error, 'Chưa tải được bài đã chấm.').message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const activePage = detail?.pages[activePageIndex] ?? null;
  const pageAnnotations = useMemo(() => {
    if (!detail || !activePage) return [];
    return detail.annotations.filter(
      a => a.pageId === activePage.pageId && a.pageVersion === activePage.pageVersion,
    );
  }, [detail, activePage]);

  const questionEntries = useMemo(
    () => parseQuestionSnapshot(detail?.questionSnapshotJson),
    [detail?.questionSnapshotJson],
  );

  const hasOpenRecheckForTarget = useMemo(() => {
    if (!detail) return false;
    return detail.rechecks.some(
      r => (r.status === 'SUBMITTED' || r.status === 'REVIEWING') && (r.questionId ?? null) === recheckQuestionId,
    );
  }, [detail, recheckQuestionId]);

  const handleSubmitRecheck = async () => {
    if (!detail || recheckInFlight.current) return;
    const reason = recheckReason.trim();
    if (!reason) {
      setRecheckError('Em hãy ghi rõ lý do muốn thầy cô xem lại nhé.');
      return;
    }
    let request = pendingRecheck.current;
    if (request?.reason !== reason || request.questionId !== recheckQuestionId) {
      request = { requestId: generateUuid(), questionId: recheckQuestionId, reason };
      pendingRecheck.current = request;
    }
    recheckInFlight.current = true;
    setSubmittingRecheck(true);
    setRecheckError(null);
    setRecheckNotice(null);
    try {
      const created = await studentExamApi.submitRecheck(detail.examSubmissionId, request);
      pendingRecheck.current = null;
      setDetail(current => current ? {
        ...current,
        rechecks: [created, ...current.rechecks.filter(item => item.recheckId !== created.recheckId)],
      } : current);
      setRecheckReason('');
      setRecheckNotice('Đã gửi yêu cầu xem lại điểm tới giáo viên.');
    } catch (error) {
      setRecheckError(extractExamApiError(error, 'Chưa gửi được yêu cầu xem lại.').message);
    } finally {
      recheckInFlight.current = false;
      setSubmittingRecheck(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.container}>
        <StudentPageHeader
          compact
          title={detail?.title || 'Kết quả bài làm'}
          backLabel="Quay lại danh sách"
          onBack={() => router.replace('/assessments' as never)}
        />

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.primaryDark} />
            <Text style={styles.mutedText}>Đang tải kết quả bài chấm...</Text>
          </View>
        ) : errorMsg || !detail ? (
          <RecoveryNotice
            title="Chưa xem được bài chấm"
            message={errorMsg || 'Không tìm thấy dữ liệu.'}
            actions={[
              { label: 'Thử lại', onPress: () => void loadDetail() },
              { label: 'Quay lại', onPress: () => router.replace('/assessments' as never) },
            ]}
          />
        ) : (
          <>
            <View style={styles.summaryCard}>
              <View style={styles.scoreRow}>
                <View>
                  <Text style={styles.versionTag}>Kết quả chính thức · Phiên bản v{detail.versionNumber}</Text>
                  <Text style={styles.totalScoreText}>
                    {detail.totalScore} / {detail.maxScore} điểm
                  </Text>
                </View>
              </View>
              {detail.generalComment ? (
                <Text style={styles.generalComment}>Nhận xét chung: {detail.generalComment}</Text>
              ) : null}
            </View>

            {activePage ? (
              <View style={styles.sectionCard}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  Ảnh bài làm và khung chỉ lỗi ({pageAnnotations.length} khung trên trang)
                </Text>

                {detail.pages.length > 1 ? (
                  <View style={styles.pagerRow}>
                    {detail.pages.map((pg, idx) => (
                      <Pressable
                        key={pg.pageId}
                        accessibilityRole="button"
                        accessibilityState={{ selected: idx === activePageIndex }}
                        onPress={() => {
                          setActivePageIndex(idx);
                          setSelectedAnnotation(null);
                        }}
                        style={[styles.pageChip, idx === activePageIndex && styles.pageChipActive]}
                      >
                        <Text style={[styles.pageChipText, idx === activePageIndex && styles.pageChipTextActive]}>
                          Trang {idx + 1}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <ProtectedAssessmentImage
                  path={`/student/assessments/results/${encodeURIComponent(detail.examSubmissionId)}/pages/${encodeURIComponent(activePage.pageId)}/image`}
                  widthPx={activePage.widthPx}
                  heightPx={activePage.heightPx}
                  annotations={pageAnnotations}
                  activeAnnotationId={selectedAnnotation?.annotationId}
                  onSelectAnnotation={setSelectedAnnotation}
                  accessibilityLabel={`Ảnh bài đã chấm trang ${activePageIndex + 1}`}
                />

                {selectedAnnotation ? (
                  <View style={styles.tooltipBox} accessibilityLiveRegion="polite">
                    <Text style={styles.tooltipTitle}>Giải thích tại vị trí đã khoanh:</Text>
                    <Text style={styles.tooltipBody}>{selectedAnnotation.commentText}</Text>
                  </View>
                ) : pageAnnotations.length > 0 ? (
                  <Text style={styles.mutedText}>Chạm vào khung màu đỏ trên ảnh để xem thầy cô ghi chú chỗ cần sửa.</Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.sectionCard}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Điểm từng câu</Text>
              {questionEntries.map((q, index) => (
                <View key={q.questionId || `${q.questionCode}-${index}`} style={styles.questionRow}>
                  <View style={styles.questionTop}>
                    <Text style={styles.questionCode}>{q.questionCode}</Text>
                    <Text style={styles.questionScore}>
                      {q.score ?? 0} / {q.maxScore} điểm
                    </Text>
                  </View>
                  {q.comment ? <Text style={styles.questionComment}>{q.comment}</Text> : null}
                </View>
              ))}
            </View>

            <View style={styles.sectionCard}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Yêu cầu xem lại điểm</Text>
              <View style={styles.pagerRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: recheckQuestionId === null }}
                  disabled={submittingRecheck}
                  onPress={() => setRecheckQuestionId(null)}
                  style={[styles.pageChip, recheckQuestionId === null && styles.pageChipActive]}
                >
                  <Text style={[styles.pageChipText, recheckQuestionId === null && styles.pageChipTextActive]}>Toàn bài</Text>
                </Pressable>
                {questionEntries.map(q =>
                  q.questionId ? (
                    <Pressable
                      key={q.questionId}
                      accessibilityRole="button"
                      accessibilityState={{ selected: recheckQuestionId === q.questionId }}
                      disabled={submittingRecheck}
                      onPress={() => setRecheckQuestionId(q.questionId!)}
                      style={[styles.pageChip, recheckQuestionId === q.questionId && styles.pageChipActive]}
                    >
                      <Text style={[styles.pageChipText, recheckQuestionId === q.questionId && styles.pageChipTextActive]}>
                        {q.questionCode}
                      </Text>
                    </Pressable>
                  ) : null,
                )}
              </View>

              <Text style={styles.inputLabel}>Lý do muốn giáo viên xem lại</Text>
              <TextInput
                accessibilityLabel="Lý do muốn giáo viên xem lại"
                editable={!submittingRecheck}
                value={recheckReason}
                onChangeText={setRecheckReason}
                multiline
                placeholder="Ví dụ: Em có viết bước tính phép nhân ở dòng dưới ạ"
                style={styles.textArea}
              />

              {recheckError ? <Text style={styles.errorText}>{recheckError}</Text> : null}
              {recheckNotice ? <Text style={styles.successText}>{recheckNotice}</Text> : null}
              {hasOpenRecheckForTarget ? (
                <Text style={styles.warnText}>Mục này đang có yêu cầu xem lại chờ thầy cô phản hồi.</Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Gửi yêu cầu xem lại"
                disabled={submittingRecheck || hasOpenRecheckForTarget}
                onPress={() => void handleSubmitRecheck()}
                style={[styles.primaryBtn, (submittingRecheck || hasOpenRecheckForTarget) && styles.disabledBtn]}
              >
                <Text style={styles.primaryBtnText}>
                  {submittingRecheck ? 'Đang gửi...' : 'Gửi yêu cầu xem lại'}
                </Text>
              </Pressable>

              {detail.rechecks.length > 0 ? (
                <View style={styles.recheckList}>
                  {detail.rechecks.map(rec => (
                    <View key={rec.recheckId} style={styles.recheckItem}>
                      <Text style={styles.recheckStatus}>
                        {recheckStatusLabel(rec.status, rec.beforeScore, rec.afterScore)}
                      </Text>
                      <Text style={styles.questionComment}>Nội dung: {rec.reason}</Text>
                      {rec.teacherResponse ? (
                        <Text style={styles.tooltipBody}>Phản hồi giáo viên: {rec.teacherResponse}</Text>
                      ) : null}
                      {rec.beforeScore !== null && rec.beforeScore !== undefined && rec.afterScore !== null && rec.afterScore !== undefined ? (
                        <Text style={styles.scoreDelta}>
                          Điểm: {rec.beforeScore} → {rec.afterScore}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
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
  summaryCard: { backgroundColor: COLORS.surface, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 18, gap: 8 },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  versionTag: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primaryDark },
  totalScoreText: { fontFamily: FONTS.black, fontSize: 30, color: COLORS.textPrimary, marginTop: 2 },
  generalComment: { fontFamily: FONTS.semiBold, fontSize: 14, color: COLORS.textSecondary, marginTop: 4 },
  sectionCard: { backgroundColor: COLORS.surface, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 16, gap: 12 },
  sectionTitle: { fontFamily: FONTS.extraBold, fontSize: 16, color: COLORS.textPrimary },
  pagerRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pageChip: { minHeight: 38, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: 'center' },
  pageChipActive: { backgroundColor: COLORS.primaryDark, borderColor: COLORS.primaryDark },
  pageChipText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.textPrimary },
  pageChipTextActive: { color: '#FFFFFF' },
  tooltipBox: { backgroundColor: COLORS.reviewLight, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.review },
  tooltipTitle: { fontFamily: FONTS.extraBold, fontSize: 13, color: COLORS.review },
  tooltipBody: { fontFamily: FONTS.semiBold, fontSize: 13, color: COLORS.textPrimary, marginTop: 2 },
  questionRow: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.border, gap: 4 },
  questionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  questionCode: { fontFamily: FONTS.extraBold, fontSize: 14, color: COLORS.textPrimary },
  questionScore: { fontFamily: FONTS.extraBold, fontSize: 14, color: COLORS.primaryDark },
  questionComment: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSecondary },
  inputLabel: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.textPrimary },
  textArea: {
    minHeight: 88,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    backgroundColor: '#FFFFFF',
    fontFamily: FONTS.regular,
    fontSize: 14,
    color: COLORS.textPrimary,
    textAlignVertical: 'top',
  },
  primaryBtn: { minHeight: 46, borderRadius: 14, backgroundColor: COLORS.primaryDark, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  disabledBtn: { backgroundColor: '#CBD5E1' },
  primaryBtnText: { fontFamily: FONTS.extraBold, fontSize: 14, color: '#FFFFFF' },
  errorText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.errorText },
  successText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.success },
  warnText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.warning },
  mutedText: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSecondary },
  recheckList: { gap: 10, marginTop: 6 },
  recheckItem: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: COLORS.border, gap: 4 },
  recheckStatus: { fontFamily: FONTS.extraBold, fontSize: 12, color: COLORS.review },
  scoreDelta: { fontFamily: FONTS.extraBold, fontSize: 13, color: COLORS.success },
});
