import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  FormControl,
  InputLabel,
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
import Add from '@mui/icons-material/Add';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import LockOpenOutlined from '@mui/icons-material/LockOpenOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Class, TeacherQuizSummary } from '../types';
import ConfirmDialog from '../components/common/ConfirmDialog';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import FilterBar from '../components/common/FilterBar';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';
import StatusChip from '../components/common/StatusChip';

export default function QuizzesPage() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<TeacherQuizSummary[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [statusTab, setStatusTab] = useState('ALL');
  const [classId, setClassId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeacherQuizSummary | null>(null);

  const loadQuizzes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cls, list] = await Promise.all([
        AppTeacherService.getClasses({ archived: 'active' }),
        AppTeacherService.getQuizzes({
          classId: classId || undefined,
          status: statusTab !== 'ALL' ? statusTab : undefined,
        }),
      ]);
      setClasses(cls);
      setQuizzes(list);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được danh sách quiz.');
    } finally {
      setLoading(false);
    }
  }, [classId, statusTab]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  const handleToggleOpen = async (q: TeacherQuizSummary) => {
    setBusy(true);
    setNotice(null);
    try {
      if (q.status === 'OPEN') {
        await AppTeacherService.closeQuiz(q.quizId);
        setNotice(`Đã đóng quiz "${q.title}".`);
      } else {
        await AppTeacherService.openQuiz(q.quizId);
        setNotice(`Đã mở quiz "${q.title}" cho lớp làm bài.`);
      }
      await loadQuizzes();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể đổi trạng thái quiz.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await AppTeacherService.deleteQuiz(deleteTarget.quizId);
      setNotice(`Đã xóa quiz "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await loadQuizzes();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa xóa được quiz.');
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Quiz luyện tập"
        description="Tạo quiz trắc nghiệm và điền số đặt tính cột dọc, mở theo lớp và phân tích kết quả từng câu."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={() => navigate('/quizzes/create')}>
            Tạo quiz mới
          </Button>
        }
      />

      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {error && quizzes.length > 0 && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs value={statusTab} onChange={(_, v) => setStatusTab(v)}>
          <Tab label="Tất cả" value="ALL" />
          <Tab label="Bản nháp" value="DRAFT" />
          <Tab label="Đang mở" value="OPEN" />
          <Tab label="Đã đóng" value="CLOSED" />
        </Tabs>
      </Box>

      <FilterBar>
        <FormControl size="small" sx={{ minWidth: 200 }}>
          <InputLabel id="quiz-class-filter">Lớp học</InputLabel>
          <Select labelId="quiz-class-filter" label="Lớp học" value={classId} onChange={(e) => setClassId(String(e.target.value))}>
            <MenuItem value="">Tất cả lớp</MenuItem>
            {classes.map((c) => (
              <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
            ))}
          </Select>
        </FormControl>
      </FilterBar>

      {loading && <PageSkeleton />}
      {!loading && error && quizzes.length === 0 && <ErrorState message={error} onRetry={loadQuizzes} />}

      {!loading && !error && quizzes.length === 0 && (
        <EmptyState
          title="Chưa có bài quiz nào"
          description="Nhấn Tạo quiz mới và sử dụng bộ sinh câu hỏi toán chính xác từ máy chủ."
          actionText="Tạo quiz mới"
          onAction={() => navigate('/quizzes/create')}
        />
      )}

      {!loading && !error && quizzes.length > 0 && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Tiêu đề</TableCell>
                  <TableCell>Lớp</TableCell>
                  <TableCell>Trạng thái</TableCell>
                  <TableCell>Số câu</TableCell>
                  <TableCell>Lượt nộp / TB</TableCell>
                  <TableCell align="right">Thao tác</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {quizzes.map((q) => (
                  <TableRow key={q.quizId} hover>
                    <TableCell>
                      <Typography
                        component={RouterLink}
                        to={`/quizzes/${encodeURIComponent(q.quizId)}`}
                        sx={{ fontWeight: 700, color: '#171A2E', textDecoration: 'none', '&:hover': { color: '#3B24B8' } }}
                      >
                        {q.title}
                      </Typography>
                      {q.timeLimitMinutes && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                          {q.timeLimitMinutes} phút · {q.questionCount} câu
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>{q.className || 'Chưa gắn lớp'}</TableCell>
                    <TableCell><StatusChip status={q.status} /></TableCell>
                    <TableCell><Chip size="small" label={`${q.questionCount} câu`} variant="outlined" /></TableCell>
                    <TableCell>
                      {q.attemptCount} lượt {q.averageScore != null ? `· TB ${q.averageScore}đ` : ''}
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: 'inline-flex', gap: 0.75, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <Button component={RouterLink} to={`/quizzes/${encodeURIComponent(q.quizId)}`} size="small">
                          Chi tiết & Phân tích
                        </Button>
                        <Button
                          size="small"
                          color={q.status === 'OPEN' ? 'warning' : 'success'}
                          startIcon={q.status === 'OPEN' ? <LockOutlined fontSize="small" /> : <LockOpenOutlined fontSize="small" />}
                          disabled={busy}
                          onClick={() => handleToggleOpen(q)}
                        >
                          {q.status === 'OPEN' ? 'Đóng' : 'Mở quiz'}
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          startIcon={<DeleteOutlined fontSize="small" />}
                          disabled={busy}
                          onClick={() => setDeleteTarget(q)}
                        >
                          Xóa
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xóa quiz này?"
        description={`Quiz "${deleteTarget?.title}" sẽ bị ẩn khỏi danh sách giảng dạy và học sinh.`}
        confirmLabel="Xóa quiz"
        destructive
        busy={busy}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </Box>
  );
}
