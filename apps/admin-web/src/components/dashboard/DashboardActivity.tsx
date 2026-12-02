import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, CardContent, Skeleton, Typography } from '@mui/material';
import { adminService, type DashboardActivityDay } from '../../services/api/adminService';
import { RequestError } from '../common/RequestError';
import { isDashboardCount } from './dashboardCounts';
import './dashboardActivity.css';

const periods = [7, 30, 90] as const;
const series = [
  { key: 'students', label: 'Học sinh' },
  { key: 'teachers', label: 'Giáo viên' },
  { key: 'classes', label: 'Lớp học' },
] as const;
const countFormat = new Intl.NumberFormat('vi-VN');
const shortDate = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long', timeZone: 'UTC' });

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

export function DashboardActivity({ period, setPeriod }: {
  period: typeof periods[number];
  setPeriod: (period: typeof periods[number]) => void;
}) {
  const [category, setCategory] = useState<typeof series[number]['key']>('students');
  const [selected, setSelected] = useState<number | null>(null);
  const activity = useQuery({
    queryKey: ['admin-dashboard-activity', period],
    queryFn: ({ signal }) => adminService.getDashboardActivity(period, signal),
  });
  const days = readDays(activity.data, period);
  const index = Math.min(selected ?? period - 1, period - 1);
  const point = days?.[index];
  const label = series.find(({ key }) => key === category)?.label;
  const sum = days?.reduce((total, day) => total + day[category], 0);
  const maximum = days ? Math.max(...days.map(day => day[category]), 1) : 1;
  const selectedLabel = point ? fullDate.format(new Date(point.date)) : '';

  return (
    <Card component="section" className="dashboard-activity" aria-labelledby="dashboard-activity-heading" aria-busy={activity.isFetching}>
      <CardContent>
        <div className="activity-heading">
          <div>
            <Typography component="h2" variant="h4" id="dashboard-activity-heading">Tài khoản và lớp mới</Typography>
            <Typography variant="body2" color="text.secondary">Theo ngày tạo, giờ Việt Nam. Chỉ tính các bản ghi còn trong hệ thống.</Typography>
          </div>
          <div className="activity-switch" role="group" aria-label="Khoảng thời gian">
            {periods.map(days => (
              <Button key={days} size="small" aria-pressed={period === days} onClick={() => {
                setSelected(null);
                setPeriod(days);
              }}>{days} ngày</Button>
            ))}
          </div>
        </div>
        <div className="activity-switch activity-series" role="group" aria-label="Nhóm số liệu">
          {series.map(({ key, label: name }) => (
            <Button key={key} size="small" aria-pressed={category === key} onClick={() => setCategory(key)}>{name}</Button>
          ))}
        </div>
        {activity.isLoading && <Skeleton variant="rounded" height={215} aria-hidden />}
        <RequestError error={activity.error} retry={() => { void activity.refetch(); }} />
        {days && activity.isRefetchError && (
          <Typography variant="body2" color="text.secondary">Đang hiển thị kết quả từ lần tải thành công gần nhất của kỳ này.</Typography>
        )}
        {!days && !activity.isPending && !activity.isError && (
          <Typography variant="body2" color="text.secondary">Dữ liệu theo ngày chưa đầy đủ.</Typography>
        )}
        {days && point && sum !== undefined && (
          <div className="activity-body" data-series={category}>
            <div className="activity-summary">
              <span><strong>{countFormat.format(sum)}</strong> {label?.toLocaleLowerCase('vi-VN')} mới trong kỳ</span>
              {sum > 0 && <output htmlFor="activity-date"><b>{selectedLabel}</b><span>{countFormat.format(point[category])} {label?.toLocaleLowerCase('vi-VN')}</span></output>}
            </div>
            {sum === 0 ? (
              <Typography variant="body2" color="text.secondary" className="activity-empty">Không có bản ghi mới trong khoảng đã chọn.</Typography>
            ) : (
              <>
                <div className="activity-plot" aria-hidden>
                  <div className="activity-axis"><span>{countFormat.format(maximum)}</span><span>0</span></div>
                  <div className="activity-bars">
                    {days.map((day, i) => (
                      <div key={day.date} className="activity-bar-slot" data-selected={i === index}
                        onPointerEnter={event => { if (event.pointerType === 'mouse') setSelected(i); }}
                        onPointerDown={() => setSelected(i)}>
                        <span style={{ height: `${day[category] / maximum * 100}%` }} />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="activity-dates" aria-hidden>
                  <span>{shortDate.format(new Date(days[0].date))}</span>
                  <span>{shortDate.format(new Date(days[Math.floor(period / 2)].date))}</span>
                  <span>{shortDate.format(new Date(days[period - 1].date))}</span>
                </div>
                <label className="activity-slider" htmlFor="activity-date">
                  Chọn ngày xem chi tiết
                  <input id="activity-date" type="range" min={0} max={period - 1} value={index}
                    aria-valuetext={`${selectedLabel}, ${countFormat.format(point[category])} ${label}`}
                    onChange={event => setSelected(Number(event.currentTarget.value))} />
                </label>
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
