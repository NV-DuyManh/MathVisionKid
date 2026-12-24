import { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  LinearProgress,
  List,
  ListItemButton,
  ListItemText,
  Typography,
} from '@mui/material';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import PendingActionsOutlined from '@mui/icons-material/PendingActionsOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import SupportOutlined from '@mui/icons-material/SupportOutlined';
import AddCircleOutlined from '@mui/icons-material/AddCircleOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import QuizOutlined from '@mui/icons-material/QuizOutlined';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import PersonAddAltOutlined from '@mui/icons-material/PersonAddAltOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type {
  Batch,
  Class,
  DailyActivityPoint,
  DashboardRange,
  PendingReviewSummary,
} from '../types';
import PageHeader from '../components/common/PageHeader';
import DateRangeSegment from '../components/common/DateRangeSegment';
import StatCard from '../components/common/StatCard';
import DataTable, { type DataTableColumn } from '../components/common/DataTable';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import PageSkeleton from '../components/common/PageSkeleton';
import StatusChip from '../components/common/StatusChip';
import ClassSwitcher from '../components/common/ClassSwitcher';

interface LayoutOutletContext {
  selectedClassId?: string;
  setSelectedClassId?: (id: string) => void;
}

const WEEKDAYS_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const ERROR_BAR_COLORS = ['#B42318', '#8A5A00', '#4A2BD0', '#1971C2'];

function formatWeekdayVi(dateStr: string, fallback: string): string {
  if (!dateStr) return fallback;
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return WEEKDAYS_VI[parsed.getDay()] || fallback;
}

