import { Box, Card, CardContent, Skeleton, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api/apiClient';
import { RequestError } from '../common/RequestError';
import { isDashboardCount } from './dashboardCounts';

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

function isValidOutcome(row: GradeOutcome, index: number) {
  return (
    row?.grade === index + 1 &&
    isDashboardCount(row.firstGraded) &&
    isDashboardCount(row.firstIncorrect) &&
    row.firstIncorrect <= row.firstGraded &&
    isDashboardCount(row.observedForSevenDays) &&
    row.observedForSevenDays <= row.firstGraded &&
    isDashboardCount(row.completedWithinSevenDays) &&
    row.completedWithinSevenDays <= row.observedForSevenDays &&
    isDashboardCount(row.completed) &&
    isDashboardCount(row.withoutSolution) &&
    isDashboardCount(row.withSolution) &&
    isDashboardCount(row.unknownSolution) &&
    row.withoutSolution + row.withSolution + row.unknownSolution === row.completed
  );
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

  return (
    <Card component="section" aria-labelledby="quiz-outcomes-heading" aria-busy={query.isFetching}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Typography component="h2" variant="h4" id="quiz-outcomes-heading" sx={{ color: '#111638' }}>
          Kết quả làm Quiz theo khối
        </Typography>
        <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25, mb: 1.75 }}>
          Tử số và mẫu số đi kèm mỗi tỷ lệ. Nhóm “Chưa rõ” gồm các lượt thiếu dữ liệu về việc mở lời giải.
        </Typography>

        {query.isPending && <Skeleton variant="rounded" height={200} sx={{ borderRadius: 2 }} aria-hidden />}
        <RequestError error={query.error} retry={() => void query.refetch()} />

        {query.isSuccess && (
          <Box sx={{ overflowX: 'auto' }}>
            <Box
              component="table"
              aria-label="Kết quả làm Quiz theo khối"
              sx={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, fontSize: '0.84rem', minWidth: 640 }}
            >
              <thead>
                <tr>
                  <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '8px 0 0 0' }}>
                    Khối
                  </Box>
                  <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700 }}>
                    Sai lần chấm đầu
                  </Box>
                  <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700 }}>
                    Hoàn thành trong 7 ngày
                  </Box>
                  <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1.1, px: 1.5, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '0 8px 0 0' }}>
                    Hoàn thành theo việc mở lời giải
                  </Box>
                </tr>
              </thead>
              <tbody>
                {grades.map((row) => {
                  const firstWrongText =
                    row.firstGraded > 0
                      ? `${counts.format(row.firstIncorrect)}/${counts.format(row.firstGraded)} · ${percentages.format(row.firstIncorrect / row.firstGraded)}`
                      : 'Chưa có câu trả lời được chấm';
                  const sevenDayText =
                    row.observedForSevenDays > 0
                      ? `${counts.format(row.completedWithinSevenDays)}/${counts.format(row.observedForSevenDays)} · ${percentages.format(row.completedWithinSevenDays / row.observedForSevenDays)}`
                      : 'Chưa đủ 7 ngày theo dõi';
                  const solutionText =
                    row.completed > 0
                      ? `${counts.format(row.withoutSolution)} chưa mở · ${counts.format(row.withSolution)} đã mở · ${counts.format(row.unknownSolution)} chưa rõ`
                      : 'Chưa có Quiz hoàn thành';

                  return (
                    <Box
                      component="tr"
                      key={row.grade}
                      sx={{ '& td, & th': { borderBottom: '1px solid #ECEBF7' }, '&:last-child td, &:last-child th': { borderBottom: 0 } }}
                    >
                      <Box component="th" scope="row" sx={{ textAlign: 'left', py: 1.25, px: 1.5, fontWeight: 700, color: '#111638', whiteSpace: 'nowrap' }}>
                        Khối {row.grade}
                      </Box>
                      <Box component="td" sx={{ py: 1.25, px: 1.5, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                        {firstWrongText}
                      </Box>
                      <Box component="td" sx={{ py: 1.25, px: 1.5, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                        {sevenDayText}
                      </Box>
                      <Box component="td" sx={{ py: 1.25, px: 1.5, color: '#4A5273', fontVariantNumeric: 'tabular-nums' }}>
                        {solutionText}
                      </Box>
                    </Box>
                  );
                })}
              </tbody>
            </Box>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
