import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Box,
  Typography,
  Grid,
  Card,
  CardContent,
  Button,
  List,
  ListItem,
  ListItemButton,
  Paper,
  Skeleton,
  Chip,
  Alert,
  LinearProgress,
} from '@mui/material';
import {
  AssignmentTurnedIn,
  PendingActions,
  FactCheck,
  ChevronRight,
  AddCircleOutlined,
  School,
  ArrowForward,
  SendOutlined,
  LibraryBooksOutlined,
  PeopleAltOutlined,
  QuizOutlined,
  ShowChartOutlined,
} from '@mui/icons-material';
import { Link, useNavigate } from 'react-router-dom';
import { AppTeacherService } from '../services/api/ServiceLocator';
import { examApi, type ExamPeriodSummary } from '../services/api/examApi';
import type { Batch, ReviewQueueItem } from '../types';
import { useAuth } from '../components/layout/AuthContext';
import { StatusChip } from '../components/common/StatusChip';
import { StatCard } from '../components/common/StatCard';
import { EmptyState } from '../components/common/EmptyState';

const WEEKDAY_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

const COMMON_ERROR_RULES = [
  { key: 'forget_borrow', label: 'Quên mượn khi trừ', color: '#F59E0B', pattern: /mượn|borrow/i },
  { key: 'forget_carry', label: 'Quên nhớ khi cộng', color: '#432ED5', pattern: /nhớ|carry/i },
  { key: 'misaligned', label: 'Viết lệch cột', color: '#3B82F6', pattern: /lệch|align|column/i },
  { key: 'wrong_digit', label: 'Sai chữ số', color: '#EC4899', pattern: /chữ số|digit|sai số|nhận diện/i },
] as const;