function formatWaitTime(iso?: string): string {
  if (!iso) return '–';
  const createdMs = new Date(iso).getTime();
  if (Number.isNaN(createdMs)) return '–';
  const diffMin = Math.max(0, Math.floor((Date.now() - createdMs) / 60_000));
  if (diffMin < 1) return 'Vừa nộp';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays} ngày trước`;
}

function QueueEmptyIllustration() {
  return (
    <Box
      component="svg"
      viewBox="0 0 80 64"
      aria-hidden="true"
      sx={{ width: 68, height: 54, display: 'block' }}
    >
      <rect x="10" y="8" width="44" height="48" rx="8" fill="#FFFFFF" stroke="#CFD5E4" strokeWidth="2" />
      <path d="M20 21h24M20 31h18M20 41h12" stroke="#9AA3BC" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="54" cy="40" r="14" fill="#EEEBFD" stroke="#4A2BD0" strokeWidth="2" />
      <path
        d="M48.5 40.5l3.5 3.5 7.5-7.5"
        fill="none"
        stroke="#0B7A55"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="63" cy="17" r="4" fill="#FFC94A" />
    </Box>
  );
}

function ActivityBarChart({ points }: { points: DailyActivityPoint[] }) {
  const maxVal = Math.max(1, ...points.map((p) => Math.max(p.submissions, p.reviewed)));
  const useCompactDates = points.length > 10;

  return (
    <Box aria-label="Biểu đồ hoạt động học tập theo ngày">
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: '#4A2BD0' }} />
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
              Bài nộp
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: '#0B7A55' }} />
            <Typography variant="caption" sx={{ fontWeight: 600 }}>
              Đã duyệt
            </Typography>
          </Box>
        </Box>
        <Typography variant="caption" sx={{ color: '#5B6078' }}>
          Đơn vị: lượt bài
        </Typography>
      </Box>
      <Box sx={{ overflowX: 'auto', pb: 0.5 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: `repeat(${points.length}, minmax(${useCompactDates ? '28px' : '38px'}, 1fr))`,
            gap: useCompactDates ? 0.5 : 1,
            alignItems: 'end',
            minHeight: 172,
            pt: 1.5,
            px: 1,
            borderRadius: '12px',
            bgcolor: '#FAFBFD',
            border: '1px solid #E6E8F0',
          }}
        >
          {points.map((point) => {
            const subHeight = Math.round((point.submissions / maxVal) * 108);
            const revHeight = Math.round((point.reviewed / maxVal) * 108);
            const weekday = formatWeekdayVi(point.date, point.label);
            return (
              <Box
                key={point.date}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 0.5,
                  height: '100%',
                  justifyContent: 'flex-end',
                  pb: 0.75,
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ fontSize: '0.7rem', color: '#5B6078', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
                >
                  {point.submissions}
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: 112 }}>
                  <Box
                    title={`${weekday} (${point.label}): ${point.submissions} bài nộp`}
                    sx={{
                      width: useCompactDates ? 8 : 11,
                      height: Math.max(3, subHeight),
                      bgcolor: '#4A2BD0',
                      borderRadius: '4px 4px 0 0',
                      transition: 'height 180ms ease',
                    }}
                  />
                  <Box
                    title={`${weekday} (${point.label}): ${point.reviewed} bài đã duyệt`}
                    sx={{
                      width: useCompactDates ? 8 : 11,
                      height: Math.max(3, revHeight),
                      bgcolor: '#0B7A55',
                      borderRadius: '4px 4px 0 0',
                      transition: 'height 180ms ease',
                    }}
                  />
                </Box>
                <Typography variant="caption" sx={{ fontSize: '0.72rem', fontWeight: 700, color: '#171A2E', lineHeight: 1.1 }}>
                  {useCompactDates ? point.label : weekday}
                </Typography>
                {!useCompactDates && point.label && point.label !== weekday && (
                  <Typography variant="caption" sx={{ fontSize: '0.66rem', color: '#5B6078', lineHeight: 1 }}>
                    {point.label}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const outlet = useOutletContext<LayoutOutletContext | undefined>();
  const selectedClassId = outlet?.selectedClassId || '';
  const setSelectedClassId = outlet?.setSelectedClassId;
  const [range, setRange] = useState<DashboardRange>('today');

  const { data: classes = [] } = useQuery<Class[]>({
    queryKey: ['teacher-classes'],
    queryFn: () => AppTeacherService.getClasses(),
    staleTime: 60_000,
  });

  const {
    data: stats,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['teacher-dashboard', selectedClassId, range],
    queryFn: () => AppTeacherService.getDashboard({ classId: selectedClassId || undefined, range }),
    refetchInterval: 45_000,
    refetchOnWindowFocus: true,
  });

  if (isLoading) {
    return <PageSkeleton />;
  }

  if (isError || !stats) {
    return (
      <Box>
        <PageHeader
          title="Tổng quan giảng dạy"
          description="Theo dõi lớp học, bài chờ duyệt và hoạt động học tập thực tế."
          actions={<DateRangeSegment value={range} onChange={setRange} />}
        />
        <ErrorState
          message={
            (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
            'Không tải được dữ liệu tổng quan từ máy chủ.'
          }
          onRetry={() => void refetch()}
        />
      </Box>
    );
  }

  const pendingItems = stats.pendingReviewItems ?? [];
  const recentBatches = stats.recentBatches ?? [];
  const dailyActivity = stats.dailyActivity ?? [];
  const commonErrors = [...(stats.commonErrors ?? [])].sort((a, b) => b.count - a.count);
  const attentionStudents = stats.attentionStudents ?? [];
  const openAssignments = stats.openAssignmentList ?? [];
  const openQuizzes = stats.openQuizList ?? [];

  const hasAnyData = Boolean(
    stats.hasAnyData ||
      recentBatches.length > 0 ||
      (stats.totalToday ?? 0) > 0 ||
      (stats.completed ?? 0) > 0 ||
      (stats.reviewRequired ?? 0) > 0,
  );

  const hasClasses = (stats.totalClasses ?? classes.length) > 0;
  const hasStudents = (stats.totalStudents ?? 0) > 0;
  const hasAssigned =
    (stats.openAssignments ?? 0) > 0 ||
    openAssignments.length > 0 ||
    recentBatches.length > 0 ||
    (stats.totalToday ?? 0) > 0;
  const hasReviewed = (stats.completed ?? 0) > 0 || dailyActivity.some((d) => d.reviewed > 0);

  const quickStartSteps = [
    {
      key: 'create-class',
      title: 'Tạo lớp',
      detail: hasClasses ? 'Đã có lớp học sẵn sàng' : 'Khởi tạo lớp và mã tham gia',
      done: hasClasses,
      cta: hasClasses ? 'Xem lớp' : 'Tạo lớp',
      path: '/classes',
    },
    {
      key: 'invite-students',
      title: 'Mời học sinh',
      detail: hasStudents ? `Đã có ${stats.totalStudents} học sinh` : 'Thêm danh sách hoặc chia sẻ mã lớp',
      done: hasStudents,
      cta: hasStudents ? 'Quản lý' : 'Mời học sinh',
      path: '/students',
    },
    {
      key: 'first-assignment',
      title: 'Giao bài đầu tiên',
      detail: hasAssigned ? 'Đã giao bài cho học sinh' : 'Chọn phép tính đặt dọc và thời hạn nộp',
      done: hasAssigned,
      cta: hasAssigned ? 'Bài giao' : 'Giao bài đầu tiên',
      path: hasAssigned ? '/assignments' : '/assignments/create',
    },
    {
      key: 'review-results',
      title: 'Xem kết quả',
      detail: hasReviewed ? 'Đã xác nhận bài nộp' : 'Kiểm tra hàng đợi và phản hồi cuối cùng',
      done: hasReviewed,
      cta: 'Xem kết quả',
      path: hasReviewed ? '/reports' : '/batches',
    },
  ];
  const completedStepCount = quickStartSteps.filter((step) => step.done).length;
  const activeStepIndex = quickStartSteps.findIndex((step) => !step.done);

  const totalErrorCount = Math.max(
    1,
    commonErrors.reduce((sum, item) => sum + item.count, 0),
  );

  const reviewColumns: DataTableColumn<PendingReviewSummary>[] = [
    {
      key: 'student',
      label: 'Học sinh',
      render: (row) => (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 600, color: '#171A2E' }}>
            {row.studentName}
          </Typography>
          {row.className && (
            <Typography variant="caption" sx={{ color: '#5B6078' }}>
              {row.className}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      key: 'work',
      label: 'Bài làm',
      render: (row) => (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
          <Typography variant="body2" sx={{ fontWeight: 500, color: '#171A2E' }}>
            {row.assignmentTitle || 'Bài nộp viết tay'}
          </Typography>
          <StatusChip status={row.status} />
        </Box>
      ),
    },
    { key: 'reason', label: 'Lý do', render: (row) => row.reason },
    {
      key: 'waitingSince',
      label: 'Chờ từ',
      align: 'right',
      render: (row) => (
        <Typography variant="caption" sx={{ color: '#5B6078', whiteSpace: 'nowrap' }}>
          {formatWaitTime(row.createdAt)}
        </Typography>
      ),
    },
  ];

  const batchColumns: DataTableColumn<Batch>[] = [
    {
      key: 'title',
      label: 'Bài tập',
      render: (row) => (
        <Typography variant="body2" sx={{ fontWeight: 600, color: '#171A2E' }}>
          {row.assignmentTitle || 'Đợt bài'}
        </Typography>
      ),
    },
    { key: 'total', label: 'Tổng ảnh', align: 'right', render: (row) => row.totalCount ?? row.totalImages ?? 0 },
    { key: 'pending', label: 'Chờ duyệt', align: 'right', render: (row) => row.pendingReviewCount ?? row.reviewRequiredCount ?? 0 },
    { key: 'status', label: 'Trạng thái', render: (row) => <StatusChip status={row.status} /> },
  ];

  const quickShortcuts = [
    { label: 'Tạo lớp học', path: '/classes', icon: <SchoolOutlined fontSize="small" /> },
    { label: 'Nhập danh sách học sinh', path: '/students', icon: <PersonAddAltOutlined fontSize="small" /> },
    { label: 'Soạn quiz mới', path: '/quizzes/create', icon: <QuizOutlined fontSize="small" /> },
    { label: 'Duyệt thư viện bài', path: '/library', icon: <MenuBookOutlined fontSize="small" /> },
  ];

  return (
    <Box>
      {/* 1. Greeting Banner */}
      <Card
        sx={{
          mb: 3,
          borderRadius: '16px',
          border: 'none',
          position: 'relative',
          overflow: 'hidden',
          background: 'linear-gradient(135deg, #2B1F82 0%, #4A2BD0 55%, #3B24B8 100%)',
          color: '#FFFFFF',
          boxShadow: '0 10px 26px -12px rgba(34, 26, 105, 0.45)',
        }}
      >
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
            pointerEvents: 'none',
          }}
        />
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            right: { xs: 16, md: 36 },
            top: { xs: 12, md: 20 },
            fontSize: { xs: '2.5rem', md: '4.5rem' },
            fontWeight: 700,
            letterSpacing: '0.2em',
            color: 'rgba(255,255,255,0.08)',
            userSelect: 'none',
            pointerEvents: 'none',
          }}
        >
          + − =
        </Box>
        <CardContent sx={{ position: 'relative', zIndex: 1, p: { xs: 2.5, sm: 3.5 } }}>
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', lg: 'row' },
              alignItems: { xs: 'flex-start', lg: 'center' },
              justifyContent: 'space-between',
              gap: 2.5,
            }}
          >
            <Box sx={{ maxWidth: 640 }}>
              <Typography
                component="h1"
                sx={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  color: '#FFC94A',
                  mb: 0.75,
                }}
              >
                Tổng quan giảng dạy
              </Typography>
              <Typography
                component="p"
                sx={{
                  fontSize: { xs: '1.35rem', sm: '1.65rem' },
                  fontWeight: 700,
                  color: '#FFFFFF',
                  lineHeight: 1.25,
                  mb: 0.75,
                }}
              >
                Chào thầy cô, cùng bắt đầu buổi dạy Toán hôm nay
              </Typography>
              <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.88)' }}>
                Số liệu cập nhật trực tiếp từ lớp học, bài chữ viết tay chờ duyệt và tiến độ từng em.
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25 }}>
              {setSelectedClassId && (
                <Box
                  sx={{
                    display: { xs: 'block', sm: 'none' },
                    width: '100%',
                    bgcolor: 'rgba(255,255,255,0.96)',
                    borderRadius: '12px',
                    p: 0.75,
                  }}
                >
                  <ClassSwitcher fullWidth classes={classes} value={selectedClassId} onChange={setSelectedClassId} />
                </Box>
              )}
              <Button
                component={Link}
                to="/assignments/create"
                variant="contained"
                startIcon={<AddCircleOutlined />}
                sx={{
                  minHeight: 42,
                  bgcolor: '#FFC94A',
                  color: '#171A2E',
                  fontWeight: 700,
                  boxShadow: 'none',
                  '&:hover': { bgcolor: '#FFD466', boxShadow: 'none' },
                }}
              >
                Giao bài mới
              </Button>
              <Button
                component={Link}
                to="/quizzes/create"
                variant="outlined"
                startIcon={<QuizOutlined />}
                sx={{
                  minHeight: 42,
                  color: '#FFFFFF',
                  borderColor: 'rgba(255,255,255,0.34)',
                  bgcolor: 'rgba(255,255,255,0.1)',
                  '&:hover': { borderColor: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.18)' },
                }}
              >
                Tạo quiz
              </Button>
              <Button
                component={Link}
                to="/batches"
                variant="outlined"
                startIcon={<FactCheckOutlined />}
                sx={{
                  minHeight: 42,
                  color: '#FFFFFF',
                  borderColor: 'rgba(255,255,255,0.34)',
                  bgcolor: 'rgba(255,255,255,0.1)',
                  '&:hover': { borderColor: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.18)' },
                }}
              >
                Duyệt bài
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* 2. Four Primary Stat Cards */}
      <Grid container spacing={2} className="dashboard-metrics" sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            title="Học sinh hoạt động"
            value={hasAnyData ? (stats.activeStudents ?? 0) : null}
            noData={!hasAnyData}
            description={`Trên tổng ${stats.totalStudents ?? 0} học sinh được phân công`}
            icon={<GroupsOutlined fontSize="small" />}
            tone="#EEEBFD"
            color="#3B24B8"
            accentColor="#4A2BD0"
            path="/classes"
            linkText="Xem lớp học"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            title="Bài chờ xem lại"
            value={hasAnyData ? (stats.pendingReview ?? stats.reviewRequired) : null}
            noData={!hasAnyData}
            description="Cần giáo viên xác nhận hoặc duyệt kết quả"
            icon={<PendingActionsOutlined fontSize="small" />}
            tone="#FFF1C7"
            color="#8A5A00"
            accentColor="#FFC94A"
            path={stats.nextReviewBatchId ? `/batches/${encodeURIComponent(stats.nextReviewBatchId)}/review` : '/batches'}
            linkText="Mở hàng đợi duyệt"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            title="Bài giao đang mở"
            value={hasAnyData ? (stats.openAssignments ?? 0) : null}
            noData={!hasAnyData}
            description="Bài tập đang mở nhận bài trong lớp"
            icon={<AssignmentOutlined fontSize="small" />}
            tone="#E7F1FB"
            color="#1971C2"
            accentColor="#1971C2"
            path="/assignments"
            linkText="Quản lý bài giao"
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            title="Em cần hỗ trợ"
            value={hasAnyData ? (stats.needsAttentionCount ?? 0) : null}
            noData={!hasAnyData}
            description="Có lỗi tính toán hoặc ảnh cần chụp lại"
            icon={<SupportOutlined fontSize="small" />}
            tone="#FDE7E4"
            color="#B42318"
            accentColor="#B42318"
            path="/reports"
            linkText="Xem cảnh báo sớm"
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        {/* 3. Left Main Column */}
        <Grid size={{ xs: 12, lg: 8 }} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {/* Bắt đầu nhanh */}
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 1.5 }}>
                <Box>
                  <Typography variant="h4" component="h2">
                    Bắt đầu nhanh
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#5B6078' }}>
                    Trạng thái tự động cập nhật theo dữ liệu lớp học thực tế
                  </Typography>
                </Box>
                <Chip
                  size="small"
                  label={`${completedStepCount} / 4 bước`}
                  sx={{
                    bgcolor: completedStepCount === 4 ? '#E7F6EF' : '#EEEBFD',
                    color: completedStepCount === 4 ? '#0B7A55' : '#3B24B8',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                />
              </Box>
              <LinearProgress
                variant="determinate"
                value={(completedStepCount / 4) * 100}
                aria-label="Tiến độ hoàn thành Bắt đầu nhanh"
                sx={{
                  height: 7,
                  borderRadius: '999px',
                  mb: 2,
                  bgcolor: '#EEEBFD',
                  '& .MuiLinearProgress-bar': {
                    bgcolor: completedStepCount === 4 ? '#0B7A55' : '#4A2BD0',
                    borderRadius: '999px',
                  },
                }}
              />
              <Grid container spacing={1.5}>
                {quickStartSteps.map((step, index) => {
                  const isActive = index === activeStepIndex;
                  return (
                    <Grid key={step.key} size={{ xs: 12, sm: 6 }}>
                      <Box
                        sx={{
                          p: 1.75,
                          height: '100%',
                          borderRadius: '12px',
                          border: isActive
                            ? '1.5px solid #4A2BD0'
                            : step.done
                              ? '1px solid #C6EAD9'
                              : '1px solid #E6E8F0',
                          bgcolor: isActive ? '#F5F3FF' : step.done ? '#F5FBF8' : '#FFFFFF',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 1.25,
                        }}
                      >
                        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25 }}>
                          {step.done ? (
                            <CheckCircleRounded sx={{ fontSize: 22, color: '#0B7A55', mt: 0.1, flexShrink: 0 }} />
                          ) : (
                            <Box
                              sx={{
                                width: 22,
                                height: 22,
                                borderRadius: '50%',
                                bgcolor: isActive ? '#4A2BD0' : '#E6E8F0',
                                color: isActive ? '#FFFFFF' : '#5B6078',
                                fontSize: '0.75rem',
                                fontWeight: 700,
                                display: 'grid',
                                placeItems: 'center',
                                flexShrink: 0,
                                mt: 0.1,
                              }}
                            >
                              {index + 1}
                            </Box>
                          )}
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#171A2E' }}>
                              {step.title}
                            </Typography>
                            <Typography variant="caption" sx={{ color: '#5B6078', display: 'block', lineHeight: 1.4 }}>
                              {step.detail}
                            </Typography>
                          </Box>
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <Button
                            component={Link}
                            to={step.path}
                            size="small"
                            variant={isActive ? 'contained' : 'text'}
                            endIcon={<ArrowForwardRounded fontSize="small" />}
                            sx={{ minHeight: 36 }}
                          >
                            {step.cta}
                          </Button>
                        </Box>
                      </Box>
                    </Grid>
                  );
                })}
              </Grid>
            </CardContent>
          </Card>

          {/* Hàng đợi duyệt bài */}
          <Card>
            <CardContent>
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: { xs: 'wrap', sm: 'nowrap' },
                  gap: 1.5,
                  mb: 1.5,
                }}
              >
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="h4" component="h2">
                    Hàng đợi duyệt bài
                  </Typography>
                  <Typography variant="caption">
                    {stats.supportedScope?.feedbackNotice ||
                      'Kết quả hệ thống là phản hồi học tập, không phải điểm chính thức.'}
                  </Typography>
                </Box>
                <Button component={Link} to="/batches" size="small" variant="text" sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                  Xem tất cả
                </Button>
              </Box>
              {pendingItems.length > 0 ? (
                <>
                  <Box sx={{ display: { xs: 'grid', sm: 'none' }, gap: 1.25 }}>
                    {pendingItems.map((row) => (
                      <Box
                        key={row.submissionId}
                        component="button"
                        type="button"
                        onClick={() => navigate(`/submissions/${encodeURIComponent(row.submissionId)}`)}
                        sx={{
                          width: '100%',
                          textAlign: 'left',
                          p: 1.5,
                          borderRadius: '12px',
                          border: '1px solid #E6E8F0',
                          bgcolor: '#FAFBFD',
                          display: 'grid',
                          gap: 0.75,
                          cursor: 'pointer',
                          font: 'inherit',
                          '&:hover': { bgcolor: '#F3F0FD', borderColor: '#4A2BD0' },
                        }}
                      >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, color: '#171A2E' }}>
                            {row.studentName}
                            {row.className ? ` · ${row.className}` : ''}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#5B6078', whiteSpace: 'nowrap' }}>
                            {formatWaitTime(row.createdAt)}
                          </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 0.75 }}>
                          <Typography variant="caption" sx={{ color: '#171A2E', fontWeight: 600 }}>
                            {row.assignmentTitle || 'Bài nộp viết tay'}
                          </Typography>
                          <StatusChip status={row.status} />
                        </Box>
                        <Typography variant="caption" sx={{ color: '#5B6078' }}>
                          {row.reason}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                  <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                    <DataTable
                      columns={reviewColumns}
                      rows={pendingItems}
                      rowKey={(r) => r.submissionId}
                      onRowClick={(r) => navigate(`/submissions/${encodeURIComponent(r.submissionId)}`)}
                    />
                  </Box>
                </>
              ) : recentBatches.length > 0 ? (
                <DataTable
                  columns={batchColumns}
                  rows={recentBatches}
                  rowKey={(b) => String(b.batchId || b.id)}
                  onRowClick={(b) => {
                    const bid = b.batchId || b.id;
                    if (bid) navigate(`/batches/${encodeURIComponent(bid)}`);
                  }}
                />
              ) : (
                <EmptyState
                  dashed
                  compact
                  icon={<QueueEmptyIllustration />}
                  title="Chưa có bài chờ duyệt"
                  description="Khi học sinh nộp bài hoặc bạn tải ảnh bài làm lên, các bài cần kiểm tra sẽ hiển thị tại đây."
                  actionText="Đi tới Lớp học"
                  onAction={() => navigate('/classes')}
                />
              )}
            </CardContent>
          </Card>

          {/* Biểu đồ Hoạt động học tập */}
          <Card>
            <CardContent>
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 1.5,
                  mb: 2,
                }}
              >
                <Typography variant="h4" component="h2">
                  Hoạt động học tập
                </Typography>
                <DateRangeSegment value={range} onChange={setRange} />
              </Box>
              {dailyActivity.length > 0 ? (
                <ActivityBarChart points={dailyActivity} />
              ) : (
                <EmptyState
                  dashed
                  compact
                  title="Chưa có hoạt động trong khoảng thời gian này"
                  description="Biểu đồ sẽ cập nhật tự động theo số bài nộp và bài giáo viên đã duyệt từ T2–CN."
                  actionText="Giao bài đầu tiên"
                  onAction={() => navigate('/assignments/create')}
                />
              )}
            </CardContent>
          </Card>

          {/* Lỗi thường gặp */}
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
                <Typography variant="h4" component="h2">
                  Lỗi thường gặp
                </Typography>
                {commonErrors.length > 0 && (
                  <Typography variant="caption" sx={{ color: '#5B6078' }}>
                    Tổng hợp từ bài làm đã kiểm tra
                  </Typography>
                )}
              </Box>
              {commonErrors.length > 0 ? (
                <Box sx={{ display: 'grid', gap: 1.75 }}>
                  {commonErrors.map((errItem, idx) => {
                    const pct = Math.round((errItem.count / totalErrorCount) * 100);
                    const barColor = ERROR_BAR_COLORS[idx % ERROR_BAR_COLORS.length];
                    return (
                      <Box key={errItem.code}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1.5, mb: 0.6 }}>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: '#171A2E' }}>
                            {errItem.label}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{ fontWeight: 700, color: '#5B6078', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
                          >
                            {errItem.count} lượt ({pct}%)
                          </Typography>
                        </Box>
                        <LinearProgress
                          variant="determinate"
                          value={pct}
                          aria-label={`${errItem.label}: ${pct}%`}
                          sx={{
                            height: 8,
                            borderRadius: '999px',
                            bgcolor: '#F1F3F9',
                            '& .MuiLinearProgress-bar': {
                              bgcolor: barColor,
                              borderRadius: '999px',
                            },
                          }}
                        />
                      </Box>
                    );
                  })}
                </Box>
              ) : (
                <EmptyState
                  dashed
                  compact
                  title="Chưa ghi nhận lỗi thường gặp"
                  description="Các lỗi bước tính như quên mượn khi trừ, quên nhớ khi cộng, sai chữ số hay viết lệch cột sẽ hiển thị theo tỉ lệ tại đây."
                  actionText="Mở hàng đợi duyệt"
                  onAction={() => navigate('/batches')}
                />
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* 4. Right Column */}
        <Grid size={{ xs: 12, lg: 4 }} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {/* Lối tắt */}
          <Card>
            <CardContent>
              <Typography variant="h4" component="h2" sx={{ mb: 1.5 }}>
                Lối tắt
              </Typography>
              <Box sx={{ display: 'grid', gap: 1 }}>
                {quickShortcuts.map((shortcut) => (
                  <Button
                    key={shortcut.label}
                    component={Link}
                    to={shortcut.path}
                    variant="outlined"
                    fullWidth
                    startIcon={shortcut.icon}
                    endIcon={<ArrowForwardRounded fontSize="small" />}
                    sx={{
                      justifyContent: 'space-between',
                      minHeight: 44,
                      px: 1.75,
                      color: '#171A2E',
                      borderColor: '#E6E8F0',
                      bgcolor: '#FAFBFD',
                      '& .MuiButton-startIcon': { color: '#4A2BD0', mr: 1.25 },
                      '& .MuiButton-endIcon': { ml: 'auto', color: '#5B6078' },
                      '&:hover': {
                        bgcolor: '#EEEBFD',
                        borderColor: '#4A2BD0',
                        color: '#3B24B8',
                      },
                    }}
                  >
                    <Box component="span" sx={{ flex: 1, textAlign: 'left' }}>
                      {shortcut.label}
                    </Box>
                  </Button>
                ))}
              </Box>
            </CardContent>
          </Card>

          {/* Em cần hỗ trợ */}
          <Card>
            <CardContent>
              <Typography variant="h4" component="h2" sx={{ mb: 1 }}>
                Em cần hỗ trợ
              </Typography>
              {attentionStudents.length > 0 ? (
                <List disablePadding>
                  {attentionStudents.map((st) => (
                    <ListItemButton
                      key={st.studentId}
                      sx={{ borderRadius: '10px', px: 1 }}
                      onClick={() => {
                        if (st.latestSubmissionId) {
                          navigate(`/submissions/${encodeURIComponent(st.latestSubmissionId)}`);
                        }
                      }}
                    >
                      <ListItemText
                        primary={st.studentName}
                        secondary={`${st.className || 'Lớp'} · ${st.reason}`}
                      />
                      <Chip
                        size="small"
                        label={`${st.flaggedCount} bài`}
                        sx={{ bgcolor: '#FFF1C7', color: '#8A5A00', fontWeight: 700 }}
                      />
                    </ListItemButton>
                  ))}
                </List>
              ) : (
                <EmptyState
                  dashed
                  compact
                  title="Chưa có học sinh cần hỗ trợ"
                  description="Các em gặp lỗi lặp lại hoặc cần chụp lại bài sẽ xuất hiện ở đây."
                  actionText="Xem danh sách học sinh"
                  onAction={() => navigate('/students')}
                />
              )}
            </CardContent>
          </Card>

          {/* Bài giao đang mở */}
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="h4" component="h2">
                  Bài giao đang mở
                </Typography>
                <Button component={Link} to="/assignments" size="small" variant="text">
                  Tất cả
                </Button>
              </Box>
              {openAssignments.length > 0 ? (
                <List disablePadding>
                  {openAssignments.map((a) => (
                    <ListItemButton
                      key={a.assignmentId}
                      sx={{ borderRadius: '10px', px: 1 }}
                      onClick={() => navigate(`/assignments/${encodeURIComponent(a.assignmentId)}`)}
                    >
                      <ListItemText
                        primary={a.title}
                        secondary={`${a.className || 'Lớp'} · ${a.submissionCount} bài nộp`}
                      />
                    </ListItemButton>
                  ))}
                </List>
              ) : (
                <EmptyState
                  dashed
                  compact
                  title="Chưa có bài giao đang mở"
                  description="Tạo bài tập mới để giao cho học sinh trong lớp."
                  actionText="Giao bài mới"
                  onAction={() => navigate('/assignments/create')}
                />
              )}
            </CardContent>
          </Card>

          {/* Quiz đang mở */}
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="h4" component="h2">
                  Quiz đang mở
                </Typography>
                <Button component={Link} to="/quizzes" size="small" variant="text">
                  Mục Quiz
                </Button>
              </Box>
              {openQuizzes.length > 0 ? (
                <List disablePadding>
                  {openQuizzes.map((q) => (
                    <ListItemButton
                      key={q.quizId}
                      sx={{ borderRadius: '10px', px: 1 }}
                      onClick={() => navigate(`/quizzes/${encodeURIComponent(q.quizId)}`)}
                    >
                      <ListItemText primary={q.title} secondary={q.className} />
                    </ListItemButton>
                  ))}
                </List>
              ) : (
                <EmptyState
                  dashed
                  compact
                  title="Chưa có Quiz đang mở"
                  description="Tạo bộ câu hỏi trắc nghiệm hoặc tự luận đặt dọc và mở cho lớp học luyện tập."
                  actionText="Tạo quiz mới"
                  onAction={() => navigate('/quizzes/create')}
                />
              )}
            </CardContent>
          </Card>

          {/* Scope notice from server config */}
          {stats.supportedScope && (
            <Card sx={{ bgcolor: '#FFFFFF' }}>
              <CardContent>
                <Typography variant="subtitle1" sx={{ mb: 0.75 }}>
                  Phạm vi chấm tự động hiện tại
                </Typography>
                <Typography variant="body2" sx={{ mb: 0.75 }}>
                  {stats.supportedScope.autoGradableSummary}
                </Typography>
                <Typography variant="caption" sx={{ display: 'block', color: '#5B6078' }}>
                  {stats.supportedScope.outOfScopeSummary}
                </Typography>
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>
    </Box>
  );
}
