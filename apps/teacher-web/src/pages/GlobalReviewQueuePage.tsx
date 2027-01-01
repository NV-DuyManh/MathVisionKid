import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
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
  TextField,
  Typography,
} from '@mui/material';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import CameraAltOutlined from '@mui/icons-material/CameraAltOutlined';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Class, GlobalReviewQueueResponse } from '../types';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import FilterBar from '../components/common/FilterBar';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';
import StatusChip from '../components/common/StatusChip';

const REASON_TABS = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'LOW_CONFIDENCE_DIGIT', label: 'Chữ số khó đọc' },
  { value: 'POOR_IMAGE', label: 'Ảnh kém' },
  { value: 'OUT_OF_SCOPE', label: 'Ngoài phạm vi' },
  { value: 'AI_RULE_CONFLICT', label: 'Bất đồng AI – quy tắc' },
  { value: 'COMPLAINT', label: 'Khiếu nại' },
];

function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} giây`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins} phút`;
  const hrs = Math.floor(mins / 60);
  return `${hrs} giờ ${mins % 60}p`;
}

export default function GlobalReviewQueuePage() {
  const [queue, setQueue] = useState<GlobalReviewQueueResponse | null>(null);
  const [classes, setClasses] = useState<Class[]>([]);
  const [reason, setReason] = useState('ALL');
  const [classId, setClassId] = useState('');
  const [sort, setSort] = useState('wait_desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [retakeDialogOpen, setRetakeDialogOpen] = useState(false);
  const [retakeReason, setRetakeReason] = useState('Ảnh mờ hoặc thiếu góc bài, vui lòng chụp lại.');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cls, res] = await Promise.all([
        AppTeacherService.getClasses({ archived: 'active' }),
        AppTeacherService.getGlobalReviewQueue({
          classId: classId || undefined,
          reason: reason !== 'ALL' ? reason : undefined,
          sort,
        }),
      ]);
      setClasses(cls);
      setQueue(res);
      setSelectedIds([]);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được hàng đợi duyệt bài.');
    } finally {
      setLoading(false);
    }
  }, [classId, reason, sort]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const items = queue?.items ?? [];
  const allSelected = items.length > 0 && items.every((i) => selectedIds.includes(i.submissionId));

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await AppTeacherService.bulkReview('APPROVE', selectedIds);
      const failCount = Object.keys(res.failed).length;
      setNotice(`Đã duyệt ${res.succeededIds.length} bài${failCount > 0 ? `, bỏ qua ${failCount} bài chưa đủ điều kiện duyệt thẳng.` : '.'}`);
      await loadQueue();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa duyệt hàng loạt được.');
    } finally {
      setBusy(false);
    }
  };

  const handleBulkRetake = async () => {
    if (selectedIds.length === 0) return;
    setBusy(true);
    try {
      const res = await AppTeacherService.bulkReview('REQUEST_RETAKE', selectedIds, retakeReason.trim());
      setRetakeDialogOpen(false);
      setNotice(`Đã yêu cầu chụp lại ${res.succeededIds.length} bài.`);
      await loadQueue();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không gửi được yêu cầu chụp lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Hàng đợi duyệt bài"
        description="Danh sách các bài cần giáo viên xác nhận chữ số, kiểm tra ảnh hoặc xử lý bất đồng AI – quy tắc."
        actions={
          <Button component={RouterLink} to="/batches" variant="outlined">
            Quản lý đợt chấm ảnh
          </Button>
        }
      />

      {notice && <Alert severity="info" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs value={reason} onChange={(_, v) => setReason(v)} variant="scrollable" scrollButtons="auto">
          {REASON_TABS.map((t) => {
            const count = queue?.countsByReason?.[t.value] ?? 0;
            return <Tab key={t.value} value={t.value} label={`${t.label} (${count})`} />;
          })}
        </Tabs>
      </Box>

      <FilterBar>
        <FormControl size="small" sx={{ minWidth: 190 }}>
          <InputLabel id="rq-class-label">Lớp học</InputLabel>
          <Select labelId="rq-class-label" label="Lớp học" value={classId} onChange={(e) => setClassId(String(e.target.value))}>
            <MenuItem value="">Tất cả lớp</MenuItem>
            {classes.map((c) => (
              <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel id="rq-sort-label">Sắp xếp</InputLabel>
          <Select labelId="rq-sort-label" label="Sắp xếp" value={sort} onChange={(e) => setSort(String(e.target.value))}>
            <MenuItem value="wait_desc">Chờ lâu nhất trước</MenuItem>
            <MenuItem value="created_desc">Mới nộp gần đây</MenuItem>
          </Select>
        </FormControl>

        {selectedIds.length > 0 && (
          <Box sx={{ display: 'flex', gap: 1, ml: 'auto', flexWrap: 'wrap' }}>
            <Button size="small" variant="contained" startIcon={<CheckCircleOutlined />} disabled={busy} onClick={handleBulkApprove}>
              Duyệt hàng loạt ({selectedIds.length})
            </Button>
            <Button size="small" color="warning" variant="outlined" startIcon={<CameraAltOutlined />} disabled={busy} onClick={() => setRetakeDialogOpen(true)}>
              Yêu cầu chụp lại ({selectedIds.length})
            </Button>
          </Box>
        )}
      </FilterBar>

      {loading && <PageSkeleton />}
      {!loading && error && !queue && <ErrorState message={error} onRetry={loadQueue} />}

      {!loading && queue && items.length === 0 && (
        <EmptyState
          title="Không có bài nào cần duyệt"
          description="Tất cả bài nộp thuộc bộ lọc hiện tại đã được xử lý xong."
        />
      )}

      {!loading && items.length > 0 && (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    size="small"
                    checked={allSelected}
                    indeterminate={selectedIds.length > 0 && !allSelected}
                    onChange={(e) => setSelectedIds(e.target.checked ? items.map((i) => i.submissionId) : [])}
                    slotProps={{ input: { 'aria-label': 'Chọn tất cả bài chờ duyệt' } }}
                  />
                </TableCell>
                <TableCell>Học sinh / Lớp</TableCell>
                <TableCell>Lý do cần duyệt</TableCell>
                <TableCell>Trạng thái</TableCell>
                <TableCell>Điểm đề xuất</TableCell>
                <TableCell>Thời gian chờ</TableCell>
                <TableCell align="right">Mở bài</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.map((item) => {
                const checked = selectedIds.includes(item.submissionId);
                return (
                  <TableRow key={item.submissionId} hover>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={checked}
                        onChange={(e) => {
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, item.submissionId] : prev.filter((id) => id !== item.submissionId),
                          );
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>{item.studentName}</Typography>
                      <Typography variant="caption" color="text.secondary">
                        {item.className || '–'} {item.assignmentTitle ? `· ${item.assignmentTitle}` : ''}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip size="small" label={item.reasonLabel} variant="outlined" />
                    </TableCell>
                    <TableCell><StatusChip status={item.status} /></TableCell>
                    <TableCell>
                      {item.suggestedScore != null ? `${item.suggestedScore} / ${item.maxScore}` : '–'}
                    </TableCell>
                    <TableCell>{formatWait(item.waitSeconds)}</TableCell>
                    <TableCell align="right">
                      <Button
                        component={RouterLink}
                        to={`/submissions/${encodeURIComponent(item.submissionId)}`}
                        size="small"
                        variant="contained"
                      >
                        Duyệt bài
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Dialog open={retakeDialogOpen} onClose={() => !busy && setRetakeDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Yêu cầu chụp lại ({selectedIds.length} bài)</DialogTitle>
        <DialogContent sx={{ pt: '12px !important' }}>
          <TextField
            label="Lý do yêu cầu chụp lại"
            fullWidth
            multiline
            minRows={2}
            value={retakeReason}
            onChange={(e) => setRetakeReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRetakeDialogOpen(false)} disabled={busy}>Hủy</Button>
          <Button variant="contained" color="warning" disabled={busy || !retakeReason.trim()} onClick={handleBulkRetake}>
            Xác nhận gửi yêu cầu
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
