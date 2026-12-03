import { Card, CardContent, Skeleton, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api/apiClient';
import { RequestError } from '../common/RequestError';
import { isDashboardCount } from './dashboardCounts';
import './QuizOutcomes.css';

interface GradeOutcome {
  grade: number;
  firstGraded: number;
  firstIncorrect: number;
  completed: number;
  withoutSolution: number;
  withSolution: number;
  unknownSolution: number;
  observedForSevenDays: number;
  completedWithinSevenDays: number;
}

const counts = new Intl.NumberFormat('vi-VN');
const percentages = new Intl.NumberFormat('vi-VN', { style: 'percent', maximumFractionDigits: 1 });
const solutionCategories = [
  { key: 'withoutSolution', label: 'Chưa mở lời giải', color: '#0f766e' },
  { key: 'withSolution', label: 'Đã mở lời giải', color: '#6d28d9' },
  { key: 'unknownSolution', label: 'Chưa rõ', color: '#64748b' },
] as const;

function isValidOutcome(row: GradeOutcome, index: number) {
  return row?.grade === index + 1
    && isDashboardCount(row.firstGraded)
    && isDashboardCount(row.firstIncorrect)
    && row.firstIncorrect <= row.firstGraded
    && isDashboardCount(row.observedForSevenDays) && row.observedForSevenDays <= row.firstGraded
    && isDashboardCount(row.completedWithinSevenDays) && row.completedWithinSevenDays <= row.observedForSevenDays
    && isDashboardCount(row.completed)
    && solutionCategories.every(({ key }) => isDashboardCount(row[key]))
    && row.withoutSolution + row.withSolution + row.unknownSolution === row.completed;
}

export function QuizOutcomes() {
  const query = useQuery({
    queryKey: ['admin-quiz-outcomes'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<{ grades: GradeOutcome[] }>('/admin/learning/quiz-outcomes', { signal });
      if (!Array.isArray(data?.grades) || data.grades.length !== 5 || !data.grades.every(isValidOutcome)) {
        throw new Error('Invalid quiz outcome counts');
      }
      return data.grades;
    },
  });
  const grades = query.data ?? [];
  const hasFirstAnswers = grades.some(({ firstGraded }) => firstGraded > 0);
  const hasCompletions = grades.some(({ completed }) => completed > 0);

  return (
    <Card component="section" aria-labelledby="quiz-outcomes-heading" aria-busy={query.isFetching}>
      <CardContent>
        <Typography component="h2" variant="h4" id="quiz-outcomes-heading">Kết quả làm Quiz theo khối</Typography>
        <Typography variant="body2">
          Số liệu tính theo từng Quiz. Lượt chơi lại có thể đổi chủ đề của Quiz, nên lịch sử hiện tại chỉ hỗ trợ tổng hợp tin cậy theo khối.
        </Typography>
        {query.isPending && <Skeleton variant="rounded" height={230} sx={{ mt: 2 }} aria-hidden />}
        <RequestError error={query.error} retry={() => void query.refetch()} />
        {query.isSuccess && (
          <div className="quiz-outcomes-panels">
            <section aria-labelledby="quiz-first-answer-heading">
              <Typography component="h3" variant="h5" id="quiz-first-answer-heading">Trả lời sai ở lần chấm đầu tiên</Typography>
              <Typography variant="body2">Tính trên các Quiz có ít nhất một câu trả lời đã được chấm.</Typography>
              {hasFirstAnswers ? (
                <table className="quiz-outcomes-table" aria-labelledby="quiz-first-answer-heading">
                  <thead><tr><th scope="col">Khối</th><th scope="col">Tỷ lệ sai</th><th scope="col">Sai / Đã chấm</th></tr></thead>
                  <tbody>
                    {grades.map(({ grade, firstGraded, firstIncorrect }) => {
                      const rate = firstGraded > 0 ? firstIncorrect / firstGraded : null;
                      return (
                        <tr key={grade}>
                          <th scope="row">{grade}</th>
                          <td>
                            {rate === null ? '—' : (
                              <span className="quiz-outcomes-rate">
                                <span className="quiz-outcomes-track" aria-hidden><span style={{ width: `${rate * 100}%` }} /></span>
                                {percentages.format(rate)}
                              </span>
                            )}
                          </td>
                          <td>{counts.format(firstIncorrect)} / {counts.format(firstGraded)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : <Typography variant="body2" sx={{ mt: 2 }}>Chưa có câu trả lời được chấm.</Typography>}
            </section>
            <section className="quiz-outcomes-followup" aria-labelledby="quiz-followup-heading">
              <Typography component="h3" variant="h5" id="quiz-followup-heading">Hoàn thành trong 7 ngày</Typography>
              <Typography variant="body2">Từ lần đầu được chấm. Chỉ tính các Quiz đã đủ 7 ngày theo dõi.</Typography>
              {grades.some(({ observedForSevenDays }) => observedForSevenDays > 0) ? (
                <table className="quiz-outcomes-table" aria-labelledby="quiz-followup-heading">
                  <thead><tr><th scope="col">Khối</th><th scope="col">Tỷ lệ hoàn thành</th><th scope="col">Hoàn thành / Đã theo dõi</th></tr></thead>
                  <tbody>
                    {grades.map(({ grade, observedForSevenDays, completedWithinSevenDays }) => (
                      <tr key={grade}>
                        <th scope="row">{grade}</th>
                        <td>{observedForSevenDays === 0 ? '—' : (
                          <span className="quiz-outcomes-rate">
                            <span className="quiz-outcomes-track" aria-hidden><span style={{ width: `${completedWithinSevenDays / observedForSevenDays * 100}%` }} /></span>
                            {percentages.format(completedWithinSevenDays / observedForSevenDays)}
                          </span>
                        )}</td>
                        <td>{counts.format(completedWithinSevenDays)} / {counts.format(observedForSevenDays)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <Typography variant="body2" sx={{ mt: 2 }}>Chưa có Quiz đủ thời gian theo dõi.</Typography>}
            </section>
            <section aria-labelledby="quiz-completion-heading">
              <Typography component="h3" variant="h5" id="quiz-completion-heading">Hoàn thành trước hoặc sau khi mở lời giải</Typography>
              <Typography variant="body2">Tính ở lần hoàn thành đầu tiên. Nhóm chưa rõ gồm các lượt thiếu dữ liệu về việc mở lời giải.</Typography>
              {hasCompletions ? (
                <table className="quiz-outcomes-table" aria-labelledby="quiz-completion-heading">
                  <thead>
                    <tr>
                      <th scope="col">Khối</th>
                      {solutionCategories.map(({ key, label, color }) => (
                        <th scope="col" key={key}><span className="quiz-outcomes-swatch" aria-hidden style={{ backgroundColor: color }} />{label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {grades.map((row) => (
                      <tr key={row.grade}>
                        <th scope="row">{row.grade}</th>
                        {solutionCategories.map(({ key }) => <td key={key}>{counts.format(row[key])}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <Typography variant="body2" sx={{ mt: 2 }}>Chưa có Quiz hoàn thành.</Typography>}
            </section>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
