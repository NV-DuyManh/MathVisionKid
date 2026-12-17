import { useMemo, useState } from 'react';
import { Box, Button, Card, CardContent, IconButton, Skeleton, Tooltip, Typography } from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import PeopleOutline from '@mui/icons-material/PeopleAltOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import Refresh from '@mui/icons-material/Refresh';
import ArrowForward from '@mui/icons-material/ArrowForward';
import Add from '@mui/icons-material/Add';
import BoltOutlined from '@mui/icons-material/BoltOutlined';
import FormatListBulletedOutlined from '@mui/icons-material/FormatListBulletedOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import { adminService, type DashboardActivityDay } from '../services/api/adminService';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import { RequestError } from '../components/common/RequestError';
import { EVENT_LABELS } from '../components/common/AuditEventChip';
import { AccountCharts } from '../components/dashboard/AccountCharts';
import { DashboardActivity } from '../components/dashboard/DashboardActivity';
import { GradeDistribution } from '../components/dashboard/GradeDistribution';
import { hasAccountStatus, isDashboardCount } from '../components/dashboard/dashboardCounts';

const COUNT_FORMAT = new Intl.NumberFormat('vi-VN');

function MiniSparkline({ values, stroke, fillId, fill }: { values: number[]; stroke: string; fillId: string; fill: string }) {
  if (values.length < 2) return null;
  const max = Math.max(1, ...values);
  const w = 84;
  const h = 34;
  const pts = values.map((v, i) => ({
    x: (i / (values.length - 1)) * w,
    y: h - 4 - (v / max) * (h - 10),
  }));
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = `${line} L${w},${h} L0,${h} Z`;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ flexShrink: 0, overflow: 'visible' }}>
      <defs>
        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={fill} stopOpacity="0.28" />
          <stop offset="100%" stopColor={fill} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${fillId})`} />
      <path d={line} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r="2.6" fill={stroke} />
    </svg>
  );
}

function aggregateSparkline(days: DashboardActivityDay[] | undefined, key: 'students' | 'teachers' | 'classes'): { points: number[]; total: number } | null {
  if (!days?.length) return null;
  // Group into 6 buckets of 5 days for a clean 30-day trend curve
  const points: number[] = [];
  const step = Math.max(1, Math.floor(days.length / 6));
  for (let i = 0; i < days.length; i += step) {
    const slice = days.slice(i, i + step);
    points.push(slice.reduce((sum, d) => sum + (d[key] || 0), 0));
  }
  const total = days.reduce((sum, d) => sum + (d[key] || 0), 0);
  return { points, total };
}

export function DashboardPage() {
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState<7 | 30 | 90>(30);

  const dashboard = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });
  const activity30 = useQuery({
    queryKey: ['admin-dashboard-activity', 30],
    queryFn: ({ signal }) => adminService.getDashboardActivity(30, signal),
  });
  const audit = useQuery({
    queryKey: ['admin-recent-audit'],
    queryFn: () => adminService.getAudit({ page: 0, size: 5 }),
  });

  const data = dashboard.data;
  const hasStatusCounts =
    data &&
    hasAccountStatus(data.totalStudents, data.activeStudents, data.disabledStudents) &&
    hasAccountStatus(data.totalTeachers, data.activeTeachers, data.disabledTeachers);

  const sparkStudents = useMemo(() => aggregateSparkline(activity30.data?.days, 'students'), [activity30.data]);
  const sparkTeachers = useMemo(() => aggregateSparkline(activity30.data?.days, 'teachers'), [activity30.data]);
  const sparkClasses = useMemo(() => aggregateSparkline(activity30.data?.days, 'classes'), [activity30.data]);

  const kpis = [
    {
      label: 'Học sinh',
      value: data?.totalStudents,
      icon: PeopleOutline,
      iconBg: '#EEEBFF',
      iconColor: '#5834E8',
      stroke: '#6B4AF0',
      path: '/users?role=STUDENT',
      spark: sparkStudents,
      sub: sparkStudents
        ? `+${COUNT_FORMAT.format(sparkStudents.total)} tạo mới trong 30 ngày`
        : 'Chưa có dữ liệu so sánh',
      trendLabel: sparkStudents ? 'Xu hướng tạo mới (30 ngày)' : undefined,
    },
    {
      label: 'Giáo viên',
      value: data?.totalTeachers,
      icon: SchoolOutlined,
      iconBg: '#EBF3FF',
      iconColor: '#2563EB',
      stroke: '#2563EB',
      path: '/users?role=TEACHER',
      spark: sparkTeachers,
      sub: sparkTeachers
        ? `+${COUNT_FORMAT.format(sparkTeachers.total)} tạo mới trong 30 ngày`
        : 'Chưa có dữ liệu so sánh',
      trendLabel: sparkTeachers ? 'Xu hướng tạo mới (30 ngày)' : undefined,
    },
    {
      label: 'Lớp học',
      value: data?.totalClasses,
      icon: MenuBookOutlined,
      iconBg: '#E6F7F5',
      iconColor: '#0D9488',
      stroke: '#0D9488',
      path: '/classes',
      spark: sparkClasses,
      sub: sparkClasses
        ? `+${COUNT_FORMAT.format(sparkClasses.total)} tạo mới trong 30 ngày`
        : 'Chưa có dữ liệu so sánh',
      trendLabel: sparkClasses ? 'Xu hướng tạo mới (30 ngày)' : undefined,
    },
    {
      label: 'Tài khoản bị khóa',
      value: hasStatusCounts ? data.disabledStudents + data.disabledTeachers : null,
      icon: LockOutlined,
      iconBg: '#FFE8EE',
      iconColor: '#E11D48',
      stroke: '#E11D48',
      path: '/users?active=false',
      spark: null,
      sub: 'Học sinh & giáo viên · Chưa có dữ liệu so sánh',
      trendLabel: undefined,
    },
  ];

  const handleRefresh = () => {
    void dashboard.refetch();
    void audit.refetch();
    void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-activity'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-grades'] });
  };

  return (
    <Box>
      <AdminTopbar title="Tổng quan" />
      <PageContent>
        <PageHeader
          title="Tổng quan hệ thống"
          description="Theo dõi quy mô và hoạt động quản trị."
          actions={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Tooltip title="Làm mới dữ liệu">
                <IconButton
                  aria-label="Làm mới dữ liệu"
                  disabled={dashboard.isFetching || audit.isFetching}
                  onClick={handleRefresh}
                  sx={{ border: '1px solid #E1E2F5', bgcolor: '#FFFFFF', color: '#4A5273' }}
                >
                  <Refresh fontSize="small" />
                </IconButton>
              </Tooltip>
              <Button component={Link} to="/users?create=true" variant="contained" startIcon={<Add />}>
                Tạo tài khoản
              </Button>
            </Box>
          }
        />

        <RequestError error={dashboard.error} retry={() => { void dashboard.refetch(); }} />
        {dashboard.isRefetchError && (
          <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
            Đang hiển thị số liệu từ lần tải thành công gần nhất.
          </Typography>
        )}

        {/* Row 1: 4 KPI Cards */}
        <Box className="metric-grid" sx={{ mb: 2.25 }} aria-busy={dashboard.isFetching}>
          {kpis.map(({ label, value, icon: Icon, iconBg, iconColor, stroke, path, spark, sub, trendLabel }, idx) => (
            <Card
              key={label}
              component={Link}
              to={path}
              sx={{
                textDecoration: 'none',
                color: 'inherit',
                display: 'block',
                '&:hover': {
                  textDecoration: 'none',
                  borderColor: '#C5BFF2',
                  boxShadow: '0 6px 18px rgba(88, 52, 232, 0.08)',
                },
              }}
            >
              <CardContent sx={{ p: 2.25, '&:last-child': { pb: 2.25 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                    <Box
                      aria-hidden
                      sx={{
                        width: 44,
                        height: 44,
                        borderRadius: '11px',
                        bgcolor: iconBg,
                        color: iconColor,
                        display: 'grid',
                        placeItems: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon sx={{ fontSize: 22 }} />
                    </Box>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ color: '#4A5273', fontWeight: 600, lineHeight: 1.25 }}>
                        {label}
                      </Typography>
                      <Typography
                        variant="h2"
                        sx={{
                          fontWeight: 800,
                          color: '#111638',
                          fontSize: '1.75rem',
                          lineHeight: 1.15,
                          mt: 0.35,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {dashboard.isLoading ? (
                          <Skeleton width={64} />
                        ) : isDashboardCount(value) ? (
                          COUNT_FORMAT.format(value)
                        ) : (
                          '—'
                        )}
                      </Typography>
                    </Box>
                  </Box>
                  {spark && (
                    <MiniSparkline values={spark.points} stroke={stroke} fillId={`kpi-spark-${idx}`} fill={stroke} />
                  )}
                </Box>

                <Box sx={{ mt: 1.5, pt: 1.25, borderTop: '1px solid #F1F0FA' }}>
                  {trendLabel && (
                    <Typography variant="caption" sx={{ display: 'block', color: iconColor, fontWeight: 700, lineHeight: 1.3 }}>
                      {trendLabel}
                    </Typography>
                  )}
                  <Typography variant="caption" sx={{ display: 'block', color: '#5A6282', mt: 0.15 }}>
                    {sub}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          ))}
        </Box>

        {/* Row 2: Activity Bar Chart + Account Status Donut */}
        <Box className="dashboard-split" sx={{ mb: 2.25 }}>
          <DashboardActivity period={period} setPeriod={setPeriod} />
          <AccountCharts data={data} loading={dashboard.isLoading} refreshing={dashboard.isFetching} centerMode="percent" />
        </Box>

        {/* Row 3: Recent Admin Activity + Quick Actions + Grade Distribution */}
        <Box className="dashboard-bottom-grid">
          <Card component="section" aria-labelledby="recent-activity-heading" aria-busy={audit.isFetching}>
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, mb: 1.75 }}>
                <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                  <FormatListBulletedOutlined sx={{ color: '#5834E8', fontSize: 21, mt: 0.25 }} aria-hidden />
                  <Box>
                    <Typography component="h2" variant="h4" id="recent-activity-heading" sx={{ color: '#111638' }}>
                      Hoạt động quản trị gần đây
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
                      5 hoạt động mới nhất trên hệ thống.
                    </Typography>
                  </Box>
                </Box>
                <Button
                  component={Link}
                  to="/audit"
                  size="small"
                  endIcon={<ArrowForward sx={{ fontSize: 15 }} />}
                  sx={{ color: '#5834E8', fontWeight: 700, whiteSpace: 'nowrap', px: 1 }}
                >
                  Xem nhật ký
                </Button>
              </Box>

              <RequestError error={audit.error} retry={() => { void audit.refetch(); }} />

              {audit.isLoading ? (
                <Box sx={{ display: 'grid', gap: 1 }}>
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} height={38} variant="rounded" />
                  ))}
                </Box>
              ) : audit.data?.content.length ? (
                <Box sx={{ overflowX: 'auto' }}>
                  <Box
                    component="table"
                    aria-label="Hoạt động quản trị gần đây"
                    sx={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '0.83rem', minWidth: 340 }}
                  >
                    <thead>
                      <tr>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '8px 0 0 0' }}>
                          Sự kiện
                        </Box>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700 }}>
                          Người thực hiện
                        </Box>
                        <Box component="th" scope="col" sx={{ textAlign: 'right', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '0 8px 0 0' }}>
                          Thời gian
                        </Box>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.data.content.map((event) => (
                        <Box
                          component="tr"
                          key={event.auditEventId}
                          sx={{ '& td': { borderBottom: '1px solid #ECEBF7' }, '&:last-child td': { borderBottom: 0 } }}
                        >
                          <Box component="td" sx={{ py: 1.15, px: 1.25, fontWeight: 600, color: '#111638' }}>
                            {EVENT_LABELS[event.eventType] || event.eventType}
                          </Box>
                          <Box component="td" sx={{ py: 1.15, px: 1.25, color: '#4A5273', maxWidth: 160, overflowWrap: 'anywhere' }}>
                            {event.actorEmail || 'Hệ thống'}
                          </Box>
                          <Box component="td" sx={{ py: 1.15, px: 1.25, textAlign: 'right', color: '#4A5273', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                            {new Date(event.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                          </Box>
                        </Box>
                      ))}
                    </tbody>
                  </Box>
                </Box>
              ) : (
                !audit.error && (
                  <Typography color="text.secondary" variant="body2" sx={{ py: 4, textAlign: 'center' }}>
                    Chưa có hoạt động được ghi nhận.
                  </Typography>
                )
              )}
            </CardContent>
          </Card>

          <Card component="section" aria-labelledby="quick-actions-heading">
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                <BoltOutlined sx={{ color: '#5834E8', fontSize: 21, mt: 0.25 }} aria-hidden />
                <Box>
                  <Typography component="h2" variant="h4" id="quick-actions-heading" sx={{ color: '#111638' }}>
                    Thao tác nhanh
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
                    Thực hiện nhanh các tác vụ thường dùng.
                  </Typography>
                </Box>
              </Box>

              <div className="mvk-quick-grid">
                <Link className="mvk-quick-tile" to="/lessons/new">
                  <MenuBookOutlined sx={{ color: '#5834E8', fontSize: 24 }} aria-hidden />
                  <span>Tạo bài học</span>
                </Link>
                <Link className="mvk-quick-tile" to="/classes?create=true">
                  <SchoolOutlined sx={{ color: '#5834E8', fontSize: 24 }} aria-hidden />
                  <span>Tạo lớp học</span>
                </Link>
                <Link className="mvk-quick-tile" to="/users">
                  <PeopleOutline sx={{ color: '#5834E8', fontSize: 24 }} aria-hidden />
                  <span>Danh sách người dùng</span>
                </Link>
                <Link className="mvk-quick-tile" to="/audit">
                  <AssignmentOutlined sx={{ color: '#5834E8', fontSize: 24 }} aria-hidden />
                  <span>Xem nhật ký</span>
                </Link>
              </div>
            </CardContent>
          </Card>

          <GradeDistribution compact />
        </Box>
      </PageContent>
    </Box>
  );
}

export default DashboardPage;
