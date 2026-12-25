import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS } from '../../constants/theme';
import { StudentPageHeader } from '../../components/ui/StudentPageHeader';
import { RecoveryNotice } from '../../components/ui/RecoveryNotice';
import {
  extractExamApiError,
  studentExamApi,
  type PublishedResultSummary,
  type TimedHomeworkSummary,
} from '../../services/api/studentExamApi';

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Không giới hạn';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function attemptStatusLabel(status: string): string {
  switch (status) {
    case 'NOT_STARTED':
      return 'Chưa bắt đầu';
    case 'IN_PROGRESS':
      return 'Đang làm bài';
    case 'UPLOAD_WINDOW':
      return 'Đang nộp ảnh';
    case 'SUBMITTED':
      return 'Đã nộp bài';
    case 'EXPIRED':
      return 'Đã hết giờ';
    default:
      return status;
  }
}

export default function StudentAssessmentsScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<'timed' | 'results'>('timed');
  const [timedList, setTimedList] = useState<TimedHomeworkSummary[]>([]);
  const [resultsList, setResultsList] = useState<PublishedResultSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg(null);
    try {
      const [timed, results] = await Promise.all([
        studentExamApi.listTimedHomeworks(),
        studentExamApi.listPublishedResults(),
      ]);
      setTimedList(timed);
      setResultsList(results);
    } catch (error) {
      setErrorMsg(extractExamApiError(error, 'Chưa tải được danh sách bài kiểm tra và bài giao.').message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void loadData(true)} />}
      >
        <StudentPageHeader
          compact
          title="Kiểm tra & Bài có giờ"
          backLabel="Quay lại trang chủ"
          onBack={() => router.replace('/(tabs)' as never)}
        />

        <View style={styles.segmentRow} accessibilityRole="tablist">
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'timed' }}
            accessibilityLabel={`Bài giao có giờ (${timedList.length})`}
            onPress={() => setTab('timed')}
            style={[styles.segmentBtn, tab === 'timed' && styles.segmentBtnActive]}
          >
            <Ionicons name="timer-outline" size={18} color={tab === 'timed' ? '#FFFFFF' : COLORS.primaryDark} accessible={false} />
            <Text style={[styles.segmentText, tab === 'timed' && styles.segmentTextActive]}>
              Bài giao có giờ ({timedList.length})
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'results' }}
            accessibilityLabel={`Bài đã chấm (${resultsList.length})`}
            onPress={() => setTab('results')}
            style={[styles.segmentBtn, tab === 'results' && styles.segmentBtnActive]}
          >
            <Ionicons name="document-text-outline" size={18} color={tab === 'results' ? '#FFFFFF' : COLORS.primaryDark} accessible={false} />
            <Text style={[styles.segmentText, tab === 'results' && styles.segmentTextActive]}>
              Bài đã chấm ({resultsList.length})
            </Text>
          </Pressable>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={COLORS.primaryDark} />
            <Text style={styles.mutedText}>Đang tải danh sách bài của em...</Text>
          </View>
        ) : errorMsg ? (
          <RecoveryNotice
            title="Chưa tải được dữ liệu"
            message={errorMsg}
            actions={[{ label: 'Thử lại', onPress: () => void loadData(false) }]}
          />
        ) : tab === 'timed' ? (
          timedList.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="calendar-outline" size={32} color={COLORS.primaryDark} accessible={false} />
              <Text style={styles.emptyTitle}>Chưa có bài giao có giờ</Text>
              <Text style={styles.mutedText}>Khi thầy cô giao bài làm có thời gian, em sẽ thấy lịch làm bài tại đây.</Text>
            </View>
          ) : (
            <View style={styles.list}>
              {timedList.map(item => {
                const isSubmitted = item.attemptStatus === 'SUBMITTED';
                const inProgress = item.attemptStatus === 'IN_PROGRESS' || item.attemptStatus === 'UPLOAD_WINDOW';
                const canEnter = item.canStart || inProgress || isSubmitted;
                return (
                  <View key={item.examPeriodId} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <View style={styles.flex1}>
                        <Text style={styles.cardTitle}>{item.title}</Text>
                        <Text style={styles.classLabel}>{item.className}</Text>
                      </View>
                      <View style={[styles.statusBadge, isSubmitted && styles.statusDone]}>
                        <Text style={[styles.statusText, isSubmitted && styles.statusDoneText]}>
                          {attemptStatusLabel(item.attemptStatus)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.metaList}>
                      <Text style={styles.metaLine}>Thời lượng làm bài: {item.durationMinutes} phút (+{item.uploadGraceMinutes} phút nộp ảnh)</Text>
                      <Text style={styles.metaLine}>Mở từ {formatDateTime(item.workOpensAt)} đến {formatDateTime(item.workClosesAt)}</Text>
                      {item.lockTutorDuringWork ? (
                        <Text style={styles.lockHint}>Tạm khóa hỏi AI trong lúc làm bài</Text>
                      ) : null}
                      {item.receiptCode ? (
                        <Text style={styles.receiptText}>Mã biên nhận: {item.receiptCode}</Text>
                      ) : null}
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${isSubmitted ? 'Xem biên nhận' : inProgress ? 'Tiếp tục làm' : 'Bắt đầu làm'} ${item.title}`}
                      disabled={!canEnter}
                      onPress={() => router.push(`/assessments/timed/${encodeURIComponent(item.examPeriodId)}` as never)}
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        !canEnter && styles.disabledBtn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>
                        {isSubmitted ? 'Xem bài đã nộp' : inProgress ? 'Tiếp tục làm bài' : item.canStart ? 'Bắt đầu làm bài' : 'Chưa tới giờ mở'}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )
        ) : resultsList.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="checkmark-done-circle-outline" size={32} color={COLORS.primaryDark} accessible={false} />
            <Text style={styles.emptyTitle}>Chưa có bài đã chấm</Text>
            <Text style={styles.mutedText}>Khi giáo viên trả bài kiểm tra hoặc bài tập có giờ, kết quả sẽ hiển thị ở đây.</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {resultsList.map(res => (
              <View key={res.examSubmissionId} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.flex1}>
                    <Text style={styles.cardTitle}>{res.title}</Text>
                    <Text style={styles.classLabel}>
                      {res.sourceChannel === 'STUDENT_TIMED_UPLOAD' ? 'Bài giao có giờ' : 'Bài kiểm tra trên giấy'}
                      {res.publishedVersionNumber ? ` · Lần trả v${res.publishedVersionNumber}` : ''}
                    </Text>
                  </View>
                  <View style={styles.scorePill}>
                    <Text style={styles.scorePillText}>
                      {res.totalScore ?? 0} / {res.maxScore ?? 0}
                    </Text>
                  </View>
                </View>

                {res.openRecheckCount > 0 ? (
                  <Text style={styles.recheckOpenText}>Đang chờ xem lại điểm ({res.openRecheckCount} yêu cầu)</Text>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xem chi tiết điểm bài ${res.title}`}
                  onPress={() => router.push(`/assessments/results/${encodeURIComponent(res.examSubmissionId)}` as never)}
                  style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.primaryBtnText}>Xem bài chấm & khung lỗi</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  container: { padding: 16, paddingBottom: 40, maxWidth: 880, width: '100%', alignSelf: 'center', gap: 16 },
  segmentRow: { flexDirection: 'row', gap: 10 },
  segmentBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },
  segmentBtnActive: { backgroundColor: COLORS.primaryDark, borderColor: COLORS.primaryDark },
  segmentText: { fontFamily: FONTS.bold, fontSize: 13, color: COLORS.primaryDark },
  segmentTextActive: { color: '#FFFFFF' },
  centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontFamily: FONTS.extraBold, fontSize: 16, color: COLORS.textPrimary },
  mutedText: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },
  list: { gap: 12 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  flex1: { flex: 1, minWidth: 0 },
  cardTitle: { fontFamily: FONTS.extraBold, fontSize: 16, color: COLORS.textPrimary },
  classLabel: { fontFamily: FONTS.semiBold, fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  statusBadge: { backgroundColor: COLORS.primaryLight, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.primaryDark },
  statusDone: { backgroundColor: COLORS.successLight },
  statusDoneText: { color: COLORS.success },
  scorePill: { backgroundColor: COLORS.finalResultBg, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: COLORS.finalResultBorder },
  scorePillText: { fontFamily: FONTS.extraBold, fontSize: 15, color: COLORS.finalResultText },
  metaList: { gap: 4 },
  metaLine: { fontFamily: FONTS.regular, fontSize: 13, color: COLORS.textSecondary },
  lockHint: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.warning },
  receiptText: { fontFamily: FONTS.extraBold, fontSize: 13, color: COLORS.success },
  recheckOpenText: { fontFamily: FONTS.bold, fontSize: 12, color: COLORS.review },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  disabledBtn: { backgroundColor: '#CBD5E1' },
  primaryBtnText: { fontFamily: FONTS.extraBold, fontSize: 14, color: '#FFFFFF' },
  pressed: { opacity: 0.8 },
});
