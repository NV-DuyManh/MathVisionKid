import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AccountCharts } from '../components/dashboard/AccountCharts';
import { DashboardActivity } from '../components/dashboard/DashboardActivity';
import { GradeDistribution } from '../components/dashboard/GradeDistribution';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import { RequestError } from '../components/common/RequestError';
import { adminService } from '../services/api/adminService';

export function OrganizationAnalyticsPage() {
  const [period, setPeriod] = useState<7 | 30 | 90>(7);
  const dashboard = useQuery({ queryKey: ['admin-dashboard'], queryFn: adminService.getDashboard });

  return (
    <>
      <AdminTopbar title="Tài khoản và lớp" />
      <PageContent>
        <PageHeader title="Tài khoản và lớp" description="Theo dõi số lượng, trạng thái và phân bố học sinh, giáo viên, lớp học." />
        <RequestError error={dashboard.error} retry={() => { void dashboard.refetch(); }} />
        <AccountCharts data={dashboard.data} loading={dashboard.isLoading} refreshing={dashboard.isFetching} />
        <DashboardActivity period={period} setPeriod={setPeriod} />
        <GradeDistribution />
      </PageContent>
    </>
  );
}
