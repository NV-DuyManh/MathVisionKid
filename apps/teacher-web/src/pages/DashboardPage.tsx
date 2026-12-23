import { useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  List,
  ListItem,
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

function ActivityBarChart({ points }: { points: DailyActivityPoint[] }) {
  const maxVal = Math.max(1, ...points.map((p) => p.submissions));
  return (
    <Box aria-label="Biểu đồ hoạt động học tập theo ngày">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: '#4A2BD0' }} />
          <Typography variant="caption">Bài nộp</Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '3px', bgcolor: '#0B7A55' }} />
          <Typography variant="caption">Đã duyệt</Typography>
        </Box>
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))`,
          gap: 1,
          alignItems: 'end',
          height: 156,
          pt: 1,
          px: 0.5,
          borderBottom: '1px solid #E6E8F0',
        }}
      >
        {points.map((point) => {
          const subHeight = Math.round((point.submissions / maxVal) * 110);
          const revHeight = Math.round((point.reviewed / maxVal) * 110);
          return (
            <Box
              key={point.date}
              sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, height: '100%', justifyContent: 'flex-end' }}
            >
              <Typography variant="caption" sx={{ fontSize: '0.7rem', color: '#5B6078', fontVariantNumeric: 'tabular-nums' }}>
                {point.submissions}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '3px', height: 112 }}>
                <Box
                  title={`${point.label}: ${point.submissions} bài nộp`}
                  sx={{ width: 10, height: Math.max(2, subHeight), bgcolor: '#4A2BD0', borderRadius: '4px 4px 0 0' }}
                />
                <Box
                  title={`${point.label}: ${point.reviewed} bài đã duyệt`}
                  sx={{ width: 10, height: Math.max(2, revHeight), bgcolor: '#0B7A55', borderRadius: '4px 4px 0 0' }}
                />
              </Box>
              <Typography variant="caption" sx={{ fontSize: '0.7rem', color: '#5B6078', pb: 0.5 }}>
                {point.label}
              </Typography>
            </Box>
          );
        })}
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
  const hasAnyData = Boolean(
    stats.hasAnyData ||
      recentBatches.length > 0 ||
      (stats.totalToday ?? 0) > 0 ||
      (stats.completed ?? 0) > 0 ||
      (stats.reviewRequired ?? 0) > 0,
  );
  const dailyActivity = stats.dailyActivity ?? [];
  const commonErrors = stats.commonErrors ?? [];
  const attentionStudents = stats.attentionStudents ?? [];
  const openAssignments = stats.openAssignmentList ?? [];
  const openQuizzes = stats.openQuizList ?? [];

  const reviewColumns: DataTableColumn<PendingReviewSummary>[] = [
    { key: 'student', label: 'Học sinh', render: (row) => <Typography variant="body2" sx={{ fontWeight: 600, color: '#171A2E' }}>{row.studentName}</Typography> },
    { key: 'class', label: 'Lớp', render: (row) => row.className || '–' },
    { key: 'assignment', label: 'Bài tập', render: (row) => row.assignmentTitle || '–' },
    { key: 'reason', label: 'Lý do', render: (row) => row.reason },
    { key: 'status', label: 'Trạng thái', render: (row) => <StatusChip status={row.status} /> },
  ];

  const batchColumns: DataTableColumn<Batch>[] = [
    { key: 'title', label: 'Bài tập', render: (row) => <Typography variant="body2" sx={{ fontWeight: 600, color: '#171A2E' }}>{row.assignmentTitle || 'Đợt bài'}</Typography> },
    { key: 'total', label: 'Tổng ảnh', align: 'right', render: (row) => row.totalCount ?? row.totalImages ?? 0 },
    { key: 'pending', label: 'Chờ duyệt', align: 'right', render: (row) => row.pendingReviewCount ?? row.reviewRequiredCount ?? 0 },
    { key: 'status', label: 'Trạng thái', render: (row) => <StatusChip status={row.status} /> },
  ];

  return (
    <Box>
      <PageHeader
        title="Tổng quan giảng dạy"
        description="Số liệu cập nhật trực tiếp từ bài nộp và hoạt động học tập thật của học sinh."
        actions={
          <>
            {setSelectedClassId && (
              <Box sx={{ display: { xs: 'block', sm: 'none' } }}>
                <ClassSwitcher classes={classes} value={selectedClassId} onChange={setSelectedClassId} />
              </Box>
            )}
            <DateRangeSegment value={range} onChange={setRange} />
            <Button component={Link} to="/assignments/create" variant="outlined" startIcon={<AddCircleOutlined />}>
              Giao bài
            </Button>
            <Button component={Link} to="/batches" variant="contained" startIcon={<FactCheckOutlined />}>
              Duyệt bài
            </Button>
          </>
        }
      />

      {/* 4 Primary Stat Cards */}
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
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5}>
        {/* Left Main Column */}
        <Grid size={{ xs: 12, lg: 8 }} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {/* Hàng đợi duyệt bài */}
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: { xs: 'wrap', sm: 'nowrap' }, gap: 1.5, mb: 1.5 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="h4" component="h2">
                    Hàng đợi duyệt bài
                  </Typography>
                  <Typography variant="caption">
                    {stats.supportedScope?.feedbackNotice || 'Kết quả hệ thống là phản hồi học tập, không phải điểm chính thức.'}
                  </Typography>
                </Box>
                <Button component={Link} to="/batches" size="small" variant="text" sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}>
                  Xem tất cả
                </Button>
              </Box>
              {pendingItems.length > 0 ? (
                <DataTable
                  columns={reviewColumns}
                  rows={pendingItems}
                  rowKey={(r) => r.submissionId}
                  onRowClick={(r) => navigate(`/submissions/${encodeURIComponent(r.submissionId)}`)}
                />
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
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                <Typography variant="h4" component="h2">
                  Hoạt động học tập
                </Typography>
                <Chip
                  size="small"
                  label={range === 'today' ? 'Hôm nay' : range === '7d' ? '7 ngày qua' : '30 ngày qua'}
                  sx={{ bgcolor: '#EEEBFD', color: '#3B24B8', fontWeight: 600 }}
                />
              </Box>
              {dailyActivity.length > 0 ? (
                <ActivityBarChart points={dailyActivity} />
              ) : (
                <EmptyState
                  title="Chưa có hoạt động trong khoảng thời gian này"
                  description="Biểu đồ sẽ cập nhật tự động theo số bài nộp và bài giáo viên đã duyệt theo từng ngày."
                />
              )}
            </CardContent>
          </Card>

          {/* Lỗi thường gặp */}
          <Card>
            <CardContent>
              <Typography variant="h4" component="h2" sx={{ mb: 1.5 }}>
                Lỗi thường gặp
              </Typography>
              {commonErrors.length > 0 ? (
                <List disablePadding>
                  {commonErrors.map((errItem) => (
                    <ListItem
                      key={errItem.code}
                      divider
                      sx={{ px: 0, py: 1, display: 'flex', justifyContent: 'space-between', gap: 2 }}
                    >
                      <ListItemText primary={errItem.label} />
                      <Chip
                        size="small"
                        label={`${errItem.count} lượt`}
                        sx={{ bgcolor: '#FDE7E4', color: '#B42318', fontWeight: 700 }}
                      />
                    </ListItem>
                  ))}
                </List>
              ) : (
                <EmptyState
                  title="Chưa ghi nhận lỗi thường gặp"
                  description="Thống kê lỗi bước đầu tiên sẽ được tổng hợp từ bài làm của học sinh trong lớp."
                />
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Right Column */}
        <Grid size={{ xs: 12, lg: 4 }} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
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
                  title="Chưa có học sinh cần hỗ trợ"
                  description="Các em gặp lỗi lặp lại hoặc cần chụp lại bài sẽ xuất hiện ở đây."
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
