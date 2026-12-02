import { Box, Card, CardContent, Skeleton, Typography } from '@mui/material';
import type { AdminDashboardResponse } from '../../types';
import { hasAccountStatus, isDashboardCount } from './dashboardCounts';

const COUNT_FORMAT = new Intl.NumberFormat('vi-VN');
const PERCENT_FORMAT = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });

function formatShare(share: number) {
  if (share > 0 && share < 0.001) return '<0,1%';
  if (share < 1 && share > 0.999) return '>99,9%';
  return PERCENT_FORMAT.format(share);
}

function ChartMessage({ children }: { children: string }) {
  return <Typography color="text.secondary" variant="body2" className="account-chart-message">{children}</Typography>;
}

export function AccountCharts({ data, loading, refreshing }: {
  data: AdminDashboardResponse | undefined;
  loading: boolean;
  refreshing: boolean;
}) {
  const roles = data ? [
    { label: 'Học sinh', tone: 'student', total: data.totalStudents, active: data.activeStudents, locked: data.disabledStudents },
    { label: 'Giáo viên', tone: 'teacher', total: data.totalTeachers, active: data.activeTeachers, locked: data.disabledTeachers },
  ] : [];
  const studentCount = data?.totalStudents;
  const teacherCount = data?.totalTeachers;
  const total = isDashboardCount(studentCount) && isDashboardCount(teacherCount)
    ? studentCount + teacherCount
    : null;
  const studentShare = isDashboardCount(studentCount) && isDashboardCount(total) && total > 0
    ? studentCount / total
    : null;

  return (
    <Box className="dashboard-columns account-charts" aria-busy={refreshing}>
      <Card component="section" aria-labelledby="account-composition-heading">
        <CardContent>
          <Typography component="h2" variant="h4" id="account-composition-heading">Cơ cấu tài khoản</Typography>
          <Typography variant="body2" color="text.secondary">Tỷ trọng tài khoản học sinh và giáo viên</Typography>
          {loading ? (
            <Skeleton variant="rounded" height={164} sx={{ mt: 2.5 }} aria-hidden />
          ) : !isDashboardCount(total) ? (
            <ChartMessage>Chưa có số liệu cơ cấu tài khoản.</ChartMessage>
          ) : (
            <Box className="account-composition">
              <Box className="account-composition-ring">
                <Box
                  aria-hidden
                  className="account-donut"
                  style={studentShare === null ? undefined : {
                    background: `conic-gradient(var(--account-student) ${studentShare * 100}%, var(--account-teacher) 0%)`,
                  }}
                />
                <Box className="account-composition-total">
                  <strong>{COUNT_FORMAT.format(total)}</strong>
                  <span>Tài khoản</span>
                </Box>
              </Box>
              <Box component="ul" role="list" className="account-composition-legend" aria-label="Số tài khoản theo vai trò">
                {roles.map((role) => (
                  <li key={role.tone}>
                    <span className={`account-swatch account-swatch--${role.tone}`} aria-hidden />
                    <span className="account-composition-label">{role.label}</span>
                    <strong>{COUNT_FORMAT.format(role.total)}</strong>
                    {total > 0 && <span className="account-composition-share">{formatShare(role.total / total)}</span>}
                  </li>
                ))}
              </Box>
            </Box>
          )}
        </CardContent>
      </Card>

      <Card component="section" aria-labelledby="account-status-heading">
        <CardContent>
          <Typography component="h2" variant="h4" id="account-status-heading">Trạng thái tài khoản</Typography>
          <Typography variant="body2" color="text.secondary">Tài khoản được bật và đã khóa theo vai trò</Typography>
          {loading ? (
            <Skeleton variant="rounded" height={164} sx={{ mt: 2.5 }} aria-hidden />
          ) : !data ? (
            <ChartMessage>Chưa có số liệu trạng thái tài khoản.</ChartMessage>
          ) : (
            <Box component="ul" role="list" className="account-status-list" aria-label="Trạng thái theo vai trò">
              {roles.map((role) => {
                const hasStatus = hasAccountStatus(role.total, role.active, role.locked);
                const activeShare = hasStatus && role.total > 0 ? role.active / role.total : null;
                return (
                  <li key={role.tone}>
                    <Box className="account-status-heading">
                      <Typography component="h3" variant="body2" sx={{ fontWeight: 800 }}>{role.label}</Typography>
                      {activeShare !== null && (
                        <span className="account-status-share">{formatShare(activeShare)} được bật</span>
                      )}
                    </Box>
                    {activeShare !== null ? (
                      <>
                        <Box className="account-status-bar" aria-hidden>
                          <span className="account-status-bar-active" style={{ width: `${activeShare * 100}%` }} />
                          <span className="account-status-bar-locked" style={{ width: `${role.locked / role.total * 100}%` }} />
                        </Box>
                        <Box className="account-status-counts">
                          <span><strong>{COUNT_FORMAT.format(role.active)}</strong> được bật</span>
                          <span><strong>{COUNT_FORMAT.format(role.locked)}</strong> đã khóa</span>
                        </Box>
                      </>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        {hasStatus ? 'Chưa có tài khoản.' : 'Số liệu trạng thái chưa nhất quán.'}
                      </Typography>
                    )}
                  </li>
                );
              })}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
