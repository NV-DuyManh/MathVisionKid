import { Box, Card, CardContent, Skeleton, Typography } from '@mui/material';
import PeopleOutline from '@mui/icons-material/PeopleAltOutlined';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import { RequestError } from '../components/common/RequestError';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/api/apiClient';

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

function AverageUsage({ total }: { total?: UsageTotal | null }) {
  if (!total?.studentDays) {
    return <Typography component="span" variant="body2" color="text.secondary">Chưa ghi nhận</Typography>;
  }
  const value = average(total);
  const formatted = value > 0 && value < 0.01 ? '< 0,01' : minutes.format(value);
  return (
    <Typography component="span" variant="body2" sx={{ color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
      <strong>{formatted} phút</strong> · {count.format(total.studentDays)} lượt
    </Typography>
  );
}

export function UsageAnalytics() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<(typeof periods)[number]>(7);

  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: ['admin-usage-analytics', user?.userId, period],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<UsageAnalyticsResponse>('/admin/usage-analytics', {
        params: { days: period },
        signal,
      });
      return data;
    },
  });

  const parent = data?.parentControls;
  const days = data?.days ?? [];
  const hasUsage = days.some((day) => Boolean(day.app?.studentDays || day.game?.studentDays));
  const duration = data?.appDuration;
  const durationBins = duration
    ? [
        { label: '0 phút', value: duration.zero },
        { label: 'Trên 0 đến dưới 30 phút', value: duration.under30 },
        { label: '30 đến dưới 60 phút', value: duration.from30To60 },
        { label: '60 đến dưới 120 phút', value: duration.from60To120 },
        { label: 'Từ 120 phút', value: duration.atLeast120 },
      ]
    : [];
  const maxBin = Math.max(1, ...durationBins.map((b) => b.value));

  const kpis = [
    { label: 'Học sinh', value: parent?.students, desc: 'Phạm vi thống kê', icon: PeopleOutline },
    { label: 'Đã thiết lập PIN', value: parent?.pinConfigured, desc: 'Góc phụ huynh', icon: ShieldOutlined },
    {
      label: 'Có giới hạn ứng dụng',
      value: parent ? parent.appOnly + parent.both : undefined,
      desc: 'Gồm nhóm bật cả hai',
      icon: ScheduleOutlined,
    },
    {
      label: 'Có giới hạn trò chơi',
      value: parent ? parent.gameOnly + parent.both : undefined,
      desc: 'Gồm nhóm bật cả hai',
      icon: LockOutlined,
    },
  ];

  return (
    <Box>
      <AdminTopbar title="Sử dụng & phụ huynh" />
      <PageContent>
        <PageHeader
          title="Sử dụng & phụ huynh"
          description="Theo dõi thời lượng trên ứng dụng, thời lượng chơi và giới hạn phụ huynh."
        />

        <RequestError error={error} retry={() => void refetch()} />

        {/* Row 1: 4 Parent Control KPI Cards */}
        <Box className="metric-grid" sx={{ mb: 2.25 }} aria-busy={isFetching}>
          {kpis.map(({ label, value, desc, icon: Icon }) => (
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
                    {isPending ? <Skeleton width={56} /> : value !== undefined ? count.format(value) : '—'}
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#5A6282' }}>
                    {desc}
                  </Typography>
                </Box>
              </CardContent>
            </Card>
          ))}
        </Box>

        {/* Row 2: Daily Usage Table + Duration Distribution */}
        <Box className="dashboard-columns" sx={{ mb: 2.25 }} aria-busy={isFetching}>
          <Card component="section" aria-labelledby="usage-time-heading">
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap', mb: 1.75 }}>
                <Box>
                  <Typography component="h2" id="usage-time-heading" variant="h4" sx={{ color: '#111638' }}>
                    Thời gian sử dụng theo ngày
                  </Typography>
                  <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
                    Số phút bình quân trên mỗi lượt học sinh theo ngày (giờ Việt Nam, các ngày đã kết thúc). Thời gian trò chơi nằm trong tổng thời gian ứng dụng.
                  </Typography>
                </Box>
                <div className="mvk-seg" role="group" aria-label="Khoảng thời gian sử dụng">
                  {periods.map((d) => (
                    <button key={d} type="button" aria-pressed={period === d} onClick={() => setPeriod(d)}>
                      {d} ngày
                    </button>
                  ))}
                </div>
              </Box>

              {isPending ? (
                <Skeleton variant="rounded" height={240} />
              ) : data && hasUsage ? (
                <Box sx={{ overflowX: 'auto' }}>
                  <Box
                    component="table"
                    aria-label="Thời gian sử dụng theo ngày"
                    sx={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '0.84rem', minWidth: 420 }}
                  >
                    <thead>
                      <tr>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '8px 0 0 0' }}>
                          Ngày
                        </Box>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700 }}>
                          Dùng ứng dụng
                        </Box>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '0 8px 0 0' }}>
                          Chơi trò chơi
                        </Box>
                      </tr>
                    </thead>
                    <tbody>
                      {days.map((day) => (
                        <Box
                          component="tr"
                          key={day.date}
                          sx={{ '& td, & th': { borderBottom: '1px solid #ECEBF7' }, '&:last-child td, &:last-child th': { borderBottom: 0 } }}
                        >
                          <Box component="th" scope="row" sx={{ textAlign: 'left', py: 1.15, px: 1.5, fontWeight: 600, color: '#111638', whiteSpace: 'nowrap' }}>
                            <time dateTime={day.date}>{dateLabel.format(new Date(day.date))}</time>
                          </Box>
                          <Box component="td" sx={{ py: 1.15, px: 1.5 }}>
                            <AverageUsage total={day.app} />
                          </Box>
                          <Box component="td" sx={{ py: 1.15, px: 1.5 }}>
                            <AverageUsage total={day.game} />
                          </Box>
                        </Box>
                      ))}
                    </tbody>
                  </Box>
                </Box>
              ) : (
                !error && (
                  <Typography role="status" variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                    Chưa ghi nhận thời gian sử dụng trong khoảng đã chọn.
                  </Typography>
                )
              )}
            </CardContent>
          </Card>

          <Card component="section" aria-labelledby="usage-distribution-heading">
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Typography component="h2" id="usage-distribution-heading" variant="h4" sx={{ color: '#111638' }}>
                Phân bố tổng thời gian sử dụng
              </Typography>
              <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25, mb: 1.75 }}>
                Đơn vị: lượt học sinh theo ngày trong kỳ đã chọn.
              </Typography>

              {isPending ? (
                <Skeleton variant="rounded" height={200} />
              ) : duration && duration.studentDays > 0 ? (
                <Box sx={{ overflowX: 'auto' }}>
                  <Box
                    component="table"
                    aria-label="Phân bố tổng thời gian sử dụng"
                    sx={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '0.84rem', minWidth: 320 }}
                  >
                    <thead>
                      <tr>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '8px 0 0 0' }}>
                          Thời lượng
                        </Box>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, width: '36%' }}>
                          Phân bố
                        </Box>
                        <Box component="th" scope="col" sx={{ textAlign: 'right', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '0 8px 0 0' }}>
                          Lượt
                        </Box>
                      </tr>
                    </thead>
                    <tbody>
                      {durationBins.map(({ label, value }) => (
                        <Box
                          component="tr"
                          key={label}
                          sx={{ '& td, & th': { borderBottom: '1px solid #ECEBF7' }, '&:last-child td, &:last-child th': { borderBottom: 0 } }}
                        >
                          <Box component="th" scope="row" sx={{ textAlign: 'left', py: 1.2, px: 1.25, fontWeight: 500, color: '#111638' }}>
                            {label}
                          </Box>
                          <Box component="td" sx={{ py: 1.2, px: 1.25 }}>
                            <span className="mvk-track" aria-hidden="true">
                              <i style={{ width: `${Math.round((value / maxBin) * 100)}%` }} />
                            </span>
                          </Box>
                          <Box component="td" sx={{ textAlign: 'right', py: 1.2, px: 1.25, fontWeight: 700, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                            {count.format(value)}
                          </Box>
                        </Box>
                      ))}
                    </tbody>
                  </Box>
                </Box>
              ) : (
                !error && (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                    Chưa có bản ghi tổng thời gian sử dụng trong khoảng đã chọn.
                  </Typography>
                )
              )}
            </CardContent>
          </Card>
        </Box>

        {/* Row 3: Parental Controls Breakdown Table */}
        {parent && (
          <Card component="section" aria-labelledby="usage-parent-heading">
            <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
              <Typography component="h2" id="usage-parent-heading" variant="h4" sx={{ color: '#111638' }}>
                Kiểm soát phụ huynh
              </Typography>
              <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25, mb: 1.75 }}>
                Cấu hình giới hạn hiện tại, theo nhóm không trùng nhau.
              </Typography>

              <Box sx={{ overflowX: 'auto' }}>
                <Box
                  component="table"
                  aria-label="Cấu hình giới hạn phụ huynh"
                  sx={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '0.84rem', minWidth: 520 }}
                >
                  <thead>
                    <tr>
                      <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '8px 0 0 0' }}>
                        Chỉ giới hạn ứng dụng
                      </Box>
                      <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700 }}>
                        Chỉ giới hạn trò chơi
                      </Box>
                      <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700 }}>
                        Giới hạn cả hai
                      </Box>
                      <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '0 8px 0 0' }}>
                        Chưa đặt giới hạn
                      </Box>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <Box component="td" sx={{ py: 1.4, px: 1.5, fontWeight: 700, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                        {count.format(parent.appOnly)}
                      </Box>
                      <Box component="td" sx={{ py: 1.4, px: 1.5, fontWeight: 700, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                        {count.format(parent.gameOnly)}
                      </Box>
                      <Box component="td" sx={{ py: 1.4, px: 1.5, fontWeight: 700, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                        {count.format(parent.both)}
                      </Box>
                      <Box component="td" sx={{ py: 1.4, px: 1.5, fontWeight: 700, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                        {count.format(parent.neither)}
                      </Box>
                    </tr>
                  </tbody>
                </Box>
              </Box>
            </CardContent>
          </Card>
        )}
      </PageContent>
    </Box>
  );
}
