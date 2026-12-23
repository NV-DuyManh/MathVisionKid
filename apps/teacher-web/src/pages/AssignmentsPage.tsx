import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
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
import {
  AddCircleOutlined,
  ArrowForward,
  ContentCopyOutlined,
  EventRepeatOutlined,
  LockOutlined,
} from '@mui/icons-material';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Assignment, Class } from '../types';
import { PageHeader } from '../components/common/PageHeader';
import { StatusChip } from '../components/common/StatusChip';
import { EmptyState } from '../components/common/EmptyState';

function getMathTypeMeta(mathType: string) {
  if (mathType === 'VERTICAL_ADDITION' || mathType === 'ADDITION') {
    return { label: 'Phép cộng đặt tính dọc', bg: '#E7F1FB', color: '#1971C2', border: '#BFD8F5' };
  }
  if (mathType === 'VERTICAL_SUBTRACTION' || mathType === 'SUBTRACTION') {
    return { label: 'Phép trừ đặt tính dọc', bg: '#EEEBFD', color: '#3B24B8', border: '#D4CCF8' };
  }
  return { label: 'Tổng hợp cộng & trừ', bg: '#F6F7FB', color: '#475569', border: '#CBD5E1' };
}

export default function AssignmentsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusTab, setStatusTab] = useState('ALL');
  const [classId, setClassId] = useState(() => searchParams.get('classId') || '');
  const [busy, setBusy] = useState(false);

  const [extendTarget, setExtendTarget] = useState<Assignment | null>(null);
  const [newDueAt, setNewDueAt] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const assignList = await AppTeacherService.getAssignments();
      setAssignments(Array.isArray(assignList) ? assignList : []);
      if (typeof AppTeacherService.getClasses === 'function') {
        try {
          const classList = await AppTeacherService.getClasses();
          setClasses(Array.isArray(classList) ? classList : []);
        } catch {
          setClasses([]);
        }
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được danh sách bài tập.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    return assignments.filter((a) => {
      if (classId && a.classId !== classId) return false;
      const eff = a.effectiveStatus || a.status || 'ACTIVE';
      if (statusTab !== 'ALL' && eff !== statusTab) return false;
      return true;
    });
  }, [assignments, classId, statusTab]);

  const handleClone = async (assignmentId: string) => {
    if (typeof AppTeacherService.cloneAssignment !== 'function') return;
    setBusy(true);
    try {
      await AppTeacherService.cloneAssignment(assignmentId);
      setNotice('Đã nhân bản bài tập ở trạng thái bản nháp.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa nhân bản được bài tập.');
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async (assignmentId: string) => {
    if (typeof AppTeacherService.closeAssignment !== 'function') return;
    setBusy(true);
    try {
      await AppTeacherService.closeAssignment(assignmentId);
      setNotice('Đã đóng bài tập.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa đóng được bài tập.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtendSubmit = async () => {
    if (!extendTarget || !newDueAt || typeof AppTeacherService.extendAssignment !== 'function') return;
    const aid = extendTarget.assignmentId || extendTarget.id || '';
    if (!aid) return;
    setBusy(true);
    try {
      await AppTeacherService.extendAssignment(aid, new Date(newDueAt).toISOString());
      setExtendTarget(null);
      setNotice('Đã gia hạn thời gian nộp bài.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa gia hạn được bài tập.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Giao bài & Bài tập"
        description="Quản lý bài tập về nhà, thời hạn, theo dõi tiến độ nộp của từng học sinh và tạo đợt chấm ảnh."
        actions={
          <Button variant="contained" startIcon={<AddCircleOutlined />} onClick={() => navigate('/assignments/create')}>
            Tạo bài tập mới
          </Button>
        }
      />

      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {error && assignments.length > 0 && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs value={statusTab} onChange={(_, v) => setStatusTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab label={`Tất cả (${assignments.length})`} value="ALL" />
          <Tab label="Đang mở" value="ACTIVE" />
          <Tab label="Bản nháp" value="DRAFT" />
          <Tab label="Quá hạn" value="OVERDUE" />
          <Tab label="Đã đóng" value="CLOSED" />
        </Tabs>
      </Box>

      {classes.length > 0 && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.5,
            p: 1.5,
            mb: 2,
            borderRadius: '14px',
            border: '1px solid #E6E8F0',
            bgcolor: '#FFFFFF',
          }}
        >
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel id="assign-class-filter">Lớp học</InputLabel>
            <Select labelId="assign-class-filter" label="Lớp học" value={classId} onChange={(e) => setClassId(String(e.target.value))}>
              <MenuItem value="">Tất cả lớp</MenuItem>
              {classes.map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Box>
      )}

      {loading && (
        <Box sx={{ p: 2, borderRadius: '14px', border: '1px solid #E6E8F0', bgcolor: '#FFFFFF' }}>
          {[1, 2, 3].map((row) => (
            <Skeleton key={row} height={42} sx={{ my: 0.75 }} />
          ))}
        </Box>
      )}

      {!loading && error && assignments.length === 0 && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void loadData()}>
              Thử lại
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          title="Chưa có bài tập nào"
          description={
            assignments.length === 0
              ? 'Tạo bài tập đầu tiên để giao bài cho lớp hoặc bắt đầu nhận ảnh chấm tự động.'
              : 'Không có bài tập nào khớp bộ lọc trạng thái hiện tại.'
          }
          actionText="Tạo bài tập mới"
          onAction={() => navigate('/assignments/create')}
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Tên bài tập</TableCell>
                  <TableCell>Phép toán</TableCell>
                  <TableCell>Tiến độ nộp</TableCell>
                  <TableCell>Hạn nộp</TableCell>
                  <TableCell>Trạng thái</TableCell>
                  <TableCell align="right">Thao tác</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((a) => {
                  const aid = a.assignmentId || a.id || '';
                  const mathTypeInfo = getMathTypeMeta(String(a.mathType || a.operationType || ''));
                  const eff = a.effectiveStatus || a.status || 'ACTIVE';
                  return (
                    <TableRow key={aid} hover>
                      <TableCell>
                        <Typography
                          component={RouterLink}
                          to={`/assignments/${encodeURIComponent(aid)}`}
                          sx={{ fontWeight: 700, color: '#171A2E', textDecoration: 'none', '&:hover': { color: '#3B24B8' } }}
                        >
                          {a.title}
                        </Typography>
                        {a.className && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            {a.className} · Thang điểm {a.maxScore ?? 10}
                          </Typography>
                        )}
                        {!a.className && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                            Thang điểm {a.maxScore ?? 10}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={mathTypeInfo.label}
                          size="small"
                          sx={{
                            bgcolor: mathTypeInfo.bg,
                            color: mathTypeInfo.color,
                            border: `1px solid ${mathTypeInfo.border}`,
                            fontWeight: 700,
                          }}
                        />
                      </TableCell>
                      <TableCell>
                        {typeof a.submittedCount === 'number'
                          ? `${a.submittedCount} / ${a.totalTargetCount ?? 0} học sinh`
                          : '–'}
                      </TableCell>
                      <TableCell>
                        {a.dueAt ? new Date(a.dueAt).toLocaleString('vi-VN') : 'Không giới hạn'}
                      </TableCell>
                      <TableCell>
                        <StatusChip status={eff} />
                      </TableCell>
                      <TableCell align="right">
                        <Box sx={{ display: 'inline-flex', gap: 0.75, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <Button component={RouterLink} to={`/assignments/${encodeURIComponent(aid)}`} size="small">
                            Theo dõi
                          </Button>
                          {typeof AppTeacherService.cloneAssignment === 'function' && (
                            <Button size="small" startIcon={<ContentCopyOutlined fontSize="small" />} disabled={busy} onClick={() => handleClone(aid)}>
                              Nhân bản
                            </Button>
                          )}
                          {typeof AppTeacherService.extendAssignment === 'function' && eff !== 'DRAFT' && (
                            <Button
                              size="small"
                              startIcon={<EventRepeatOutlined fontSize="small" />}
                              disabled={busy}
                              onClick={() => {
                                setExtendTarget(a);
                                setNewDueAt(a.dueAt ? new Date(a.dueAt).toISOString().slice(0, 16) : '');
                              }}
                            >
                              Gia hạn
                            </Button>
                          )}
                          {typeof AppTeacherService.closeAssignment === 'function' && eff !== 'CLOSED' && (
                            <Button size="small" color="warning" startIcon={<LockOutlined fontSize="small" />} disabled={busy} onClick={() => handleClose(aid)}>
                              Đóng
                            </Button>
                          )}
                          <Button
                            variant="outlined"
                            size="small"
                            endIcon={<ArrowForward />}
                            onClick={() => navigate(`/batches/create?assignmentId=${encodeURIComponent(aid)}`)}
                          >
                            Tạo đợt chấm
                          </Button>
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Dialog open={Boolean(extendTarget)} onClose={() => !busy && setExtendTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Gia hạn bài "{extendTarget?.title}"</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            label="Hạn nộp mới"
            type="datetime-local"
            fullWidth
            value={newDueAt}
            onChange={(e) => setNewDueAt(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExtendTarget(null)} disabled={busy}>Hủy</Button>
          <Button variant="contained" disabled={busy || !newDueAt} onClick={handleExtendSubmit}>Lưu hạn mới</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
