import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box, Card, CardContent, Skeleton, Typography } from '@mui/material';
import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import { adminService, type DashboardActivityDay } from '../../services/api/adminService';
import { RequestError } from '../common/RequestError';
import { isDashboardCount } from './dashboardCounts';

const periods = [7, 30, 90] as const;
const series = [
  { key: 'students', label: 'Học sinh' },
  { key: 'teachers', label: 'Giáo viên' },
  { key: 'classes', label: 'Lớp' },
] as const;

type SeriesKey = (typeof series)[number]['key'];

const countFormat = new Intl.NumberFormat('vi-VN');
const shortDate = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });

function readDays(response: { days: DashboardActivityDay[] } | undefined, length: number) {
  if (!Array.isArray(response?.days) || response.days.length !== length) return null;
  let previous = 0;
  for (const day of response.days) {
    if (!day || typeof day.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.date)) return null;
    const timestamp = Date.parse(day.date);
    if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== day.date) return null;
    if (previous && timestamp - previous !== 86_400_000) return null;
    if (!series.every(({ key }) => isDashboardCount(day[key]))) return null;
    previous = timestamp;
  }
  return response.days;
}

interface Bucket {
  label: string;
  rangeLabel: string;
  value: number;
}

function buildBuckets(days: DashboardActivityDay[], period: 7 | 30 | 90, key: SeriesKey): Bucket[] {
  if (period === 7) {
    return days.map((day) => {
      const lbl = shortDate.format(new Date(day.date));
      return { label: lbl, rangeLabel: lbl, value: day[key] };
    });
  }
  if (period === 30) {
    const chunkSizes = [7, 7, 7, 7, 2];
    const buckets: Bucket[] = [];
    let offset = 0;
    for (const size of chunkSizes) {
      const slice = days.slice(offset, offset + size);
      if (!slice.length) break;
      const first = shortDate.format(new Date(slice[0].date));
      const last = shortDate.format(new Date(slice[slice.length - 1].date));
      buckets.push({
        label: slice.length === 1 ? first : `${first}–${last}`,
        rangeLabel: `${first} đến ${last}`,
        value: slice.reduce((sum, d) => sum + d[key], 0),
      });
      offset += size;
    }
    return buckets;
  }
  // 90 days: group into 6 buckets of 15 days
  const buckets: Bucket[] = [];
  for (let i = 0; i < days.length; i += 15) {
    const slice = days.slice(i, i + 15);
    const first = shortDate.format(new Date(slice[0].date));
    const last = shortDate.format(new Date(slice[slice.length - 1].date));
    buckets.push({
      label: `${first}–${last}`,
      rangeLabel: `${first} đến ${last}`,
      value: slice.reduce((sum, d) => sum + d[key], 0),
    });
  }
  return buckets;
}

