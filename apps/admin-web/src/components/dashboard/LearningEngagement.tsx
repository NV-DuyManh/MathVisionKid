import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, Skeleton, Typography } from '@mui/material';
import { apiClient } from '../../services/api/apiClient';
import { RequestError } from '../common/RequestError';
import { isDashboardCount } from './dashboardCounts';
import './learningEngagement.css';

interface LearningWeek {
  weekStart: string;
  quizSubmitters: number;
  newAccounts: number | null;
  answeredWithinSevenDays: number | null;
  firstQuizSubmitters: number | null;
  returnedNextWeek: number | null;
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const countFormat = new Intl.NumberFormat('vi-VN');
const percentFormat = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });

function validCohort(numerator: number | null, denominator: number | null) {
  return numerator === null && denominator === null
    || isDashboardCount(numerator) && isDashboardCount(denominator) && numerator <= denominator;
}

function readWeeks(response: { weeks: LearningWeek[] } | undefined) {
  if (!Array.isArray(response?.weeks) || response.weeks.length !== 8) return null;
  let previous = 0;
  for (const week of response.weeks) {
    if (!week || typeof week.weekStart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week.weekStart)) return null;
    const date = new Date(week.weekStart);
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== week.weekStart || date.getUTCDay() !== 1) return null;
    if (previous && +date - previous !== 604_800_000) return null;
    if (!isDashboardCount(week.quizSubmitters)
        || !validCohort(week.answeredWithinSevenDays, week.newAccounts)
        || !validCohort(week.returnedNextWeek, week.firstQuizSubmitters)) return null;
    previous = +date;
  }
  return response.weeks;
}

function cohortPoint(numerator: number | null, denominator: number | null) {
  if (numerator === null || denominator === null) {
    return { label: 'Chưa đủ thời gian quan sát', fraction: null };
  }
  if (denominator === 0) return { label: 'Không có học sinh trong nhóm', fraction: null };
  const fraction = numerator / denominator;
  const count = `${countFormat.format(numerator)}/${countFormat.format(denominator)}`;
  return { label: `${percentFormat.format(fraction)} (${count})`, fraction };
}

export default function LearningEngagement() {
  const result = useQuery({
    queryKey: ['admin-learning-engagement'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<{ weeks: LearningWeek[] }>('/admin/dashboard/learning-engagement', { signal });
      return data;
    },
  });
  const weeks = readWeeks(result.data);

  return (
    <Card component="section" aria-labelledby="learning-engagement-heading" aria-busy={result.isFetching}>
      <CardContent className="learning-engagement">
        <Typography component="h2" variant="h4" id="learning-engagement-heading">Tương tác học tập</Typography>
        <Typography variant="body2" color="text.secondary">
          8 tuần đã kết thúc, từ thứ Hai theo giờ Việt Nam. Số liệu dựa trên lịch sử nộp Quiz hiện có, gồm cả câu đúng và sai.
          Lịch sử cũ có thể thiếu và số liệu chỉ phản ánh lượt nộp còn lưu.
        </Typography>
        {result.isLoading && <Skeleton variant="rounded" height={208} aria-hidden />}
        <RequestError error={result.error} retry={() => { void result.refetch(); }} />
        {!weeks && !result.isPending && !result.isError && (
          <Typography variant="body2" color="text.secondary">Dữ liệu tương tác theo tuần chưa đầy đủ.</Typography>
        )}
        {weeks && <EngagementCharts weeks={weeks} />}
      </CardContent>
    </Card>
  );
}

function EngagementCharts({ weeks }: { weeks: LearningWeek[] }) {
  const mostSubmitters = Math.max(1, ...weeks.map(week => week.quizSubmitters));
  const metrics = [
    {
      title: 'Học sinh nộp câu trả lời Quiz',
      line: true,
      description: 'Mỗi học sinh được tính một lần trong tuần.',
      point: (week: LearningWeek) => ({
        label: countFormat.format(week.quizSubmitters), fraction: week.quizSubmitters / mostSubmitters,
      }),
    },
    {
      title: 'Nộp Quiz đầu tiên trong 7 ngày',
      description: 'Trong số học sinh có tài khoản được tạo trong tuần, bao nhiêu em nộp câu trả lời đầu tiên trong vòng 7 ngày.',
      point: (week: LearningWeek) => cohortPoint(week.answeredWithinSevenDays, week.newAccounts),
    },
    {
      title: 'Quay lại nộp Quiz tuần sau',
      line: true,
      description: 'Trong số học sinh nộp câu trả lời lần đầu trong tuần, bao nhiêu em nộp tiếp vào tuần kế tiếp.',
      point: (week: LearningWeek) => cohortPoint(week.returnedNextWeek, week.firstQuizSubmitters),
    },
  ];

  return (
    <div className="engagement-charts">
      {metrics.map((metric, metricIndex) => (
        <section className="engagement-metric" key={metric.title}>
          <Typography component="h3" variant="h6">{metric.title}</Typography>
          <Typography variant="body2" color="text.secondary">{metric.description}</Typography>
          {metric.line && <WeekTrend values={weeks.map(week => metric.point(week).fraction)} />}
          <ul>
            {weeks.map(week => {
              const { label, fraction } = metric.point(week);
              return (
                <li key={week.weekStart} title={label}>
                  <time dateTime={week.weekStart}>{dateFormat.format(new Date(week.weekStart))}</time>
                  <span className="engagement-bar" data-series={metricIndex} aria-hidden>
                    {fraction !== null && <span style={{ width: `${fraction * 100}%` }} />}
                  </span>
                  <span>{label}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function WeekTrend({ values }: { values: (number | null)[] }) {
  const points = values.map((value, index) => value === null
    ? null
    : { x: 12 + index * (296 / (values.length - 1)), y: 68 - value * 56 });
  if (!points.some(Boolean)) return null;
  const path = points.map((point, index) => point
    ? `${points[index - 1] ? 'L' : 'M'}${point.x},${point.y}`
    : '').join(' ');

  return (
    <svg className="engagement-trend" viewBox="0 0 320 80" aria-hidden="true">
      <path d="M12,68 H308 M12,40 H308 M12,12 H308" fill="none" stroke="#ddd5f0" />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      {points.map((point, index) => point && <circle key={index} cx={point.x} cy={point.y} r="3" fill="#fff" stroke="currentColor" strokeWidth="2" />)}
    </svg>
  );
}
