import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import AssignmentTurnedInOutlined from '@mui/icons-material/AssignmentTurnedInOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import PercentOutlined from '@mui/icons-material/PercentOutlined';
import QuizOutlined from '@mui/icons-material/QuizOutlined';
import PrintOutlined from '@mui/icons-material/PrintOutlined';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { PrintableStudentSummary, TeacherStudentProfile } from '../types';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';
import StatCard from '../components/common/StatCard';
import StatusChip from '../components/common/StatusChip';

export default function StudentProfilePage() {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<TeacherStudentProfile | null>(null);
  const [tab, setTab] = useState<'overview' | 'submissions' | 'quizzes' | 'errors' | 'notes'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noteContent, setNoteContent] = useState('');
  const [busy, setBusy] = useState(false);

  const [printOpen, setPrintOpen] = useState(false);
  const [printable, setPrintable] = useState<PrintableStudentSummary | null>(null);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await AppTeacherService.getStudentProfile(id);
      setProfile(data);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không tải được hồ sơ học sinh.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !noteContent.trim()) return;
    setBusy(true);
    try {
      await AppTeacherService.addStudentNote(id, noteContent.trim());
      setNoteContent('');
      await loadProfile();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa lưu được ghi chú.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!id) return;
    setBusy(true);
    setError(null);
    try {
      await AppTeacherService.deleteStudentNote(id, noteId);
      await loadProfile();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể xóa ghi chú.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenPrintable = async () => {
    if (!id) return;
    setBusy(true);
    try {
      const summary = await AppTeacherService.getPrintableStudentReport(id);
      setPrintable(summary);
      setPrintOpen(true);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể tạo bản báo cáo in.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageSkeleton />;
  if (error && !profile) return <ErrorState message={error} onRetry={loadProfile} />;
  if (!profile) return <EmptyState title="Không tìm thấy học sinh" description="Học sinh không tồn tại hoặc không thuộc lớp bạn phụ trách." />;

  return (
    <Box>
      <PageHeader
        title={profile.displayName || profile.email}
        description={`${profile.email} · ${profile.gradeLevel ? `Lớp ${profile.gradeLevel}` : 'Chưa gán khối'}`}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<PrintOutlined />} disabled={busy} onClick={handleOpenPrintable}>
              Xuất báo cáo in / PDF
            </Button>
            <Button component={RouterLink} to="/students" variant="outlined">
              Quay lại danh sách
            </Button>
          </Box>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
        {profile.classes.map((c) => (
          <Chip
            key={c.classId}
            component={RouterLink}
            to={`/classes/${encodeURIComponent(c.classId)}`}
            clickable
            label={c.className}
            color="primary"
            variant="outlined"
          />
        ))}
      </Box>

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab label="Tổng quan" value="overview" />
          <Tab label={`Bài làm (${profile.submissions.length})`} value="submissions" />
          <Tab label={`Quiz (${profile.quizAttempts.length})`} value="quizzes" />
          <Tab label={`Lỗi thường gặp (${profile.commonErrors.length})`} value="errors" />
          <Tab label={`Ghi chú riêng (${profile.notes.length})`} value="notes" />
        </Tabs>
      </Box>

      {tab === 'overview' && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 2 }}>
          <StatCard title="Tổng bài đã nộp" value={profile.submissionCount} description="Toàn bộ bài đã gửi" icon={<AssignmentTurnedInOutlined />} />
          <StatCard title="Bài đã chốt điểm" value={profile.reviewedCount} description="Đã qua giáo viên duyệt" icon={<FactCheckOutlined />} tone="#E7F6EF" color="#0B7A55" />
          <StatCard title="Điểm trung bình" value={profile.averageScorePercent != null ? `${profile.averageScorePercent}%` : '–'} description="Tính trên các bài đã chấm" icon={<PercentOutlined />} tone="#EEEBFD" color="#3B24B8" />
          <StatCard title="Lượt làm Quiz" value={profile.quizAttemptCount} description="Số lượt hoàn thành quiz" icon={<QuizOutlined />} />
        </Box>
      )}

      {tab === 'submissions' && (
        <Card>
          <CardContent>
            {profile.submissions.length === 0 ? (
              <EmptyState title="Chưa có bài nộp nào" description="Học sinh chưa có bài chụp/tải lên trong các lớp bạn dạy." />
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Bài tập</TableCell>
                      <TableCell>Phép tính nhận dạng</TableCell>
                      <TableCell>Trạng thái</TableCell>
                      <TableCell>Điểm</TableCell>
                      <TableCell align="right">Xem bài</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {profile.submissions.map((s) => (
                      <TableRow key={s.submissionId}>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.assignmentTitle || 'Bài luyện tập'}</Typography>
                          <Typography variant="caption" color="text.secondary">{s.className || ''}</Typography>
                        </TableCell>
                        <TableCell sx={{ fontFamily: 'monospace' }}>{s.recognizedText || '–'}</TableCell>
                        <TableCell><StatusChip status={s.status} /></TableCell>
                        <TableCell>
                          {s.finalScore != null ? `${s.finalScore} / ${s.maxScore ?? 10}` : s.suggestedScore != null ? `Đề xuất ${s.suggestedScore}` : '–'}
                        </TableCell>
                        <TableCell align="right">
                          <Button component={RouterLink} to={`/submissions/${encodeURIComponent(s.submissionId)}`} size="small">
                            Mở bài
                          </Button>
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

      {tab === 'quizzes' && (
        <Card>
          <CardContent>
            {profile.quizAttempts.length === 0 ? (
              <EmptyState title="Chưa làm quiz nào" description="Học sinh chưa hoàn thành bài quiz nào do bạn mở." />
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Quiz</TableCell>
                      <TableCell>Đúng / Tổng câu</TableCell>
                      <TableCell>Điểm</TableCell>
                      <TableCell>Thời gian nộp</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {profile.quizAttempts.map((q) => (
                      <TableRow key={q.attemptId}>
                        <TableCell sx={{ fontWeight: 600 }}>{q.quizTitle}</TableCell>
                        <TableCell>{q.correctCount} / {q.totalQuestions}</TableCell>
                        <TableCell>{q.score} / {q.maxScore}</TableCell>
                        <TableCell>{new Date(q.submittedAt).toLocaleString('vi-VN')}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'errors' && (
        <Card>
          <CardContent>
            {profile.commonErrors.length === 0 ? (
              <EmptyState title="Chưa ghi nhận lỗi lặp lại" description="Các lỗi tính toán nổi bật từ quy tắc toán học sẽ thống kê tại đây." />
            ) : (
              <List>
                {profile.commonErrors.map((err) => (
                  <ListItem key={err.label} divider secondaryAction={<Chip label={`${err.count} lần`} size="small" color="warning" />}>
                    <ListItemText primary={err.label} />
                  </ListItem>
                ))}
              </List>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'notes' && (
        <Card>
          <CardContent sx={{ display: 'grid', gap: 2 }}>
            <Typography variant="caption" color="text.secondary">
              Ghi chú riêng chỉ hiển thị cho tài khoản giáo viên của bạn, học sinh không nhìn thấy.
            </Typography>
            <Box component="form" onSubmit={handleAddNote} sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <TextField
                size="small"
                fullWidth
                multiline
                minRows={2}
                label="Thêm ghi chú sư phạm"
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
              />
              <Button type="submit" variant="contained" disabled={busy || !noteContent.trim()}>
                Lưu ghi chú
              </Button>
            </Box>
            <Divider />
            {profile.notes.length === 0 ? (
              <EmptyState title="Chưa có ghi chú riêng" description="Ghi nhận tiến bộ hoặc điểm cần kèm thêm cho học sinh này." />
            ) : (
              <List disablePadding>
                {profile.notes.map((n) => (
                  <ListItem
                    key={n.noteId}
                    divider
                    secondaryAction={
                      <IconButton aria-label="Xóa ghi chú" size="small" onClick={() => handleDeleteNote(n.noteId)}>
                        <DeleteOutlined fontSize="small" />
                      </IconButton>
                    }
                  >
                    <ListItemText
                      primary={n.content}
                      secondary={new Date(n.createdAt).toLocaleString('vi-VN')}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </CardContent>
        </Card>
      )}

      {/* Printable summary modal (zero raw photos) */}
      <Dialog open={printOpen} onClose={() => setPrintOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Báo cáo tổng hợp học sinh (không kèm ảnh gốc)</DialogTitle>
        <DialogContent dividers>
          {printable && (
            <Box sx={{ display: 'grid', gap: 2 }}>
              <Box>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>{printable.studentName}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Lớp: {printable.classNames.join(', ') || '–'} · Xuất lúc {new Date(printable.generatedAt).toLocaleString('vi-VN')}
                </Typography>
              </Box>
              <Alert severity="info">
                Để bảo vệ quyền riêng tư học sinh, bản in này chỉ tổng hợp điểm số, trạng thái và lỗi phổ biến — không đính kèm ảnh chụp gốc.
              </Alert>
              <Typography variant="body2">
                Bài đã nộp: <strong>{printable.totalSubmissions}</strong> · Lượt quiz: <strong>{printable.totalQuizAttempts}</strong> · Điểm trung bình:{' '}
                <strong>{printable.averageScorePercent != null ? `${printable.averageScorePercent}%` : '–'}</strong>
              </Typography>
              {printable.commonErrors.length > 0 && (
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Lỗi thường gặp:</Typography>
                  {printable.commonErrors.map((e) => (
                    <Typography key={e.label} variant="body2">• {e.label} ({e.count} lần)</Typography>
                  ))}
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPrintOpen(false)}>Đóng</Button>
          <Button variant="contained" startIcon={<PrintOutlined />} onClick={() => window.print()}>
            In / Lưu PDF
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
