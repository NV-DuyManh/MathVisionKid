import { Box, Button, Card, CardContent, Skeleton, Typography } from '@mui/material';
import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api/apiClient';
import { isDashboardCount } from './dashboardCounts';

interface GradeCount {
  grade: number;
  students: number;
  classes: number;
}

const COUNT_FORMAT = new Intl.NumberFormat('vi-VN');

export function GradeDistribution({ compact = false }: { compact?: boolean }) {
  const query = useQuery({
    queryKey: ['admin-dashboard-grades'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<{ grades: GradeCount[] }>('/admin/dashboard/grades', { signal });
      const grades = data.grades;
      if (
        !Array.isArray(grades) ||
        grades.length !== 5 ||
        !grades.every((row, index) => row?.grade === index + 1 && isDashboardCount(row.students) && isDashboardCount(row.classes))
      ) {
        throw new Error('Invalid grade counts');
      }
      return grades;
    },
  });

  const grades = query.data ?? [];
  const hasGrades = grades.some(({ students, classes }) => students > 0 || classes > 0);
  const maxStudents = Math.max(1, ...grades.map((g) => g.students));

  return (
    <Card component="section" aria-labelledby="grade-distribution-heading" aria-busy={query.isFetching}>
      <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, mb: 1.75 }}>
          {compact && <BarChartOutlined sx={{ color: '#5834E8', fontSize: 21, mt: 0.25 }} aria-hidden />}
          <Box>
            <Typography component="h2" variant="h4" id="grade-distribution-heading" sx={{ color: '#111638' }}>
              Phân bố theo khối
            </Typography>
            <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
              Số lượng học sinh và lớp học theo khối.
            </Typography>
          </Box>
        </Box>

        {query.isPending && <Skeleton variant="rounded" height={170} sx={{ borderRadius: 2 }} aria-hidden />}

        {query.isError && (
          <Box sx={{ py: 3, textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 1 }} role="status">
            <Typography variant="body2" color="text.secondary">
              Không tải được số liệu theo khối.
            </Typography>
            <Button size="small" variant="outlined" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          </Box>
        )}

        {query.isSuccess &&
          (hasGrades ? (
            <Box sx={{ overflowX: 'auto' }}>
              <Box
                component="table"
                aria-label="Số học sinh và lớp học theo khối"
                sx={{
                  width: '100%',
                  borderCollapse: 'separate',
                  borderSpacing: 0,
                  fontSize: '0.84rem',
                  minWidth: compact ? 280 : 480,
                }}
              >
                <thead>
                  <tr>
                    <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '8px 0 0 0', whiteSpace: 'nowrap' }}>
                      Khối
                    </Box>
                    <Box component="th" scope="col" sx={{ textAlign: 'left', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, width: compact ? '42%' : '52%' }}>
                      {compact ? '' : 'Phân bố học sinh'}
                    </Box>
                    <Box component="th" scope="col" sx={{ textAlign: 'right', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      Học sinh
                    </Box>
                    <Box component="th" scope="col" sx={{ textAlign: 'right', py: 1, px: 1.25, bgcolor: '#ECEAFA', color: '#111638', fontWeight: 700, borderRadius: '0 8px 0 0', whiteSpace: 'nowrap' }}>
                      Lớp học
                    </Box>
                  </tr>
                </thead>
                <tbody>
                  {grades.map((row) => {
                    const pct = Math.round((row.students / maxStudents) * 100);
                    return (
                      <Box component="tr" key={row.grade} sx={{ '& td, & th': { borderBottom: '1px solid #ECEBF7' }, '&:last-child td, &:last-child th': { borderBottom: 0 } }}>
                        <Box component="th" scope="row" sx={{ textAlign: 'left', py: 1.15, px: 1.25, fontWeight: 600, color: '#111638', whiteSpace: 'nowrap' }}>
                          Khối {row.grade}
                        </Box>
                        <Box component="td" sx={{ py: 1.15, px: 1.25 }}>
                          <span className="mvk-track" aria-hidden="true">
                            <i style={{ width: `${pct}%` }} />
                          </span>
                        </Box>
                        <Box component="td" sx={{ textAlign: 'right', py: 1.15, px: 1.25, fontWeight: 700, color: '#111638', fontVariantNumeric: 'tabular-nums' }}>
                          {COUNT_FORMAT.format(row.students)}
                        </Box>
                        <Box component="td" sx={{ textAlign: 'right', py: 1.15, px: 1.25, color: '#4A5273', fontVariantNumeric: 'tabular-nums' }}>
                          {COUNT_FORMAT.format(row.classes)}
                        </Box>
                      </Box>
                    );
                  })}
                </tbody>
              </Box>
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
              Chưa có học sinh hoặc lớp học thuộc khối 1 đến khối 5.
            </Typography>
          ))}
      </CardContent>
    </Card>
  );
}
