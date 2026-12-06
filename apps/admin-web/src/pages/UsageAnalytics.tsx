import { Box, Button, Card, CardContent, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import { RequestError } from '../components/common/RequestError';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/api/apiClient';
import './usageAnalytics.css';

const periods = [7, 30, 90] as const;
const count = new Intl.NumberFormat('vi-VN');
const minutes = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const dateLabel = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });

interface UsageTotal {
  studentDays: number;
  elapsedMillis: number;
}

interface UsageAnalyticsResponse {
  parentControls: {
    students: number;
    pinConfigured: number;
    appOnly: number;
    gameOnly: number;
    both: number;
    neither: number;
  };
  days: Array<{ date: string; app?: UsageTotal | null; game?: UsageTotal | null }>;
  appDuration: {
    studentDays: number;
    zero: number;
    under30: number;
    from30To60: number;
    from60To120: number;
    atLeast120: number;
  };
}

function average(total: UsageTotal) {
  return total.elapsedMillis / total.studentDays / 60_000;
}

function AverageUsage({ total, max, game }: { total?: UsageTotal | null; max: number; game?: boolean }) {
  if (!total?.studentDays) return 'Chưa ghi nhận';
  const value = average(total);
  return (
    <>
      {value > 0 && value < 0.01 ? '< 0,01' : minutes.format(value)} phút
      <small>{count.format(total.studentDays)} lượt học sinh theo ngày</small>
      <div className="usage-analytics-track" aria-hidden="true">
        <span className={game ? 'usage-analytics-game-bar' : undefined} style={{ width: `${max ? value / max * 100 : 0}%` }} />
      </div>
    </>
  );
}

export function UsageAnalytics() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<(typeof periods)[number]>(7);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['admin-usage-analytics', user?.userId, period],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<UsageAnalyticsResponse>('/admin/usage-analytics', {
        params: { days: period }, signal,
      });
      return data;
    },
  });

  const parent = data?.parentControls;
  const days = data?.days ?? [];
  const max = Math.max(0, ...days.flatMap(({ app, game }) => [app?.studentDays ? average(app) : 0, game?.studentDays ? average(game) : 0]));
  const hasUsage = days.some(day => Boolean(day.app?.studentDays || day.game?.studentDays));
  const duration = data?.appDuration;
  const durationBins = duration ? [
    { label: '0 phút', value: duration.zero },
    { label: 'Trên 0 đến dưới 30 phút', value: duration.under30 },
    { label: '30 đến dưới 60 phút', value: duration.from30To60 },
    { label: '60 đến dưới 120 phút', value: duration.from60To120 },
    { label: 'Từ 120 phút', value: duration.atLeast120 },
  ] : [];

  return (
    <Box>
      <AdminTopbar title="Thời gian sử dụng và phụ huynh" />
      <PageContent>
        <PageHeader
          title="Thời gian sử dụng và phụ huynh"
          description="Mức sử dụng MathVisionKid và tình hình thiết lập kiểm soát phụ huynh trên toàn hệ thống."
        />
        <RequestError error={error} retry={() => void refetch()} />
        {isPending && <Typography role="status">Đang tải số liệu sử dụng và kiểm soát phụ huynh…</Typography>}
        {parent && (
          <Card component="section" aria-labelledby="usage-parent-heading" sx={{ mb: 2 }}>
            <CardContent>
              <Typography component="h2" id="usage-parent-heading" variant="h4">Kiểm soát phụ huynh</Typography>
              <Typography variant="body2" sx={{ mt: 0.5 }}>
                Đã thiết lập PIN cho {count.format(parent.pinConfigured)} trong {count.format(parent.students)} hồ sơ học sinh.
              </Typography>
              <dl className="usage-analytics-controls">
                <div><dt>Chỉ giới hạn tổng thời gian</dt><dd>{count.format(parent.appOnly)}</dd></div>
                <div><dt>Chỉ giới hạn trò chơi</dt><dd>{count.format(parent.gameOnly)}</dd></div>
                <div><dt>Có cả hai giới hạn</dt><dd>{count.format(parent.both)}</dd></div>
                <div><dt>Chưa đặt giới hạn</dt><dd>{count.format(parent.neither)}</dd></div>
              </dl>
            </CardContent>
          </Card>
        )}
        <Card component="section" aria-labelledby="usage-time-heading">
          <CardContent>
            <Typography component="h2" id="usage-time-heading" variant="h4">Thời gian sử dụng theo ngày</Typography>
            <Typography variant="body2" sx={{ mt: 0.5, mb: 2 }}>
              Trung bình theo hồ sơ có bản ghi trong ngày, tính theo giờ Việt Nam và chỉ gồm các ngày đã kết thúc.
              Thời gian trò chơi nằm trong tổng thời gian sử dụng.
            </Typography>
            <Box role="group" aria-label="Khoảng thời gian sử dụng" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
              {periods.map(days => (
                <Button key={days} variant={period === days ? 'contained' : 'outlined'} aria-pressed={period === days} onClick={() => setPeriod(days)}>
                  {days} ngày
                </Button>
              ))}
            </Box>
            {duration && (
              <Box component="section" aria-labelledby="usage-distribution-heading" sx={{ mb: 3 }}>
                <Typography component="h3" id="usage-distribution-heading" variant="h5">Phân bố tổng thời gian sử dụng</Typography>
                {duration.studentDays > 0 ? (
                  <>
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {count.format(duration.studentDays)} lượt học sinh theo ngày. Mỗi bản ghi của một học sinh trong một ngày được tính một lượt.
                    </Typography>
                    <dl className="usage-analytics-histogram">
                      {durationBins.map(({ label, value }) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>
                            <div className="usage-analytics-track" aria-hidden="true">
                              <span style={{ width: `${value / duration.studentDays * 100}%` }} />
                            </div>
                            <span>{count.format(value)}</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </>
                ) : <Typography variant="body2" sx={{ mt: 0.5 }}>Chưa có bản ghi tổng thời gian sử dụng trong khoảng đã chọn.</Typography>}
              </Box>
            )}
            {data && (hasUsage ? (
              <table className="usage-analytics-table">
                <caption>Thời lượng trung bình và số lượt học sinh được ghi nhận</caption>
                <thead><tr><th scope="col">Ngày</th><th scope="col">Toàn ứng dụng</th><th scope="col">Trò chơi</th></tr></thead>
                <tbody>
                  {days.map(day => (
                    <tr key={day.date}>
                      <th scope="row"><time dateTime={day.date}>{dateLabel.format(new Date(day.date))}</time></th>
                      <td><AverageUsage total={day.app} max={max} /></td>
                      <td><AverageUsage total={day.game} max={max} game /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Typography role="status" color="text.secondary">Chưa ghi nhận thời gian sử dụng trong khoảng đã chọn.</Typography>)}
          </CardContent>
        </Card>
      </PageContent>
    </Box>
  );
}
