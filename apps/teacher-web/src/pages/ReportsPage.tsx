import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControl,
  InputLabel,
  LinearProgress,
  MenuItem,
  Select,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Typography,
} from '@mui/material';
import DownloadOutlined from '@mui/icons-material/DownloadOutlined';
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import PercentOutlined from '@mui/icons-material/PercentOutlined';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Class, TeacherReportsResponse } from '../types';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import FilterBar from '../components/common/FilterBar';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';
import StatCard from '../components/common/StatCard';

const TOPIC_LABELS: Record<string, string> = {
  ADDITION: 'Phép cộng',
  SUBTRACTION: 'Phép trừ',
  MIXED: 'Tổng hợp',
};

function heatColor(score: number | null | undefined) {
  if (score == null) return { bgcolor: '#F6F7FB', color: '#5B6078' };
  if (score >= 80) return { bgcolor: '#E7F6EF', color: '#0B7A55' };
  if (score >= 60) return { bgcolor: '#FFF1C7', color: '#8A5A00' };
  return { bgcolor: '#FDE7E4', color: '#B42318' };
}

export default function ReportsPage() {
  const [reports, setReports] = useState<TeacherReportsResponse | null>(null);
  const [classes, setClasses] = useState<Class[]>([]);
  const [classId, setClassId] = useState('');
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [tab, setTab] = useState<'overview' | 'heatmap' | 'classes' | 'warnings'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cls, data] = await Promise.all([
        AppTeacherService.getClasses({ archived: 'active' }),
        AppTeacherService.getReports({ classId: classId || undefined, range }),
      ]);
      setClasses(cls);
      setReports(data);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được báo cáo kết quả học tập.');
    } finally {
      setLoading(false);
    }
  }, [classId, range]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await AppTeacherService.exportReportsCsv({ classId: classId || undefined, range });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `mathvision-report-${range}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể xuất tệp CSV.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Kết quả học tập & Cảnh báo sớm"
        description="Thống kê tiến độ, phân loại lỗi toán học, ma trận học sinh × chủ đề và cảnh báo sớm (không xuất ảnh gốc học sinh)."
        actions={
          <Button variant="contained" startIcon={<DownloadOutlined />} disabled={exporting || loading} onClick={handleExportCsv}>
            {exporting ? 'Đang xuất CSV…' : 'Xuất CSV'}
          </Button>
        }
      />

      <FilterBar>
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel id="rpt-class-label">Phạm vi lớp</InputLabel>
          <Select labelId="rpt-class-label" label="Phạm vi lớp" value={classId} onChange={(e) => setClassId(String(e.target.value))}>
            <MenuItem value="">Tất cả lớp phụ trách</MenuItem>
            {classes.map((c) => (
              <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel id="rpt-range-label">Khoảng thời gian</InputLabel>
          <Select labelId="rpt-range-label" label="Khoảng thời gian" value={range} onChange={(e) => setRange(e.target.value as '7d' | '30d' | '90d')}>
            <MenuItem value="7d">7 ngày gần đây</MenuItem>
            <MenuItem value="30d">30 ngày gần đây</MenuItem>
            <MenuItem value="90d">90 ngày gần đây</MenuItem>
          </Select>
        </FormControl>
      </FilterBar>

      {loading && <PageSkeleton />}
      {!loading && error && <ErrorState message={error} onRetry={loadReports} />}

      {!loading && !error && reports && (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
            <StatCard title="Tổng bài nộp" value={reports.totalSubmissions} description="Số bài nộp trong khoảng lọc" icon={<AssignmentOutlined />} />
            <StatCard title="Bài đã chốt điểm" value={reports.reviewedCount} description="Đã qua giáo viên duyệt" icon={<FactCheckOutlined />} tone="#E7F6EF" color="#0B7A55" />
            <StatCard
              title="Điểm trung bình"
              value={reports.averageScorePercent != null ? `${reports.averageScorePercent}%` : '–'}
              description="Điểm quy đổi phần trăm"
              icon={<PercentOutlined />}
              tone="#EEEBFD"
              color="#3B24B8"
            />
            <StatCard
              title="Học sinh cần chú ý"
              value={reports.activeWarningCount}
              description="Tín hiệu cảnh báo sớm"
              icon={<WarningAmberOutlined />}
              tone={reports.activeWarningCount > 0 ? '#FFF1C7' : '#F6F7FB'}
              color={reports.activeWarningCount > 0 ? '#8A5A00' : '#5B6078'}
            />
          </Box>

          <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0' }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
              <Tab label="Tiến độ & Lỗi thường gặp" value="overview" />
              <Tab label={`Ma trận Học sinh × Chủ đề (${reports.heatmap.length})`} value="heatmap" />
              <Tab label={`So sánh lớp (${reports.classComparison.length})`} value="classes" />
              <Tab label={`Cảnh báo sớm (${reports.earlyWarnings.length})`} value="warnings" />
            </Tabs>
          </Box>

          {tab === 'overview' && (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1.2fr 1fr' }, gap: 2 }}>
              <Card>
                <CardContent>
                  <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>Xu hướng nộp & chấm bài</Typography>
                  {reports.progressOverTime.length === 0 ? (
                    <EmptyState title="Chưa có bài nộp trong giai đoạn này" description="Biểu đồ tiến độ sẽ tự cập nhật khi có dữ liệu thật." />
                  ) : (
                    <Box sx={{ overflowX: 'auto' }}>
                      <Box component="svg" viewBox="0 0 600 220" sx={{ width: '100%', minWidth: 360, height: 220 }}>
                        {(() => {
                          const pts = reports.progressOverTime.slice(-14);
                          const maxVal = Math.max(1, ...pts.map((p) => p.submissions));
                          const barW = Math.max(12, Math.floor(520 / pts.length) - 8);
                          return pts.map((p, idx) => {
                            const x = 40 + idx * (520 / pts.length);
                            const hSub = Math.round((p.submissions / maxVal) * 150);
                            const hRev = Math.round((p.reviewed / maxVal) * 150);
                            return (
                              <g key={p.date}>
                                <rect x={x} y={175 - hSub} width={barW} height={hSub} rx={4} fill="#D4CCF8" />
                                <rect x={x} y={175 - hRev} width={barW} height={hRev} rx={4} fill="#4A2BD0" />
                                <text x={x + barW / 2} y={196} textAnchor="middle" fontSize="10" fill="#5B6078">
                                  {p.label}
                                </text>
                              </g>
                            );
                          });
                        })()}
                      </Box>
                      <Typography variant="caption" color="text.secondary">
                        Tím nhạt: Tổng bài nộp · Tím đậm: Bài đã giáo viên chốt điểm
                      </Typography>
                    </Box>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent>
                  <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>Nhóm lỗi toán học thường gặp</Typography>
                  {reports.errorBreakdown.length === 0 ? (
                    <EmptyState title="Chưa ghi nhận lỗi nổi bật" description="Các lỗi phát hiện từ bộ kiểm chứng cột dọc sẽ tổng hợp tại đây." />
                  ) : (
                    <Box sx={{ display: 'grid', gap: 1.5 }}>
                      {reports.errorBreakdown.map((errItem) => (
                        <Box key={errItem.label}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{errItem.label}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {errItem.count} lần ({errItem.percent}%)
                            </Typography>
                          </Box>
                          <LinearProgress variant="determinate" value={Math.min(100, errItem.percent)} sx={{ height: 8, borderRadius: 4 }} />
                        </Box>
                      ))}
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Box>
          )}

          {tab === 'heatmap' && (
            <Card>
              <CardContent>
                {reports.heatmap.length === 0 ? (
                  <EmptyState title="Chưa có học sinh trong bảng ma trận" description="Thêm học sinh vào lớp để theo dõi ma trận theo từng phép tính." />
                ) : (
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Học sinh</TableCell>
                          <TableCell>Lớp</TableCell>
                          {reports.heatmapTopics.map((t) => (
                            <TableCell key={t} align="center">{TOPIC_LABELS[t] || t}</TableCell>
                          ))}
                          <TableCell align="right">Trung bình</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {reports.heatmap.map((row) => (
                          <TableRow key={row.studentId} hover>
                            <TableCell>
                              <Typography
                                component={RouterLink}
                                to={`/students/${encodeURIComponent(row.studentId)}`}
                                sx={{ fontWeight: 600, color: '#3B24B8', textDecoration: 'none' }}
                              >
                                {row.studentName}
                              </Typography>
                            </TableCell>
                            <TableCell>{row.className}</TableCell>
                            {reports.heatmapTopics.map((t) => {
                              const val = row.topicAverages[t];
                              const tone = heatColor(val);
                              return (
                                <TableCell key={t} align="center">
                                  <Chip size="small" label={val != null ? `${val}%` : '–'} sx={{ bgcolor: tone.bgcolor, color: tone.color, fontWeight: 700 }} />
                                </TableCell>
                              );
                            })}
                            <TableCell align="right" sx={{ fontWeight: 700 }}>
                              {row.overallPercent != null ? `${row.overallPercent}%` : '–'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </CardContent>
            </Card>
          )}

          {tab === 'classes' && (
            <Card>
              <CardContent>
                {reports.classComparison.length === 0 ? (
                  <EmptyState title="Chưa có lớp học để so sánh" description="Tạo hoặc nhận phân công lớp học để xem bảng đối chiếu." />
                ) : (
                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Lớp học</TableCell>
                          <TableCell>Khối</TableCell>
                          <TableCell align="right">Sĩ số</TableCell>
                          <TableCell align="right">Bài nộp</TableCell>
                          <TableCell align="right">Đã chốt</TableCell>
                          <TableCell align="right">Điểm TB</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {reports.classComparison.map((c) => (
                          <TableRow key={c.classId} hover>
                            <TableCell sx={{ fontWeight: 700 }}>{c.className}</TableCell>
                            <TableCell>{c.gradeLevel ? `Khối ${c.gradeLevel}` : '–'}</TableCell>
                            <TableCell align="right">{c.studentCount}</TableCell>
                            <TableCell align="right">{c.submissionCount}</TableCell>
                            <TableCell align="right">{c.reviewedCount}</TableCell>
                            <TableCell align="right">{c.averageScorePercent != null ? `${c.averageScorePercent}%` : '–'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                )}
              </CardContent>
            </Card>
          )}

          {tab === 'warnings' && (
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {reports.earlyWarnings.length === 0 ? (
                <Alert severity="success">Hiện chưa có học sinh nào kích hoạt ngưỡng cảnh báo sớm.</Alert>
              ) : (
                reports.earlyWarnings.map((w) => (
                  <Card key={w.studentId} sx={{ borderColor: w.severity === 'HIGH' ? '#F3C4BF' : '#F3D88B' }}>
                    <CardContent sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                          <WarningAmberOutlined color={w.severity === 'HIGH' ? 'error' : 'warning'} fontSize="small" />
                          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{w.studentName}</Typography>
                          <Chip size="small" label={w.className} variant="outlined" />
                          <Chip size="small" label={w.severity === 'HIGH' ? 'Ưu tiên cao' : 'Theo dõi'} color={w.severity === 'HIGH' ? 'error' : 'warning'} />
                        </Box>
                        {w.signals.map((sig) => (
                          <Typography key={sig} variant="body2" color="text.secondary">• {sig}</Typography>
                        ))}
                      </Box>
                      <Button component={RouterLink} to={`/students/${encodeURIComponent(w.studentId)}`} variant="outlined" size="small">
                        Mở hồ sơ & ghi chú
                      </Button>
                    </CardContent>
                  </Card>
                ))
              )}
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
}
