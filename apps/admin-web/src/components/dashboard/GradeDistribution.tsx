import { Button, Card, CardContent, Skeleton, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api/apiClient';
import { isDashboardCount } from './dashboardCounts';
import './GradeDistribution.css';

interface GradeCount {
  grade: number;
  students: number;
  classes: number;
}

const COUNT_FORMAT = new Intl.NumberFormat('vi-VN');
const METRICS = [
  { key: 'students', label: 'Học sinh' },
  { key: 'classes', label: 'Lớp học' },
] as const;

export function GradeDistribution() {
  const query = useQuery({
    queryKey: ['admin-dashboard-grades'],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<{ grades: GradeCount[] }>('/admin/dashboard/grades', { signal });
      const grades = data.grades;
      if (!Array.isArray(grades) || grades.length !== 5 || !grades.every((row, index) =>
        row?.grade === index + 1 && isDashboardCount(row.students) && isDashboardCount(row.classes))) {
        throw new Error('Invalid grade counts');
      }
      return grades;
    },
  });
  const grades = query.data ?? [];
  const hasGrades = grades.some(({ students, classes }) => students > 0 || classes > 0);

  return (
    <Card component="section" aria-labelledby="grade-distribution-heading" aria-busy={query.isFetching} sx={{ mb: 2 }}>
      <CardContent>
        <Typography component="h2" variant="h4" id="grade-distribution-heading">Phân bố theo khối</Typography>
        <Typography variant="body2">Số học sinh và lớp học từ khối 1 đến khối 5</Typography>
        {query.isPending && <Skeleton variant="rounded" height={148} sx={{ mt: 2 }} aria-hidden />}
        {query.isError && (
          <div className="grade-distribution-message" role="status">
            <Typography variant="body2">Không tải được số liệu theo khối.</Typography>
            <Button size="small" variant="outlined" onClick={() => void query.refetch()}>Thử lại</Button>
          </div>
        )}
        {query.isSuccess && (hasGrades ? (
          <table className="grade-distribution-table" aria-label="Số học sinh và lớp học theo khối">
            <caption>Màu đậm hơn biểu thị số lượng cao hơn trong cùng hàng.</caption>
            <thead>
              <tr>
                <th scope="col">Khối</th>
                {grades.map(({ grade }) => <th scope="col" key={grade}>{grade}</th>)}
              </tr>
            </thead>
            <tbody>
              {METRICS.map(({ key, label }) => {
                const highest = Math.max(1, ...grades.map((row) => row[key]));
                return (
                  <tr className={`grade-distribution-${key}`} key={key}>
                    <th scope="row">{label}</th>
                    {grades.map((row) => {
                      const intensity = row[key] === 0 ? 0 : 10 + 34 * row[key] / highest;
                      return (
                        <td key={row.grade} style={{ backgroundColor: `rgb(var(--grade-tint) / ${intensity}%)` }}>
                          {COUNT_FORMAT.format(row[key])}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Typography className="grade-distribution-message" variant="body2">Chưa có học sinh hoặc lớp học thuộc khối 1 đến khối 5.</Typography>
        ))}
      </CardContent>
    </Card>
  );
}
