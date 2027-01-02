import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import NotificationsActiveOutlined from '@mui/icons-material/NotificationsActiveOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import GroupOutlined from '@mui/icons-material/GroupOutlined';
import TaskAltOutlined from '@mui/icons-material/TaskAltOutlined';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { AssignmentDetailResponse } from '../types';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';
import StatCard from '../components/common/StatCard';
import StatusChip from '../components/common/StatusChip';

export default function AssignmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<AssignmentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [extendOpen, setExtendOpen] = useState(false);
  const [dueAtInput, setDueAtInput] = useState('');

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await AppTeacherService.getAssignmentDetail(id);
      setDetail(res);
      if (res.assignment.dueAt) {
        setDueAtInput(new Date(res.assignment.dueAt).toISOString().slice(0, 16));
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được chi tiết bài giao.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleRemind = async () => {
    if (!id) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await AppTeacherService.remindAssignment(id);
      setNotice(
        res.remindedCount > 0
          ? `Đã gửi thông báo nhắc ${res.remindedCount} học sinh chưa nộp bài.`
          : 'Tất cả học sinh trong phạm vi giao bài đã nộp bài.',
      );
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không gửi được nhắc nhở.');
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await AppTeacherService.closeAssignment(id);
      setNotice('Đã đóng bài giao.');
      await loadDetail();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không đóng được bài giao.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtend = async () => {
    if (!id || !dueAtInput) return;
    setBusy(true);
    try {
      await AppTeacherService.extendAssignment(id, new Date(dueAtInput).toISOString());
      setExtendOpen(false);
      setNotice('Đã cập nhật hạn nộp mới.');
      await loadDetail();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không cập nhật được hạn nộp.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageSkeleton />;
  if (error && !detail) return <ErrorState message={error} onRetry={loadDetail} />;
  if (!detail) return <EmptyState title="Không tìm thấy bài giao" description="Kiểm tra lại đường dẫn hoặc quay lại danh sách bài tập." />;

  const { assignment, studentTracker } = detail;
  const eff = assignment.effectiveStatus || assignment.status || 'ACTIVE';

  return (
    <Box>
      <PageHeader
        title={assignment.title}
        description={`${assignment.className || 'Lớp học'} · Thang điểm ${assignment.maxScore ?? 10} · ${assignment.dueAt ? `Hạn nộp ${new Date(assignment.dueAt).toLocaleString('vi-VN')}` : 'Không giới hạn hạn nộp'}`}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<NotificationsActiveOutlined />} disabled={busy} onClick={handleRemind}>
              Nhắc học sinh chưa nộp
            </Button>
            <Button variant="outlined" disabled={busy} onClick={() => setExtendOpen(true)}>
              Gia hạn
            </Button>
            {eff !== 'CLOSED' && (
              <Button variant="outlined" color="warning" disabled={busy} onClick={handleClose}>
                Đóng bài
              </Button>
            )}
            <Button
              variant="contained"
              onClick={() => navigate(`/batches/create?assignmentId=${encodeURIComponent(id || '')}`)}
            >
              Tạo đợt chấm ảnh
            </Button>
          </Box>
        }
      />

      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(4, 1fr)' }, gap: 2, mb: 2.5 }}>
        <StatCard
          title="Trạng thái"
          value={eff === 'CLOSED' ? 'Đã đóng' : eff === 'OVERDUE' ? 'Quá hạn' : eff === 'DRAFT' ? 'Bản nháp' : 'Đang mở'}
          description="Trạng thái tiếp nhận bài"
          icon={<AssignmentOutlined />}
        />
        <StatCard title="Học sinh được giao" value={assignment.totalTargetCount ?? studentTracker.length} description="Phạm vi đối tượng" icon={<GroupOutlined />} />
        <StatCard title="Đã nộp bài" value={assignment.submittedCount ?? 0} description="Số học sinh đã gửi" icon={<TaskAltOutlined />} tone="#EEEBFD" color="#3B24B8" />
        <StatCard title="Đã chốt điểm" value={assignment.reviewedCount ?? 0} description="Số bài đã hoàn tất chấm" icon={<FactCheckOutlined />} tone="#E7F6EF" color="#0B7A55" />
      </Box>

      {assignment.description && (
        <Card sx={{ mb: 2.5 }}>
          <CardContent>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>Hướng dẫn làm bài</Typography>
            <Typography variant="body2" color="text.secondary">{assignment.description}</Typography>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>
            Theo dõi nộp bài từng học sinh
          </Typography>
          {studentTracker.length === 0 ? (
            <EmptyState title="Chưa có học sinh nào trong phạm vi giao bài" description="Thêm học sinh vào lớp để theo dõi tiến độ." />
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Học sinh</TableCell>
                    <TableCell>Số lượt nộp</TableCell>
                    <TableCell>Trạng thái mới nhất</TableCell>
                    <TableCell>Điểm chốt</TableCell>
                    <TableCell align="right">Bài làm</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {studentTracker.map((row) => (
                    <TableRow key={row.studentId} hover>
                      <TableCell>
                        <Typography
                          component={RouterLink}
                          to={`/students/${encodeURIComponent(row.studentId)}`}
                          sx={{ fontWeight: 600, color: '#3B24B8', textDecoration: 'none' }}
                        >
                          {row.displayName || row.email}
                        </Typography>
                      </TableCell>
                      <TableCell>{row.submissionCount} / {assignment.maxAttempts ?? 3}</TableCell>
                      <TableCell><StatusChip status={row.latestStatus} /></TableCell>
                      <TableCell>{row.latestScore != null ? `${row.latestScore} / ${assignment.maxScore ?? 10}` : '–'}</TableCell>
                      <TableCell align="right">
                        {row.latestSubmissionId ? (
                          <Button component={RouterLink} to={`/submissions/${encodeURIComponent(row.latestSubmissionId)}`} size="small">
                            Duyệt / Xem bài
                          </Button>
                        ) : (
                          <Typography variant="caption" color="text.secondary">Chưa có bài</Typography>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      <Dialog open={extendOpen} onClose={() => !busy && setExtendOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Gia hạn bài giao</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            label="Hạn nộp mới"
            type="datetime-local"
            fullWidth
            value={dueAtInput}
            onChange={(e) => setDueAtInput(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExtendOpen(false)} disabled={busy}>Hủy</Button>
          <Button variant="contained" disabled={busy || !dueAtInput} onClick={handleExtend}>Cập nhật</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