function vnDateKey(value: Date | string): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function vnWeekdayIndex(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return -1;
  const jsDay = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (jsDay + 6) % 7;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [activityWindow, setActivityWindow] = useState<'today' | '7d' | '30d'>('7d');
  const [referenceNowMs] = useState(() => Date.now());

  const { data: stats, isLoading: statsLoading, refetch } = useQuery({
    queryKey: ['teacher-dashboard'],
    queryFn: () => AppTeacherService.getDashboard(),
  });
  const { data: classes = [], isLoading: classesLoading, isError: classesError, refetch: refetchClasses } = useQuery({
    queryKey: ['teacher-classes'],
    queryFn: () => AppTeacherService.getClasses(),
  });
  const { data: allBatches = [] } = useQuery({
    queryKey: ['teacher-batches'],
    queryFn: () => AppTeacherService.getBatches().catch(() => [] as Batch[]),
  });
  const { data: examPeriods = [] } = useQuery({
    queryKey: ['teacher-assessments'],
    queryFn: () => examApi.listPeriods().catch(() => [] as ExamPeriodSummary[]),
  });

  const batchList = useMemo<Batch[]>(() => {
    const merged = new Map<string, Batch>();
    for (const batch of [...allBatches, ...(stats?.recentBatches ?? [])]) {
      const id = batch.id || batch.batchId;
      if (id && !merged.has(id)) merged.set(id, batch);
    }
    return Array.from(merged.values());
  }, [allBatches, stats?.recentBatches]);

  const recentBatchIds = useMemo(
    () => batchList.slice(0, 8).map((batch) => batch.id || batch.batchId || '').filter(Boolean),
    [batchList],
  );

  const { data: reviewItems = [] } = useQuery({
    queryKey: ['teacher-dashboard-review-items', recentBatchIds.join(',')],
    enabled: recentBatchIds.length > 0,
    queryFn: async () => {
      const settled = await Promise.allSettled(
        recentBatchIds.map((batchId) => AppTeacherService.getReviewQueue(batchId)),
      );
      return settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : [] as ReviewQueueItem[]));
    },
  });

  const totalCount = stats?.totalToday || 0;
  const completedCount = stats?.completed || 0;

  const activityData = useMemo(() => {
    const counts = Array(7).fill(0) as number[];
    const todayKey = vnDateKey(new Date(referenceNowMs));
    const todayWeekday = vnWeekdayIndex(todayKey);
    const windowDays = activityWindow === 'today' ? 1 : activityWindow === '7d' ? 7 : 30;
    const cutoffKey = vnDateKey(new Date(referenceNowMs - (windowDays - 1) * 86_400_000));

    for (const batch of batchList) {
      if (!batch.createdAt) continue;
      const dateKey = vnDateKey(batch.createdAt);
      if (!dateKey || dateKey < cutoffKey || dateKey > todayKey) continue;
      const weekday = vnWeekdayIndex(dateKey);
      if (weekday < 0) continue;
      counts[weekday] += batch.totalImages ?? batch.totalCount ?? batch.processedCount ?? 0;
    }

    if (activityWindow === 'today' && todayWeekday >= 0 && counts[todayWeekday] === 0 && totalCount > 0) {
      counts[todayWeekday] = totalCount;
    }

    const sum = counts.reduce((acc, value) => acc + value, 0);
    const max = Math.max(1, ...counts);
    return { counts, sum, max, todayWeekday };
  }, [activityWindow, batchList, referenceNowMs, totalCount]);

  const errorStats = useMemo(() => {
    const counts = new Map<string, number>(COMMON_ERROR_RULES.map((rule) => [rule.key, 0]));
    for (const item of reviewItems) {
      const text = [
        item.evidence?.rule,
        item.evidence?.position,
        ...(item.evidence?.items?.map((entry) => [entry.description, entry.placeValue].filter(Boolean).join(' ')) ?? []),
      ]
        .filter(Boolean)
        .join(' ');
      if (!text) continue;
      for (const rule of COMMON_ERROR_RULES) {
        if (rule.pattern.test(text)) {
          counts.set(rule.key, (counts.get(rule.key) || 0) + 1);
          break;
        }
      }
    }
    const total = Array.from(counts.values()).reduce((sum, value) => sum + value, 0);
    const max = Math.max(1, ...Array.from(counts.values()));
    return { counts, total, max };
  }, [reviewItems]);

  const loading = statsLoading || classesLoading;
  const displayName = user?.firstName
    ? `${user.lastName || ''} ${user.firstName}`.trim()
    : (user?.displayName || user?.name || 'Giáo viên');

  if (loading) {
    return (
      <Box role="status" aria-label="Đang tải tổng quan" aria-busy="true">
        <Skeleton variant="rectangular" height={180} sx={{ borderRadius: 4, mb: 3 }} />
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {[1, 2, 3, 4].map((i) => (
            <Grid size={{ xs: 6, lg: 3 }} key={i}>
              <Skeleton variant="rectangular" height={128} sx={{ borderRadius: 3.5 }} />
            </Grid>
          ))}
        </Grid>
        <Skeleton variant="rectangular" height={260} sx={{ borderRadius: 3.5 }} />
      </Box>
    );
  }

  const reviewCount = stats?.reviewRequired || 0;
  const recentReviewBatch = stats?.recentBatches.find((batch) => (batch.pendingReviewCount ?? batch.reviewRequiredCount) > 0);
  const reviewBatchId = stats?.nextReviewBatchId || recentReviewBatch?.batchId || recentReviewBatch?.id;
  const totalStudents = classes.reduce((sum, c) => sum + (c.studentCount || 0), 0);

  const quickStartSteps = [
    { num: 1, title: 'Tạo lớp học', desc: 'Đặt tên lớp, chọn khối và năm học.', done: classes.length > 0, cta: 'Mở lớp học', path: '/classes' },
    { num: 2, title: 'Giao bài / Kiểm tra', desc: 'Tải đề chuẩn hoặc mở bài làm có giờ.', done: examPeriods.length > 0, cta: 'Tạo ngay', path: '/assessments/create' },
    { num: 3, title: 'Tạo đợt chấm bài', desc: 'Chụp vở học sinh cả lớp để hệ thống phân tích.', done: batchList.length > 0, cta: 'Tạo đợt chấm', path: '/batches/create' },
    { num: 4, title: 'Xem kết quả', desc: 'Duyệt bài và theo dõi tiến bộ từng em.', done: completedCount > 0, cta: 'Xem đợt chấm', path: '/batches' },
  ];
  const completedSteps = quickStartSteps.filter((s) => s.done).length;

  return (
    <Box>
      {/* Hero Banner matching reference layout */}
      <Box component="header" className="teacher-dashboard-welcome">
        <Box sx={{ minWidth: 0, position: 'relative', zIndex: 1 }}>
          <Chip
            label="• Không gian làm việc của giáo viên"
            size="small"
            sx={{
              bgcolor: 'rgba(250, 204, 21, 0.16)',
              color: '#FDE047',
              fontWeight: 700,
              mb: 1.5,
              border: '1px solid rgba(250, 204, 21, 0.28)',
            }}
          />
          <Typography
            variant="h2"
            component="h1"
            sx={{ fontSize: { xs: '1.5rem', sm: '1.95rem' }, fontWeight: 900, color: '#FFFFFF', overflowWrap: 'anywhere' }}
          >
            Xin chào, {displayName}
          </Typography>
          <Typography variant="body2" sx={{ mt: 0.75, color: '#E0E7FF', maxWidth: 660 }}>
            Cùng bắt đầu buổi dạy Toán hôm nay — khi học sinh làm bài, những bài cần thầy cô xem lại, tiến độ và các lỗi thường gặp sẽ tự hiện ở đây.
          </Typography>
          <Box className="teacher-page-actions" sx={{ mt: 2.25 }}>
            <Button
              component={Link}
              to="/assessments/create"
              variant="contained"
              startIcon={<AddCircleOutlined />}
              sx={{
                bgcolor: '#FACC15',
                color: '#1D194D',
                borderRadius: '10px',
                fontWeight: 800,
                '&:hover': { bgcolor: '#EAB308' },
              }}
            >
              Giao bài mới
            </Button>
            <Button
              component={Link}
              to="/batches/create"
              variant="outlined"
              sx={{
                borderRadius: '10px',
                borderColor: 'rgba(255,255,255,0.28)',
                color: '#FFFFFF',
                bgcolor: 'rgba(255,255,255,0.1)',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.18)', borderColor: '#FFFFFF' },
              }}
            >
              Tạo đợt chấm mới
            </Button>
            <Button
              component={Link}
              to="/assignments/create"
              variant="outlined"
              sx={{
                borderRadius: '10px',
                borderColor: 'rgba(255,255,255,0.24)',
                color: '#FFFFFF',
                bgcolor: 'rgba(255,255,255,0.06)',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.15)', borderColor: '#FFFFFF' },
              }}
            >
              Tạo bài tập
            </Button>
          </Box>
        </Box>

        <Box
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: { xs: 56, sm: 86 },
            height: { xs: 56, sm: 86 },
            borderRadius: { xs: '14px', sm: '20px' },
            bgcolor: 'rgba(255, 255, 255, 0.14)',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            justifySelf: { xs: 'end', sm: 'auto' },
          }}
        >
          <Box component="img" src="/ui/robot-mascot.webp" alt="" width={68} height={68} className="teacher-dashboard-star" />
        </Box>
      </Box>

      {!stats && (
        <Alert
          severity="warning"
          sx={{ mb: 2.5 }}
          action={<Button size="small" onClick={() => void refetch()}>Thử lại</Button>}
        >
          Chưa tải được thống kê tổng quan. Bạn vẫn có thể mở Lớp học, Bài tập và Đợt chấm từ thanh điều hướng.
        </Alert>
      )}

      {reviewCount > 0 && (
        <Paper
          component="section"
          aria-labelledby="dashboard-review-title"
          variant="outlined"
          className="teacher-dashboard-review"
          sx={{ borderColor: '#FCD34D', bgcolor: '#FFFBEB', borderRadius: '14px' }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
            <Box sx={{ p: 1, borderRadius: '10px', bgcolor: '#FEF3C7', color: '#B45309', display: 'flex' }}>
              <PendingActions fontSize="small" />
            </Box>
            <Box>
              <Typography component="h2" id="dashboard-review-title" variant="subtitle1" sx={{ color: '#17163B', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
                <span className="teacher-live-dot" aria-hidden="true" />
                Có {reviewCount} bài làm chờ giáo viên duyệt
              </Typography>
              <Typography variant="body2" sx={{ color: '#78350F' }}>
                Xem bài làm và chốt điểm khi đã kiểm tra.
              </Typography>
            </Box>
          </Box>
          <Button
            component={Link}
            to={reviewBatchId ? `/batches/${encodeURIComponent(reviewBatchId)}/review` : '/batches'}
            variant="contained"
            endIcon={<ArrowForward />}
            sx={{ borderRadius: '10px' }}
          >
            {reviewBatchId ? 'Xử lý ngay' : 'Xem các đợt chấm'}
          </Button>
        </Paper>
      )}

      {/* 4 KPI Cards with bottom colored accent strip */}
      <Grid container spacing={2} className="dashboard-metrics" sx={{ mb: 3 }}>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title="Lớp & Học sinh"
            value={!classesError ? classes.length : null}
            description={!classesError ? `${totalStudents} học sinh trong lớp` : 'Chưa tải được dữ liệu'}
            icon={<School fontSize="small" />}
            tone="#DCFCE7"
            color="#10B981"
            path="/classes"
          />
        </Grid>

        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title="Bài chờ xem lại"
            value={stats ? reviewCount : null}
            description={!stats ? 'Chưa tải được dữ liệu' : reviewCount > 0 ? 'Đang chờ giáo viên chốt' : 'Không có bài cần xem lại'}
            icon={<PendingActions fontSize="small" />}
            tone="#FEF3C7"
            color="#F59E0B"
            path="/batches"
          />
        </Grid>

        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title="Tổng bài hôm nay"
            value={stats ? totalCount : null}
            description={stats ? 'Đã tiếp nhận trong ngày' : 'Chưa tải được dữ liệu'}
            icon={<SendOutlined fontSize="small" />}
            tone="#DBEAFE"
            color="#3B82F6"
            path="/batches"
          />
        </Grid>

        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title="Đã chốt điểm"
            value={stats ? completedCount : null}
            description={stats ? 'Giáo viên đã xác nhận điểm' : 'Chưa tải được dữ liệu'}
            icon={<FactCheck fontSize="small" />}
            tone="#FCE7F3"
            color="#EC4899"
            path="/batches"
          />
        </Grid>
      </Grid>

      {/* Asymmetric 2-Column Workspace Grid matching Image 2 */}
      <Box className="dashboard-columns">
        {/* Left Main Column (~64%) */}
        <Box sx={{ display: 'grid', gap: 2.5, alignContent: 'start' }}>
          {/* Card 1: Bắt đầu nhanh */}
          <Card sx={{ borderRadius: '16px', border: '1px solid #E5E7EB' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                <Box>
                  <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#17163B' }}>
                    Bắt đầu nhanh
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B' }}>
                    Hoàn thành 4 bước để lớp học của thầy cô sẵn sàng
                  </Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 140 }}>
                  <Typography variant="caption" sx={{ fontWeight: 800, color: '#432ED5' }}>
                    {completedSteps} / 4 bước
                  </Typography>
                  <LinearProgress
                    variant="determinate"
                    value={(completedSteps / 4) * 100}
                    sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: '#EDE9FE' }}
                  />
                </Box>
              </Box>

              <Grid container spacing={1.5}>
                {quickStartSteps.map((step) => (
                  <Grid key={step.num} size={{ xs: 12, sm: 6 }}>
                    <Box
                      sx={{
                        p: 1.75,
                        height: '100%',
                        borderRadius: '12px',
                        border: !step.done && step.num === 1 ? '1.5px solid #432ED5' : '1px solid #E5E7EB',
                        bgcolor: step.done ? '#F8FAFC' : '#FFFFFF',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 1.25,
                      }}
                    >
                      <Box>
                        <Box
                          sx={{
                            width: 24,
                            height: 24,
                            borderRadius: '50%',
                            bgcolor: step.done ? '#10B981' : '#EDE9FE',
                            color: step.done ? '#FFFFFF' : '#432ED5',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            mb: 1,
                          }}
                        >
                          {step.num}
                        </Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#17163B' }}>
                          {step.title}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748B', display: 'block', mt: 0.25 }}>
                          {step.desc}
                        </Typography>
                      </Box>
                      {!step.done && step.num === 1 ? (
                        <Button
                          size="small"
                          variant="contained"
                          endIcon={<ArrowForward fontSize="small" />}
                          onClick={() => navigate(step.path)}
                          sx={{ alignSelf: 'flex-start', borderRadius: '8px' }}
                        >
                          {step.cta}
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          variant="text"
                          onClick={() => navigate(step.path)}
                          sx={{ alignSelf: 'flex-start', px: 0, fontWeight: 700, minHeight: 28 }}
                        >
                          {step.done ? 'Đã sẵn sàng · Mở' : step.cta}
                        </Button>
                      )}
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </CardContent>
          </Card>

          {/* Card 2: Hàng đợi duyệt bài / Đợt chấm gần đây */}
          <Card sx={{ borderRadius: '16px', overflow: 'hidden', border: '1px solid #E5E7EB' }}>
            <Box sx={{ px: 2.5, py: 2, borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Box>
                <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#17163B' }}>
                  Hàng đợi duyệt bài
                </Typography>
                <Typography variant="caption" sx={{ color: '#64748B' }}>
                  Đợt chấm gần đây và các bài hệ thống cần giáo viên quyết định
                </Typography>
              </Box>
              <Button
                variant="text"
                size="small"
                endIcon={<ChevronRight />}
                onClick={() => navigate('/batches')}
                sx={{ fontWeight: 700, color: '#432ED5' }}
              >
                Xem tất cả đợt chấm
              </Button>
            </Box>

            {!stats?.recentBatches || stats.recentBatches.length === 0 ? (
              <Box sx={{ py: 3, px: 2 }}>
                <EmptyState
                  title={stats ? 'Chưa có bài cần xem lại' : 'Chưa tải được danh sách đợt chấm'}
                  description={
                    stats
                      ? 'Bài có chữ số khó đọc, ảnh kém chất lượng, ngoài phạm vi hoặc học sinh yêu cầu xem lại sẽ hiện ở đây.'
                      : 'Vui lòng kiểm tra lại kết nối mạng hoặc làm mới trang.'
                  }
                  actionText={stats ? 'Tạo đợt chấm bài' : undefined}
                  onAction={stats ? () => navigate('/batches/create') : undefined}
                  icon={<AssignmentTurnedIn sx={{ fontSize: 34, color: '#432ED5' }} />}
                />
              </Box>
            ) : (
              <List sx={{ p: 0 }}>
                {stats.recentBatches.map((batch, index) => (
                  <ListItem
                    key={batch.id || batch.batchId || index}
                    divider={index !== stats.recentBatches.length - 1}
                    disablePadding
                  >
                    <ListItemButton
                      component={Link}
                      to={`/batches/${encodeURIComponent(batch.id || batch.batchId || '')}`}
                      sx={{
                        py: 1.75,
                        px: 2.5,
                        gap: 1,
                        flexWrap: 'wrap',
                        minWidth: 0,
                        '&:hover': { bgcolor: '#F8FAFC' },
                        '&.Mui-focusVisible': { outline: '2px solid #432ED5', outlineOffset: -2 },
                      }}
                    >
                      <Box sx={{ flex: '1 1 180px', minWidth: 0 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1.25, mb: 0.25 }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#17163B', fontSize: '0.9375rem', overflowWrap: 'anywhere' }}>
                            {batch.className ? `Lớp ${batch.className}` : 'Lớp học'} — {batch.assignmentTitle || 'Bài tập Toán'}
                          </Typography>
                          <StatusChip status={batch.status} />
                        </Box>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          {batch.createdAt
                            ? new Date(batch.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
                            : 'Hôm nay'}
                        </Typography>
                      </Box>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', minWidth: 0 }}>
                        <Chip
                          label={`${batch.totalImages ?? batch.totalCount ?? 0} bài`}
                          size="small"
                          variant="outlined"
                          sx={{ borderColor: '#CBD5E1', color: '#475569', fontWeight: 700 }}
                        />
                        <Chip
                          label={`${batch.processedCount ?? 0} đã xử lý`}
                          size="small"
                          sx={{ bgcolor: '#ECFDF5', color: '#059669', fontWeight: 800, border: '1px solid #A7F3D0' }}
                        />
                        {(batch.pendingReviewCount ?? batch.reviewRequiredCount) > 0 && (
                          <Chip
                            label={`${batch.pendingReviewCount ?? batch.reviewRequiredCount} cần xem`}
                            size="small"
                            sx={{ bgcolor: '#FEF2F2', color: '#DC2626', fontWeight: 800, border: '1px solid #FECACA' }}
                          />
                        )}
                        <ChevronRight sx={{ color: '#94A3B8', ml: 0.5 }} />
                      </Box>
                    </ListItemButton>
                  </ListItem>
                ))}
              </List>
            )}
          </Card>

          {/* Card 3: Hoạt động học tập */}
          <Card sx={{ borderRadius: '16px', border: '1px solid #E5E7EB' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                <Box>
                  <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#17163B' }}>
                    Hoạt động học tập
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B' }}>
                    Số bài tiếp nhận theo thứ trong tuần ({activityData.sum} bài)
                  </Typography>
                </Box>
                <Box sx={{ display: 'inline-flex', bgcolor: '#F1F5F9', p: 0.35, borderRadius: '10px', gap: 0.25 }}>
                  {[
                    { key: 'today', label: 'Hôm nay' },
                    { key: '7d', label: '7 ngày' },
                    { key: '30d', label: '30 ngày' },
                  ].map((opt) => (
                    <Button
                      key={opt.key}
                      size="small"
                      onClick={() => setActivityWindow(opt.key as 'today' | '7d' | '30d')}
                      sx={{
                        minHeight: 28,
                        px: 1.25,
                        borderRadius: '8px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        bgcolor: activityWindow === opt.key ? '#FFFFFF' : 'transparent',
                        color: activityWindow === opt.key ? '#17163B' : '#64748B',
                      }}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </Box>
              </Box>
              {activityData.sum === 0 ? (
                <>
                  <Box
                    sx={{
                      py: 4,
                      px: 2,
                      borderRadius: '12px',
                      border: '1px dashed #E2E8F0',
                      bgcolor: '#F8FAFC',
                      textAlign: 'center',
                    }}
                  >
                    <ShowChartOutlined sx={{ fontSize: 28, color: '#94A3B8', mb: 0.5 }} />
                    <Typography variant="body2" sx={{ color: '#64748B', fontWeight: 600 }}>
                      Chưa có hoạt động trong khoảng thời gian này. Biểu đồ sẽ hiện khi học sinh bắt đầu nộp bài.
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', px: 2, mt: 1.5, color: '#94A3B8', fontSize: '0.75rem', fontWeight: 700 }}>
                    {WEEKDAY_LABELS.map((d) => <span key={d}>{d}</span>)}
                  </Box>
                </>
              ) : (
                <Box
                  aria-label="Biểu đồ hoạt động học tập theo ngày trong tuần"
                  sx={{
                    px: 1.5,
                    pt: 2.5,
                    pb: 1.5,
                    borderRadius: '12px',
                    border: '1px solid #EEF2FF',
                    bgcolor: '#F8FAFC',
                  }}
                >
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      gap: 1.25,
                      alignItems: 'end',
                      height: 148,
                    }}
                  >
                    {WEEKDAY_LABELS.map((label, idx) => {
                      const count = activityData.counts[idx];
                      const heightPct = count > 0 ? Math.max(14, Math.round((count / activityData.max) * 100)) : 6;
                      const isToday = idx === activityData.todayWeekday;
                      return (
                        <Box
                          key={label}
                          title={`${label}: ${count} bài`}
                          sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end', gap: 0.75 }}
                        >
                          <Typography variant="caption" sx={{ fontWeight: 800, color: count > 0 ? '#17163B' : 'transparent', fontSize: '0.75rem' }}>
                            {count}
                          </Typography>
                          <Box
                            className={count > 0 ? 'teacher-activity-bar' : undefined}
                            sx={{
                              width: '100%',
                              maxWidth: 34,
                              height: `${heightPct}%`,
                              borderRadius: '8px 8px 4px 4px',
                              bgcolor: count === 0 ? '#E2E8F0' : isToday ? '#432ED5' : '#818CF8',
                              animationDelay: `${idx * 45}ms`,
                            }}
                          />
                        </Box>
                      );
                    })}
                  </Box>
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      gap: 1.25,
                      mt: 1.25,
                      textAlign: 'center',
                    }}
                  >
                    {WEEKDAY_LABELS.map((label, idx) => (
                      <Typography
                        key={label}
                        variant="caption"
                        sx={{
                          fontWeight: idx === activityData.todayWeekday ? 800 : 700,
                          color: idx === activityData.todayWeekday ? '#432ED5' : '#64748B',
                        }}
                      >
                        {label}
                      </Typography>
                    ))}
                  </Box>
                </Box>
              )}
            </CardContent>
          </Card>

          {/* Card 4: Lỗi thường gặp */}
          <Card sx={{ borderRadius: '16px', border: '1px solid #E5E7EB' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1, mb: 2 }}>
                <Box>
                  <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#17163B' }}>
                    Lỗi thường gặp
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#64748B', display: 'block' }}>
                    Lỗi sớm nhất do bộ quy tắc xác định
                  </Typography>
                </Box>
                {errorStats.total > 0 && (
                  <Chip
                    label={`${errorStats.total} lỗi phát hiện`}
                    size="small"
                    sx={{ bgcolor: '#FEF3C7', color: '#B45309', fontWeight: 800 }}
                  />
                )}
              </Box>
              <Box sx={{ display: 'grid', gap: 1.25 }}>
                {COMMON_ERROR_RULES.map((rule) => {
                  const count = errorStats.counts.get(rule.key) || 0;
                  const pct = errorStats.total > 0 ? Math.round((count / errorStats.max) * 100) : 0;
                  return (
                    <Box key={rule.key} sx={{ display: 'grid', gridTemplateColumns: '150px 1fr 48px', alignItems: 'center', gap: 1.5 }}>
                      <Typography variant="caption" sx={{ fontWeight: 600, color: '#334155' }}>{rule.label}</Typography>
                      <LinearProgress
                        variant="determinate"
                        value={pct}
                        sx={{
                          height: 7,
                          borderRadius: 4,
                          bgcolor: '#F1F5F9',
                          '& .MuiLinearProgress-bar': { borderRadius: 4, bgcolor: rule.color },
                        }}
                      />
                      <Typography variant="caption" sx={{ color: count > 0 ? '#17163B' : '#94A3B8', fontWeight: count > 0 ? 800 : 500, textAlign: 'right' }}>
                        {count > 0 ? `${count} bài` : '—'}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
              <Typography variant="caption" sx={{ color: '#94A3B8', display: 'block', mt: 1.5 }}>
                {errorStats.total > 0
                  ? 'Tổng hợp từ các bài làm đã phân tích gần đây.'
                  : 'Tỉ lệ từng loại lỗi sẽ hiện khi có bài được phân tích.'}
              </Typography>
            </CardContent>
          </Card>
        </Box>

        {/* Right Side Column (~36%) */}
        <Box sx={{ display: 'grid', gap: 2.5, alignContent: 'start' }}>
          {/* Shortcuts Card */}
          <Card sx={{ borderRadius: '16px', border: '1px solid #E5E7EB' }}>
            <CardContent sx={{ p: 2.5, display: 'grid', gap: 1.25 }}>
              <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#17163B', mb: 0.5 }}>
                Lối tắt
              </Typography>
              {[
                { label: 'Tạo lớp học', icon: <AddCircleOutlined fontSize="small" />, bg: '#EDE9FE', color: '#432ED5', path: '/classes' },
                { label: 'Giao bài / Kiểm tra có giờ', icon: <QuizOutlined fontSize="small" />, bg: '#FEF3C7', color: '#B45309', path: '/assessments/create' },
                { label: 'Tạo bài tập ô ly', icon: <LibraryBooksOutlined fontSize="small" />, bg: '#DBEAFE', color: '#1D4ED8', path: '/assignments/create' },
                { label: 'Tải ảnh bài làm cả lớp', icon: <PeopleAltOutlined fontSize="small" />, bg: '#DCFCE7', color: '#047857', path: '/batches/create' },
              ].map((item) => (
                <Button
                  key={item.label}
                  className="teacher-shortcut-btn"
                  component={Link}
                  to={item.path}
                  variant="outlined"
                  sx={{
                    justifyContent: 'space-between',
                    borderRadius: '12px',
                    borderColor: '#E5E7EB',
                    color: '#17163B',
                    px: 1.5,
                    py: 1.15,
                    fontWeight: 700,
                    '&:hover': { bgcolor: '#F8FAFC', borderColor: '#C7D2FE' },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                    <Box sx={{ width: 30, height: 30, borderRadius: '8px', bgcolor: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {item.icon}
                    </Box>
                    <span>{item.label}</span>
                  </Box>
                  <ChevronRight fontSize="small" className="teacher-chevron" sx={{ color: '#94A3B8' }} />
                </Button>
              ))}
            </CardContent>
          </Card>

          {/* Classes Card */}
          <Card sx={{ borderRadius: '16px', border: '1px solid #E5E7EB' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.75 }}>
                <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#17163B' }}>
                  Lớp học phụ trách
                </Typography>
                <Button size="small" variant="text" onClick={() => navigate('/classes')} sx={{ fontWeight: 700, color: '#432ED5', px: 0.5 }}>
                  Xem tất cả
                </Button>
              </Box>
              {classesError ? (
                <Alert severity="error" action={<Button onClick={() => void refetchClasses()}>Thử lại</Button>}>
                  Chưa tải được lớp học phụ trách.
                </Alert>
              ) : classes.length === 0 ? (
                <Box sx={{ p: 2.5, borderRadius: '12px', border: '1px dashed #E2E8F0', textAlign: 'center', bgcolor: '#F8FAFC' }}>
                  <School sx={{ fontSize: 30, color: '#94A3B8', mb: 0.75 }} />
                  <Typography variant="body2" sx={{ color: '#64748B' }}>
                    Chưa có lớp học phụ trách.
                  </Typography>
                </Box>
              ) : (
                <Box sx={{ display: 'grid', gap: 1.25 }}>
                  {classes.map((cls) => (
                    <Box
                      key={cls.id || cls.classId}
                      sx={{
                        p: 1.5,
                        borderRadius: '12px',
                        bgcolor: '#F8FAFC',
                        border: '1px solid #E5E7EB',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#17163B' }}>
                          {cls.name}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          {cls.studentCount || 0} học sinh
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => navigate(`/assignments/create?classId=${encodeURIComponent(cls.id || cls.classId || '')}`)}
                        sx={{ borderRadius: '8px', fontWeight: 700, fontSize: '0.75rem' }}
                      >
                        Giao bài
                      </Button>
                    </Box>
                  ))}
                </Box>
              )}
            </CardContent>
          </Card>

          {/* Open Assessments Card */}
          <Card sx={{ borderRadius: '16px', border: '1px solid #E5E7EB' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#17163B' }}>
                  Bài giao & Kiểm tra
                </Typography>
                <Button size="small" variant="text" onClick={() => navigate('/assessments')} sx={{ fontWeight: 700, color: '#432ED5', px: 0.5 }}>
                  Xem tất cả
                </Button>
              </Box>
              {examPeriods.length === 0 ? (
                <Box sx={{ p: 2.5, borderRadius: '12px', border: '1px dashed #E2E8F0', textAlign: 'center', bgcolor: '#F8FAFC' }}>
                  <Typography variant="body2" sx={{ color: '#64748B', mb: 1.5 }}>
                    Quản lý kỳ chấm bài giấy (&gt;30 học sinh) và bài giao có giờ tại nhà.
                  </Typography>
                  <Button size="small" variant="outlined" onClick={() => navigate('/assessments/create')}>
                    Giao bài đầu tiên
                  </Button>
                </Box>
              ) : (
                <Box sx={{ display: 'grid', gap: 1.25 }}>
                  {examPeriods.slice(0, 3).map((exam) => (
                    <Box
                      key={exam.examPeriodId}
                      component={Link}
                      to={`/assessments/${encodeURIComponent(exam.examPeriodId)}`}
                      sx={{
                        p: 1.5,
                        borderRadius: '12px',
                        bgcolor: '#F8FAFC',
                        border: '1px solid #E5E7EB',
                        textDecoration: 'none',
                        color: 'inherit',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        '&:hover': { borderColor: '#C7D2FE', bgcolor: '#EEF2FF' },
                      }}
                    >
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#17163B', overflowWrap: 'anywhere' }}>
                          {exam.title}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#64748B' }}>
                          {exam.sourceMode === 'PAPER_EXAM' ? 'Kiểm tra giấy' : 'Giao có giờ'} · {exam.className}
                        </Typography>
                      </Box>
                      <Chip
                        size="small"
                        label={`${exam.counts.finalized + exam.counts.published} chốt`}
                        sx={{ bgcolor: '#ECFDF5', color: '#059669', fontWeight: 800 }}
                      />
                    </Box>
                  ))}
                </Box>
              )}
            </CardContent>
          </Card>
        </Box>
      </Box>
    </Box>
  );
}
