import { useQuery } from '@tanstack/react-query';
import { Box, Card, CardContent, Chip, Skeleton, Typography } from '@mui/material';
import { apiClient } from '../../services/api/apiClient';
import { RequestError } from '../common/RequestError';
import { isDashboardCount } from './dashboardCounts';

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
  return (
    (numerator === null && denominator === null) ||
    (isDashboardCount(numerator) && isDashboardCount(denominator) && numerator <= denominator)
  );
}

function readWeeks(response: { weeks: LearningWeek[] } | undefined) {
  if (!Array.isArray(response?.weeks) || response.weeks.length !== 8) return null;
  let previous = 0;
  for (const week of response.weeks) {
    if (!week || typeof week.weekStart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(week.weekStart)) return null;
    const date = new Date(week.weekStart);
    if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== week.weekStart || date.getUTCDay() !== 1) return null;
    if (previous && +date - previous !== 604_800_000) return null;
    if (
      !isDashboardCount(week.quizSubmitters) ||
      !validCohort(week.answeredWithinSevenDays, week.newAccounts) ||
      !validCohort(week.returnedNextWeek, week.firstQuizSubmitters)
    ) {
      return null;
    }
    previous = +date;
  }
  return response.weeks;
}

function summarizeCohort(weeks: LearningWeek[], numKey: 'answeredWithinSevenDays' | 'returnedNextWeek', denKey: 'newAccounts' | 'firstQuizSubmitters') {
  let num = 0;
  let den = 0;
  let observedWeeks = 0;
  let pendingWeeks = 0;
  for (const w of weeks) {
    const n = w[numKey];
    const d = w[denKey];
    if (n === null || d === null) {
      pendingWeeks++;
    } else {
      observedWeeks++;
      num += n;
      den += d;
    }
  }
  return { num, den, observedWeeks, pendingWeeks };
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
  const rawMax = weeks ? Math.max(0, ...weeks.map((w) => w.quizSubmitters)) : 0;
  const yMax = rawMax <= 4 ? 4 : Math.ceil(rawMax / 4) * 4;
  const ticks = [yMax, Math.round(yMax * 0.75), Math.round(yMax * 0.5), Math.round(yMax * 0.25), 0];

  const activation = weeks ? summarizeCohort(weeks, 'answeredWithinSevenDays', 'newAccounts') : null;
  const retention = weeks ? summarizeCohort(weeks, 'returnedNextWeek', 'firstQuizSubmitters') : null;
  const pendingCount = (activation?.pendingWeeks ?? 0) + (retention?.pendingWeeks ?? 0);

  return (
    <Box sx={{ mb: 2.25 }}>
      <RequestError error={result.error} retry={() => { void result.refetch(); }} />

      {result.isLoading ? (
        <Box className="dashboard-columns">
          <Skeleton variant="rounded" height={240} />
          <Skeleton variant="rounded" height={240} />
        </Box>
      ) : !weeks && !result.isPending && !result.isError ? (
        <Card>
          <CardContent>
            <Typography variant="body2" color="text.secondary">
              Dữ liệu tương tác theo tuần chưa đầy đủ.
            </Typography>
          </CardContent>
        </Card>
      ) : (
        weeks && (
          <Box className="dashboard-columns" aria-busy={result.isFetching}>
            {/* Left: Weekly Quiz Submitters Bar Chart */}
            <Card component="section" aria-labelledby="quiz-submitters-heading">
              <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                <Typography component="h2" variant="h4" id="quiz-submitters-heading" sx={{ color: '#111638' }}>
                  Học sinh nộp Quiz
                </Typography>
                <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
                  Số học sinh có lượt nộp trong từng tuần (8 tuần đã kết thúc, giờ Việt Nam).
                </Typography>

                <div className="mvk-chart" role="img" aria-label="Biểu đồ học sinh nộp Quiz trong 8 tuần">
                  <div className="mvk-chart-axis" aria-hidden="true">
                    {ticks.map((t, i) => (
                      <span key={i}>{countFormat.format(t)}</span>
                    ))}
                  </div>
                  <div className="mvk-chart-columns">
                    {weeks.map((week, idx) => {
                      const pct = yMax > 0 ? (week.quizSubmitters / yMax) * 100 : 0;
                      const isLast = idx === weeks.length - 1;
                      const label = dateFormat.format(new Date(week.weekStart));
                      return (
                        <div
                          key={week.weekStart}
                          className="mvk-bar-slot"
                          data-highlight={isLast ? 'true' : undefined}
                          title={`Tuần ${label}: ${countFormat.format(week.quizSubmitters)} học sinh`}
                        >
                          <div className="mvk-bar" style={{ '--bar': `${pct}%` } as React.CSSProperties}>
                            <span className="mvk-bar-val">{countFormat.format(week.quizSubmitters)}</span>
                          </div>
                          <span className="mvk-bar-xlab">{label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Right: Activation & Retention Cohort Table */}
            <Card component="section" aria-labelledby="quiz-cohort-heading">
              <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                <Typography component="h2" variant="h4" id="quiz-cohort-heading" sx={{ color: '#111638' }}>
                  Quay lại luyện và bắt đầu học
                </Typography>
                <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25, mb: 1.75 }}>
                  Tổng hợp trên các tuần đã đủ thời gian quan sát trong cửa sổ 8 tuần.
                </Typography>

                <Box sx={{ overflowX: 'auto' }}>
                  <Box
                    component="table"
                    aria-label="Chỉ số bắt đầu học và quay lại luyện Quiz"
                    sx={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '0.84rem', minWidth: 320 }}
                  >
                    <thead>
                      <tr>
                        <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '8px 0 0 0' }}>
                          Chỉ số
                        </Box>
                        <Box component="th" scope="col" sx={{ textAlign: 'right', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '0 8px 0 0' }}>
                          Kết quả
                        </Box>
                      </tr>
                    </thead>
                    <tbody>
                      <Box component="tr" sx={{ '& td': { borderBottom: '1px solid #ECEBF7' } }}>
                        <Box component="td" sx={{ py: 1.25, px: 1.25, color: '#111638' }}>
                          Nộp Quiz trong 7 ngày sau tạo tài khoản
                        </Box>
                        <Box component="td" sx={{ py: 1.25, px: 1.25, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {!activation || activation.observedWeeks === 0 ? (
                            <Chip size="small" label="Chưa đủ thời gian quan sát" sx={{ bgcolor: '#EDF0F7', color: '#46516B' }} />
                          ) : activation.den === 0 ? (
                            <Typography variant="caption" color="text.secondary">Không có học sinh trong nhóm</Typography>
                          ) : (
                            `${countFormat.format(activation.num)}/${countFormat.format(activation.den)} · ${percentFormat.format(activation.num / activation.den)}`
                          )}
                        </Box>
                      </Box>

                      <Box component="tr" sx={{ '& td': { borderBottom: '1px solid #ECEBF7' } }}>
                        <Box component="td" sx={{ py: 1.25, px: 1.25, color: '#111638' }}>
                          Quay lại tuần kế tiếp sau lượt nộp đầu
                        </Box>
                        <Box component="td" sx={{ py: 1.25, px: 1.25, textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {!retention || retention.observedWeeks === 0 ? (
                            <Chip size="small" label="Chưa đủ thời gian quan sát" sx={{ bgcolor: '#EDF0F7', color: '#46516B' }} />
                          ) : retention.den === 0 ? (
                            <Typography variant="caption" color="text.secondary">Không có học sinh trong nhóm</Typography>
                          ) : (
                            `${countFormat.format(retention.num)}/${countFormat.format(retention.den)} · ${percentFormat.format(retention.num / retention.den)}`
                          )}
                        </Box>
                      </Box>

                      <Box component="tr">
                        <Box component="td" sx={{ py: 1.25, px: 1.25, color: '#111638' }}>
                          Nhóm chưa đủ thời gian theo dõi
                        </Box>
                        <Box component="td" sx={{ py: 1.25, px: 1.25, textAlign: 'right' }}>
                          <Chip
                            size="small"
                            label={pendingCount > 0 ? 'Đang quan sát' : 'Đã đủ cửa sổ'}
                            sx={{ bgcolor: '#EDF0F7', color: '#46516B', fontWeight: 700 }}
                          />
                        </Box>
                      </Box>
                    </tbody>
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Box>
        )
      )}
    </Box>
  );
}
