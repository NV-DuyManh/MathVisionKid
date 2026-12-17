import { useState } from 'react';
import { Box, Card, CardContent, Skeleton, Tooltip, Typography } from '@mui/material';
import type { AdminDashboardResponse } from '../../types';
import { hasAccountStatus, isDashboardCount } from './dashboardCounts';

const COUNT_FORMAT = new Intl.NumberFormat('vi-VN');
const PERCENT_FORMAT = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });

function formatShare(share: number, roundedShare = share) {
  if (share > 0 && share < 0.001) return '<0,1%';
  if (share < 1 && share > 0.999) return '>99,9%';
  return PERCENT_FORMAT.format(roundedShare);
}

function ChartMessage({ children }: { children: string }) {
  return <Typography color="text.secondary" variant="body2" className="account-chart-message">{children}</Typography>;
}

export function AccountBreakdown({ data, loading, refreshing }: {
  data: AdminDashboardResponse | undefined;
  loading: boolean;
  refreshing: boolean;
}) {
  const [highlightedRole, setHighlightedRole] = useState<string | null>(null);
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
  // Give the second role the remaining tenths so displayed shares add up to 100%.
  const studentTenths = studentShare === null ? null : Math.round(studentShare * 1000);
  const centered = isDashboardCount(total) && total <= 99999;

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
              <Box className="account-ring">
                <Box
                  aria-hidden
                  className="account-donut"
                  data-highlight={highlightedRole}
                  style={studentShare === null ? undefined : {
                    background: `conic-gradient(var(--student-slice) ${studentShare * 100}%, var(--teacher-slice) 0%)`,
                  }}
                />
                {centered && <Box className="account-composition-total account-ring-total"><strong>{COUNT_FORMAT.format(total)}</strong><span>Tài khoản</span></Box>}
              </Box>
              <Box className="account-composition-details">
                {!centered && <Box className="account-composition-total"><strong>{COUNT_FORMAT.format(total)}</strong><span>Tài khoản</span></Box>}
                <Box component="ul" role="list" className="account-composition-legend" aria-label="Số tài khoản theo vai trò">
                  {roles.map((role) => (
                    <li key={role.tone}>
                      <Tooltip describeChild placement="top" title={`${COUNT_FORMAT.format(role.total)} trong ${COUNT_FORMAT.format(total)} tài khoản`}>
                        <button type="button" aria-pressed={highlightedRole === role.tone}
                          onClick={() => setHighlightedRole(current => current === role.tone ? null : role.tone)}>
                          <span className={`account-swatch account-swatch--${role.tone}`} aria-hidden />
                          <span className="account-composition-label">{role.label}</span>
                          <strong>{COUNT_FORMAT.format(role.total)}</strong>
                          {studentTenths !== null && (
                            <span className="account-composition-share">
                              {formatShare(role.total / total, (role.tone === 'student' ? studentTenths : 1000 - studentTenths) / 1000)}
                            </span>
                          )}
                        </button>
                      </Tooltip>
                    </li>
                  ))}
                </Box>
              </Box>
            </Box>
          )}
        </CardContent>
      </Card>

      <Card component="section" aria-labelledby="account-role-status-heading">
        <CardContent>
          <Typography component="h2" variant="h4" id="account-role-status-heading">Trạng thái tài khoản</Typography>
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