export function DashboardActivity({
  period,
  setPeriod,
}: {
  period: (typeof periods)[number];
  setPeriod: (period: (typeof periods)[number]) => void;
}) {
  const [category, setCategory] = useState<SeriesKey>('students');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);

  const activity = useQuery({
    queryKey: ['admin-dashboard-activity', period],
    queryFn: ({ signal }) => adminService.getDashboardActivity(period, signal),
  });

  const days = useMemo(() => readDays(activity.data, period), [activity.data, period]);
  const buckets = useMemo(() => (days ? buildBuckets(days, period, category) : []), [days, period, category]);

  const totalInPeriod = buckets.reduce((sum, b) => sum + b.value, 0);
  const rawMax = Math.max(0, ...buckets.map((b) => b.value));
  const yMax = rawMax <= 4 ? 4 : Math.ceil(rawMax / 4) * 4;
  const ticks = [yMax, Math.round(yMax * 0.75), Math.round(yMax * 0.5), Math.round(yMax * 0.25), 0];

  const peakIndex = useMemo(() => {
    if (!buckets.length) return -1;
    let maxIdx = buckets.length - 1;
    for (let i = 0; i < buckets.length; i++) {
      if (buckets[i].value > buckets[maxIdx].value) maxIdx = i;
    }
    return maxIdx;
  }, [buckets]);

  const activeIndex = selectedIndex !== null && selectedIndex < buckets.length ? selectedIndex : peakIndex;
  const activeBucket = activeIndex >= 0 ? buckets[activeIndex] : null;
  const categoryLabel = series.find((s) => s.key === category)?.label ?? '';

  return (
    <Card component="section" aria-labelledby="dashboard-activity-heading" aria-busy={activity.isFetching}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1.5, flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
            <BarChartOutlined sx={{ color: '#5834E8', fontSize: 22, mt: 0.25 }} aria-hidden />
            <Box>
              <Typography component="h2" variant="h4" id="dashboard-activity-heading" sx={{ color: '#111638' }}>
                Tài khoản và lớp mới
              </Typography>
              <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
                Số lượng tài khoản người dùng và lớp học được tạo mới theo kỳ.
              </Typography>
            </Box>
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: { xs: 'flex-start', sm: 'flex-end' }, gap: 1 }}>
            <div className="mvk-seg" role="group" aria-label="Khoảng thời gian">
              {periods.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={period === d}
                  onClick={() => {
                    setSelectedIndex(null);
                    setPeriod(d);
                  }}
                >
                  {d} ngày
                </button>
              ))}
            </div>
            <div className="mvk-seg" role="group" aria-label="Nhóm số liệu">
              {series.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => {
                    setSelectedIndex(null);
                    setCategory(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </Box>
        </Box>

        {activity.isLoading && <Skeleton variant="rounded" height={186} sx={{ mt: 2, borderRadius: 2 }} aria-hidden />}

        <Box sx={{ mt: 1 }}>
          <RequestError error={activity.error} retry={() => { void activity.refetch(); }} />
        </Box>

        {days && activity.isRefetchError && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Đang hiển thị kết quả từ lần tải thành công gần nhất của kỳ này.
          </Typography>
        )}

        {!days && !activity.isPending && !activity.isError && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Dữ liệu theo ngày chưa đầy đủ.
          </Typography>
        )}

        {days && (
          <>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
              <Typography variant="caption" sx={{ color: '#4A5273' }}>
                Tổng trong {period} ngày: <strong style={{ color: '#111638' }}>{countFormat.format(totalInPeriod)}</strong> {categoryLabel.toLocaleLowerCase('vi-VN')} mới
              </Typography>
              {activeBucket && totalInPeriod > 0 && (
                <Typography variant="caption" sx={{ color: '#5834E8', fontWeight: 700 }} role="status">
                  {activeBucket.rangeLabel}: {countFormat.format(activeBucket.value)} {categoryLabel.toLocaleLowerCase('vi-VN')}
                </Typography>
              )}
            </Box>

            {totalInPeriod === 0 ? (
              <Box sx={{ py: 5, textAlign: 'center', color: '#5A6282', bgcolor: '#FAF9FF', borderRadius: 2, mt: 2, border: '1px dashed #DFDEF5' }}>
                <Typography variant="body2">Không có {categoryLabel.toLocaleLowerCase('vi-VN')} mới được tạo trong {period} ngày qua.</Typography>
              </Box>
            ) : (
              <div className="mvk-chart" role="group" aria-label={`Biểu đồ ${categoryLabel} mới trong ${period} ngày`}>
                <div className="mvk-chart-axis" aria-hidden="true">
                  {ticks.map((tick, idx) => (
                    <span key={idx}>{countFormat.format(tick)}</span>
                  ))}
                </div>
                <div className="mvk-chart-columns">
                  {buckets.map((bucket, idx) => {
                    const pct = yMax > 0 ? Math.max(0, (bucket.value / yMax) * 100) : 0;
                    const highlighted = idx === activeIndex;
                    return (
                      <button
                        key={bucket.label}
                        type="button"
                        aria-pressed={highlighted}
                        aria-label={`${bucket.rangeLabel}: ${countFormat.format(bucket.value)} ${categoryLabel}`}
                        className="mvk-bar-slot"
                        data-highlight={highlighted ? 'true' : undefined}
                        onClick={() => setSelectedIndex(idx)}
                        onMouseEnter={() => setSelectedIndex(idx)}
                        title={`${bucket.rangeLabel}: ${countFormat.format(bucket.value)}`}
                      >
                        <span aria-hidden className="mvk-bar" style={{ '--bar': `${pct}%` } as React.CSSProperties}>
                          <span className="mvk-bar-val">{countFormat.format(bucket.value)}</span>
                        </span>
                        <span aria-hidden className="mvk-bar-xlab">{bucket.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
