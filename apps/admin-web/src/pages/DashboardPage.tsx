import { Box, Button, Card, CardContent, Skeleton, Typography } from '@mui/material';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import PeopleOutline from '@mui/icons-material/PeopleAltOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import MeetingRoomOutlined from '@mui/icons-material/MeetingRoomOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import Refresh from '@mui/icons-material/Refresh';
import ArrowForward from '@mui/icons-material/ArrowForward';
import Add from '@mui/icons-material/Add';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import { useAuth } from '../context/AuthContext';
import { adminService } from '../services/api/adminService';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import { StatCard } from '../components/common/StatCard';
import { RequestError } from '../components/common/RequestError';
import { AuditEventChip } from '../components/common/AuditEventChip';
import { AccountCharts } from '../components/dashboard/AccountCharts';
import { DashboardActivity } from '../components/dashboard/DashboardActivity';
import { GradeDistribution } from '../components/dashboard/GradeDistribution';
import { analyticsNavigation } from '../components/dashboard/analyticsNavigation';
import { hasAccountStatus, isDashboardCount } from '../components/dashboard/dashboardCounts';

export function DashboardPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState<7 | 30 | 90>(7);
  const dashboard = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });
  const audit = useQuery({ queryKey: ['admin-recent-audit'], queryFn: () => adminService.getAudit({ page: 0, size: 5 }) });
  const data = dashboard.data;
  const hasStatusCounts = data
    && hasAccountStatus(data.totalStudents, data.activeStudents, data.disabledStudents)
    && hasAccountStatus(data.totalTeachers, data.activeTeachers, data.disabledTeachers);

  const metrics = [
    {
      label: 'Học sinh',
      value: data?.totalStudents,
      description: 'Tài khoản học sinh toàn hệ thống',
      icon: PeopleOutline,
      path: '/users?role=STUDENT',
      tone: '#EFF6FF',
      color: '#2563EB',
    },
    {
      label: 'Giáo viên',
      value: data?.totalTeachers,
      description: 'Đội ngũ cán bộ giảng dạy',
      icon: SchoolOutlined,
      path: '/users?role=TEACHER',
      tone: '#ECFDF5',
      color: '#059669',
    },
    {
      label: 'Lớp học',
      value: data?.totalClasses,
      description: 'Lớp học đã tạo trong hệ thống',
      icon: MeetingRoomOutlined,
      path: '/classes',
      tone: '#F1F5F9',
      color: '#334155',
    },
    {
      label: 'Tài khoản được bật',
      value: hasStatusCounts ? data.activeStudents + data.activeTeachers : null,
      description: 'Học sinh và giáo viên được phép đăng nhập',
      icon: CheckCircleOutlined,
      path: '/users?active=true',
      linkText: 'Xem mọi tài khoản được bật',
      tone: '#ECFDF5',
      color: '#047857',
    },
    {
      label: 'Tài khoản bị khóa',
      value: hasStatusCounts ? data.disabledStudents + data.disabledTeachers : null,
      description: 'Tài khoản học sinh và giáo viên đã khóa',
      icon: LockOutlined,
      path: '/users?active=false',
      linkText: 'Xem mọi tài khoản bị khóa',
      tone: '#FEF2F2',
      color: '#DC2626',
    },
  ];

  return (
    <Box>
      <AdminTopbar title="Tổng quan vận hành" />
      <PageContent>
        <Box className="dashboard-hero">
        <PageHeader
          title={`Xin chào, ${user?.displayName || 'Quản trị viên'}`}
          description="Xem tình trạng tài khoản, lớp học và nhật ký hoạt động."
          actions={
            <Button
              variant="outlined"
              startIcon={<Refresh />}
              disabled={dashboard.isFetching || audit.isFetching}
              onClick={() => {
                void dashboard.refetch();
                void audit.refetch();
                void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-activity'] });
                void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-grades'] });
              }}
              sx={{ borderRadius: 2.5, fontWeight: 700 }}
            >
              Làm mới dữ liệu
            </Button>
          }
        />
          <Box component="img" src="/ui/robot-mascot.webp" alt="" width={86} height={86} className="hero-illustration" />
        </Box>

        <RequestError
          error={dashboard.error}
          retry={() => {
            void dashboard.refetch();
          }}
        />
        {dashboard.isRefetchError && (
          <Typography color="text.secondary" variant="body2" sx={{ mb: 2 }}>
            Đang hiển thị số liệu từ lần tải thành công gần nhất.
          </Typography>
        )}

        <Box component="section" aria-labelledby="dashboard-analytics-menu" sx={{ mb: 3 }}>
          <Typography component="h2" variant="h4" id="dashboard-analytics-menu" sx={{ mb: 1.5 }}>Phân tích</Typography>
          <Box className="dashboard-analysis-links">
            {analyticsNavigation.map(({ path, label, description, icon: Icon, tone }) => (
              <Link className="dashboard-analysis-link" data-tone={tone} to={path} key={path}>
                <span className="dashboard-analysis-icon"><Icon aria-hidden fontSize="small" /></span>
                <span><strong>{label}</strong><small>{description}</small></span>
                <ArrowForward aria-hidden fontSize="small" className="dashboard-analysis-arrow" />
              </Link>
            ))}
          </Box>
        </Box>

        <Typography component="h2" variant="h4" sx={{ mb: 1.5 }}>Tài khoản và lớp học</Typography>
        <Box className="metric-grid dashboard-metrics" sx={{ mb: 3 }} aria-busy={dashboard.isFetching}>
          {metrics.map(({ label, value, description, icon: Icon, path, linkText, tone, color }) => (
            <StatCard
              key={label}
              title={label}
              value={isDashboardCount(value) ? value : null}
              loading={dashboard.isLoading}
              description={description}
              icon={<Icon fontSize="small" />}
              tone={tone}
              color={color}
              path={path}
              linkText={linkText}
            />
          ))}
        </Box>

        <DashboardActivity period={period} setPeriod={setPeriod} />
        <AccountCharts data={data} loading={dashboard.isLoading} refreshing={dashboard.isFetching} />
        <GradeDistribution />

        <Box className="dashboard-columns">
          <Card component="section" aria-label="Nhật ký hoạt động gần đây" aria-busy={audit.isFetching}>
            <Box
              sx={{
                p: 2.5,
                display: 'flex',
                justifyContent: 'space-between',
                gap: 2,
                alignItems: 'center',
                flexWrap: 'wrap',
                borderBottom: '1px solid #F1F5F9',
              }}
            >
              <Box>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 800, color: '#0F172A', fontSize: '1rem' }}>
                  Nhật ký hoạt động gần đây
                </Typography>
                <Typography variant="caption" sx={{ color: '#64748B' }}>
                  Các sự kiện bảo mật và đăng nhập mới nhất
                </Typography>
              </Box>
              <Button component={Link} to="/audit" size="small" endIcon={<ArrowForward />} sx={{ fontWeight: 700, color: '#0F172A', '&:hover': { color: '#2563EB' } }}>
                Toàn bộ nhật ký
              </Button>
            </Box>
            <Box sx={{ px: 2.5, pb: 1 }}>
              <RequestError
                error={audit.error}
                retry={() => {
                  void audit.refetch();
                }}
              />
            </Box>
            {audit.isLoading ? (
              <Box sx={{ px: 2.5, pb: 2.5 }}>
                {[0, 1, 2].map((i) => (
                  <Skeleton height={56} key={i} />
                ))}
              </Box>
            ) : audit.data?.content.length ? (
              audit.data.content.map((event) => (
                <Box
                  key={event.auditEventId}
                  sx={{
                    px: 2.5,
                    py: 1.75,
                    borderBottom: '1px solid #F8FAFC',
                    display: 'flex',
                    gap: 1.75,
                    alignItems: 'flex-start',
                    '&:hover': { bgcolor: '#F8FAFC' },
                    transition: 'background-color 140ms',
                  }}
                >
                  <Box
                    aria-hidden
                    sx={{
                      mt: 1,
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      flexShrink: 0,
                      bgcolor: '#2563EB',
                    }}
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <AuditEventChip type={event.eventType} />
                    <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600, color: '#334155', overflowWrap: 'anywhere' }}>
                      {event.actorEmail || 'Hệ thống'}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(event.createdAt).toLocaleString('vi-VN')}
                    </Typography>
                  </Box>
                </Box>
              ))
            ) : (
              !audit.error && (
                <Typography color="text.secondary" sx={{ px: 2.5, py: 3, textAlign: 'center' }}>
                  Chưa có hoạt động được ghi nhận.
                </Typography>
              )
            )}
          </Card>

          <Card component="section" aria-label="Tác vụ nhanh" sx={{ alignSelf: 'start', bgcolor: 'var(--admin-paper)', borderColor: 'var(--admin-paper-line)' }}>
            <CardContent sx={{ p: 2.5 }}>
              <Typography component="h2" variant="h6" sx={{ fontWeight: 800, color: '#0F172A', fontSize: '1rem', mb: 0.5 }}>
                Tác vụ nhanh
              </Typography>
              <Box sx={{ display: 'grid', gap: 1, mt: 2 }}>
                <Button component={Link} to="/users?create=true" variant="contained" startIcon={<Add />}>
                  Tạo tài khoản người dùng
                </Button>
                <Button component={Link} to="/classes?create=true" variant="outlined" startIcon={<Add />}>
                  Tạo lớp học mới
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Box>

        {dashboard.dataUpdatedAt > 0 && (
          <Typography variant="caption" sx={{ display: 'block', mt: 3, color: 'text.secondary' }}>
            Dữ liệu được làm mới lúc {new Date(dashboard.dataUpdatedAt).toLocaleTimeString('vi-VN')}
          </Typography>
        )}
      </PageContent>
    </Box>
  );
}
export default DashboardPage;
