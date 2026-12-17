import { Box, Card, CardContent, Skeleton, Typography } from '@mui/material';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import type { AdminDashboardResponse } from '../../types';
import { hasAccountStatus, isDashboardCount } from './dashboardCounts';

const COUNT_FORMAT = new Intl.NumberFormat('vi-VN');
const PERCENT_FORMAT = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });

export function AccountCharts({
  data,
  loading,
  refreshing,
  centerMode = 'total',
}: {
  data: AdminDashboardResponse | undefined;
  loading: boolean;
  refreshing: boolean;
  centerMode?: 'total' | 'percent';
}) {
  const hasStatus =
    data &&
    hasAccountStatus(data.totalStudents, data.activeStudents, data.disabledStudents) &&
    hasAccountStatus(data.totalTeachers, data.activeTeachers, data.disabledTeachers);

  const activeTotal = hasStatus ? data.activeStudents + data.activeTeachers : null;
  const lockedTotal = hasStatus ? data.disabledStudents + data.disabledTeachers : null;
  const total = activeTotal !== null && lockedTotal !== null ? activeTotal + lockedTotal : null;
  const activeShare = total && total > 0 && activeTotal !== null ? activeTotal / total : null;
  const roundedActiveShare = activeShare === null ? null : Math.round(activeShare * 1000) / 1000;
  const activePercent = activeShare !== null ? activeShare * 100 : 0;

  return (
    <Card component="section" aria-labelledby="account-status-heading" aria-busy={refreshing}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1.5 }}>
          <ScheduleOutlined sx={{ color: '#5834E8', fontSize: 21, mt: 0.25 }} aria-hidden />
          <Box>
            <Typography component="h2" variant="h4" id="account-status-heading" sx={{ color: '#111638' }}>
              Tình trạng tài khoản
            </Typography>
            <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
              {isDashboardCount(total)
                ? `Học sinh và giáo viên · Tổng ${COUNT_FORMAT.format(total)} tài khoản (không tính quản trị viên).`
                : 'Phạm vi học sinh và giáo viên (không tính tài khoản quản trị).'}
            </Typography>
          </Box>
        </Box>

        {loading ? (
          <Skeleton variant="rounded" height={164} sx={{ borderRadius: 2 }} aria-hidden />
        ) : !isDashboardCount(total) || activeTotal === null || lockedTotal === null ? (
          <Typography color="text.secondary" variant="body2" sx={{ py: 5, textAlign: 'center' }}>
            Chưa có số liệu tình trạng tài khoản.
          </Typography>
        ) : (
          <div className="mvk-donut-row">
            <div
              className="mvk-donut"
              aria-hidden="true"
              style={{
                background:
                  total === 0
                    ? '#E8E6F7'
                    : `conic-gradient(#5E40E4 0 ${activePercent}%, #DCDAF4 ${activePercent}% 100%)`,
              }}
            >
              <div className="mvk-donut-hole">
                {centerMode === 'percent' && activeShare !== null ? (
                  <>
                    <strong>{PERCENT_FORMAT.format(roundedActiveShare!)}</strong>
                    <small>Hoạt động</small>
                  </>
                ) : (
                  <>
                    <strong>{COUNT_FORMAT.format(total)}</strong>
                    <small>Tài khoản</small>
                  </>
                )}
              </div>
            </div>

            <div className="mvk-legend" role="group" aria-label="Chi tiết tình trạng tài khoản">
              <div className="mvk-legend-row">
                <span className="mvk-dot" style={{ background: '#5E40E4' }} aria-hidden="true" />
                <span>Hoạt động</span>
                <b>{COUNT_FORMAT.format(activeTotal)}{roundedActiveShare !== null && ` (${PERCENT_FORMAT.format(roundedActiveShare)})`}</b>
              </div>
              <div className="mvk-legend-row">
                <span className="mvk-dot" style={{ background: '#DCDAF4' }} aria-hidden="true" />
                <span>Bị khóa</span>
                <b>{COUNT_FORMAT.format(lockedTotal)}{roundedActiveShare !== null && ` (${PERCENT_FORMAT.format(1 - roundedActiveShare)})`}</b>
              </div>
              <Box sx={{ borderTop: '1px solid #ECEBF7', pt: 1 }} className="mvk-legend-row">
                <span style={{ color: '#4A5273' }}>Tổng</span>
                <b>{COUNT_FORMAT.format(total)}</b>
              </Box>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
