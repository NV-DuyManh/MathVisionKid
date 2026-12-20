import Refresh from '@mui/icons-material/Refresh';
import { useState } from 'react';
import { Box, Card, CardContent, Button, Skeleton, Typography } from '@mui/material';
import PeopleOutline from '@mui/icons-material/PeopleAltOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { useQuery } from '@tanstack/react-query';
import { AccountBreakdown } from '../components/dashboard/AccountBreakdown';
import { AccountCharts } from '../components/dashboard/AccountCharts';
import { DashboardActivity } from '../components/dashboard/DashboardActivity';
import { GradeDistribution } from '../components/dashboard/GradeDistribution';
import { hasAccountStatus, isDashboardCount } from '../components/dashboard/dashboardCounts';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import { RequestError } from '../components/common/RequestError';
import { adminService } from '../services/api/adminService';

const COUNT_FORMAT = new Intl.NumberFormat('vi-VN');

export function OrganizationAnalyticsPage() {
  const [period, setPeriod] = useState<7 | 30 | 90>(30);
  const dashboard = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });
  const data = dashboard.data;
  const hasStatus =
    data &&
    hasAccountStatus(data.totalStudents, data.activeStudents, data.disabledStudents) &&
    hasAccountStatus(data.totalTeachers, data.activeTeachers, data.disabledTeachers);

  const metrics = [
    { label: 'Học sinh', value: data?.totalStudents, desc: 'Tổng hiện tại', icon: PeopleOutline },
    { label: 'Giáo viên', value: data?.totalTeachers, desc: 'Tổng hiện tại', icon: SchoolOutlined },
    { label: 'Lớp học', value: data?.totalClasses, desc: 'Tổng hiện tại', icon: MenuBookOutlined },
    {
      label: 'Tài khoản bị khóa',
      value: hasStatus ? data.disabledStudents + data.disabledTeachers : null,
      desc: 'Học sinh và giáo viên',
      icon: LockOutlined,
    },
  ];

  return (
    <Box>
      <AdminTopbar title="Tài khoản & lớp học" />
      <PageContent>
        <PageHeader
          title="Tài khoản & lớp học"
          description="Theo dõi cơ cấu, trạng thái và các bản ghi mới."
          actions={<Button startIcon={<Refresh />} onClick={() => void dashboard.refetch()} disabled={dashboard.isFetching}>
            Làm mới dữ liệu
          </Button>}
        />
        <RequestError error={dashboard.error} retry={() => { void dashboard.refetch(); }} />
        {dashboard.isRefetchError && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Đang hiển thị số liệu từ lần tải thành công gần nhất.
          </Typography>
        )}

        <Box className="metric-grid" sx={{ mb: 2.25 }} aria-busy={dashboard.isFetching}>
          {metrics.map(({ label, value, desc, icon: Icon }) => (
            <Card key={label}>
              <CardContent sx={{ p: 2.25, '&:last-child': { pb: 2.25 }, display: 'flex', alignItems: 'flex-start', gap: 1.5 }}>
                <Box
                  aria-hidden
                  sx={{
                    width: 42,
                    height: 42,
                    borderRadius: '10px',
                    bgcolor: '#EEEBFF',
                    color: '#5834E8',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon sx={{ fontSize: 21 }} />
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ color: '#4A5273', fontWeight: 600 }}>
                    {label}
                  </Typography>
                  <Typography
                    variant="h2"
                    sx={{ fontWeight: 800, color: '#111638', fontSize: '1.75rem', lineHeight: 1.18, my: 0.25, fontVariantNumeric: 'tabular-nums' }}
                  >
                    {dashboard.isLoading ? (
                      <Skeleton width={60} />
                    ) : isDashboardCount(value) ? (
                      COUNT_FORMAT.format(value)
                    ) : (
                      '—'
                    )}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#5A6282' }}>
                    {desc}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          ))}
        </Box>

        <Box className="dashboard-columns" sx={{ mb: 2.25 }}>
          <DashboardActivity period={period} setPeriod={setPeriod} />
          <AccountCharts
            data={dashboard.data}
            loading={dashboard.isLoading}
            refreshing={dashboard.isFetching}
            centerMode="percent"
          />
        </Box>

        <AccountBreakdown data={data} loading={dashboard.isLoading} refreshing={dashboard.isFetching} />
        <GradeDistribution />
      </PageContent>
    </Box>
  );
}
