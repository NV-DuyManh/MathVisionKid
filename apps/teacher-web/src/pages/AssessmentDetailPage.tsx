import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import RuleOutlined from '@mui/icons-material/RuleOutlined';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import { examApi } from '../services/api/examApi';
import { newCreationRequestId } from '../services/api/newCreationRequestId';

const STATUS_LABELS: Record<string, string> = {
  ABSENT_NO_PAPER: 'Chưa có bài',
  UNASSIGNED_EXCEPTION: 'Ngoại lệ chưa gán',
  UPLOADED: 'Đã nhận bài',
  ANALYZING: 'Đang phân tích',
  NEEDS_REVIEW: 'Cần cô duyệt',
  FINALIZED: 'Đã chốt điểm',
  PUBLISHED: 'Đã trả bài',
};

export default function AssessmentDetailPage() {
  const { id = '' } = useParams();
  const queryClient = useQueryClient();
  const { data: period, isLoading, isError, refetch } = useQuery({
    queryKey: ['teacher-assessment-detail', id],
    queryFn: () => examApi.getPeriod(id),
    enabled: Boolean(id),
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Exception assignment
  const [assignTarget, setAssignTarget] = useState<Record<string, { studentId: string; variantCode: string; pageOrder: number }>>({});

  // Timed student override dialog
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [ovStudentId, setOvStudentId] = useState('');
  const [ovExtraMin, setOvExtraMin] = useState(0);
  const [ovExtraSubmitUntil, setOvExtraSubmitUntil] = useState('');
  const [ovReason, setOvReason] = useState('');

  // Rubric modal
  const [rubricOpen, setRubricOpen] = useState(false);
  const [rubricTitle, setRubricTitle] = useState('Đặt đúng cột được 1/2 điểm');
  const [rubricQCode, setRubricQCode] = useState('Q1');
  const [rubricScore, setRubricScore] = useState('1.00');
  const [rubricPreviewCount, setRubricPreviewCount] = useState<number | null>(null);
  const [rubricCandidates, setRubricCandidates] = useState<{ examSubmissionId: string; studentName: string; status: string }[]>([]);
  const [selectedRubricSubIds, setSelectedRubricSubIds] = useState<string[]>([]);

  if (isLoading) return <Skeleton variant="rounded" height={320} />;
  if (isError || !period) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void refetch()}>Thử lại</Button>}>
        Không tải được chi tiết kỳ kiểm tra / bài giao.
      </Alert>
    );
  }

  const handleUploadPaperBatch = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      const updated = await examApi.uploadPaperPages(period.examPeriodId, Array.from(files));
      setNotice(
        `Đã xử lý ${updated.uploadedPages?.length ?? 0} trang ghép thành công` +
          (updated.exceptionPages?.length ? `, ${updated.exceptionPages.length} trang cần cô xác nhận ngoại lệ.` : '.'),
      );
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải lên được ảnh bài giấy.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignException = async (pageId: string) => {
    const sel = assignTarget[pageId];
    if (!sel?.studentId) {
      setError('Vui lòng chọn học sinh cần gán cho trang ảnh ngoại lệ.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await examApi.assignExceptionPage(period.examPeriodId, pageId, {
        studentId: sel.studentId,
        variantCode: sel.variantCode || 'DEFAULT',
        pageOrder: sel.pageOrder || 1,
      });
      setNotice('Đã gán ảnh ngoại lệ vào bài học sinh.');
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa gán được trang ảnh.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAllFinalized = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await examApi.publishSubmissions(period.examPeriodId, {
        operationId: newCreationRequestId(),
        publishAllFinalized: true,
      });
      setNotice(`Đã trả riêng kết quả cho ${res.publishedNowCount ?? 0} bài đã chốt điểm.`);
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa trả bài được.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveOverride = async () => {
    if (!ovStudentId) return;
    setError(null);
    setBusy(true);
    try {
      await examApi.upsertOverride(period.examPeriodId, {
        studentId: ovStudentId,
        extraDurationMinutes: Number(ovExtraMin) || 0,
        extraSubmitUntil: ovExtraSubmitUntil ? new Date(ovExtraSubmitUntil).toISOString() : null,
        reason: ovReason.trim() || null,
      });
      setOverrideOpen(false);
      setNotice('Đã cập nhật mốc thời gian riêng / cửa sổ nộp bổ sung.');
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa lưu được mốc riêng.');
    } finally {
      setBusy(false);
    }
  };

  const handlePreviewRubric = async () => {
    const preview = await examApi.previewRubricImpact(period.examPeriodId, rubricQCode);
    setRubricPreviewCount(preview.eligibleCount);
    setRubricCandidates(preview.candidates || []);
    setSelectedRubricSubIds((preview.candidates || []).map((c) => c.examSubmissionId));
  };

  const handleApplyRubric = async () => {
    if (rubricPreviewCount !== null && rubricCandidates.length > 0 && selectedRubricSubIds.length === 0) {
      setError('Vui lòng chọn ít nhất 1 bài làm để áp dụng quy tắc.');
      return;
    }
    setBusy(true);
    setError(null);
    const useSelected = rubricPreviewCount !== null && selectedRubricSubIds.length > 0 && selectedRubricSubIds.length < rubricCandidates.length;
    try {
      const res = await examApi.createRubricRule({
        operationId: newCreationRequestId(),
        examPeriodId: period.examPeriodId,
        questionCode: rubricQCode,
        title: rubricTitle,
        targetScore: Number(rubricScore),
        scopeType: useSelected ? 'SELECTED_SUBMISSIONS' : 'FUTURE_MATCHING',
        selectedSubmissionIds: useSelected ? selectedRubricSubIds : undefined,
        applyImmediately: true,
      });
      setRubricOpen(false);
      setNotice(`Đã lưu quy tắc "${res.title}" (v${res.ruleVersion}) và áp cho ${res.appliedSubmissionCount} bài chưa chốt.`);
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa áp dụng được quy tắc chấm.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title={period.title}
        description={`${period.className} · ${period.sourceMode === 'TIMED_HOMEWORK' ? 'Giao bài có giờ tại nhà' : 'Kiểm tra trên giấy cả lớp'} · Đề v${period.publishedSpecVersion ?? 'nháp'}`}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            {!period.publishedSpecVersion && (
              <Button
                component={Link}
                to={`/assessments/create?periodId=${encodeURIComponent(period.examPeriodId)}`}
                variant="outlined"
              >
                Chỉnh sửa & Chốt đề
              </Button>
            )}
            {period.sourceMode === 'TIMED_HOMEWORK' && (
              <Button variant="outlined" startIcon={<ScheduleOutlined />} onClick={() => setOverrideOpen(true)}>
                Mốc riêng / Nộp bổ sung
              </Button>
            )}
            <Button variant="outlined" startIcon={<RuleOutlined />} onClick={() => setRubricOpen(true)}>
              Áp dụng quy tắc chấm
            </Button>
            <Button
              variant="contained"
              startIcon={<SendOutlined />}
              disabled={busy || period.counts.finalized === 0}
              onClick={() => void handlePublishAllFinalized()}
            >
              Trả bài đã chốt ({period.counts.finalized})
            </Button>
          </Box>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      {/* Progress Chips */}
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2.5 }}>
        <Chip label={`Chưa có bài: ${period.counts.missing}`} />
        <Chip label={`Đang phân tích: ${period.counts.analyzing}`} />
        <Chip color="warning" label={`Cần xem: ${period.counts.needsReview}`} />
        <Chip color="info" label={`Đã chốt điểm: ${period.counts.finalized}`} />
        <Chip color="success" label={`Đã trả bài: ${period.counts.published}`} />
      </Box>

      {/* Paper upload block (>30 students chunked) */}
      {period.sourceMode === 'PAPER_EXAM' && (
        <Card sx={{ mb: 2.5 }}>
          <CardContent sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Nhập ảnh bài giấy cả lớp (hỗ trợ &gt; 30 học sinh)
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Hệ thống tự chia cụm gửi, ghép theo tên/mã học sinh và đẩy các ca trùng tên, ảnh mờ hoặc thiếu mã đề vào danh sách ngoại lệ.
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
              <Button variant="contained" component="label" startIcon={<UploadFileOutlined />} disabled={busy}>
                Chọn nhiều ảnh / PDF
                <input type="file" hidden multiple accept=".pdf,image/jpeg,image/png" onChange={(e) => void handleUploadPaperBatch(e.target.files)} />
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Exceptions list */}
      {(period.exceptionPages?.length ?? 0) > 0 && (
        <Card sx={{ mb: 2.5, borderColor: '#F59E0B' }}>
          <CardContent>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5, color: '#B45309' }}>
              Danh sách ngoại lệ cần cô ghép thủ công ({period.exceptionPages?.length})
            </Typography>
            <Grid container spacing={1.5}>
              {period.exceptionPages!.map((ex) => {
                const current = assignTarget[ex.pageId] || { studentId: '', variantCode: ex.variantCode || 'DEFAULT', pageOrder: ex.pageOrder || 1 };
                return (
                  <Grid key={ex.pageId} size={{ xs: 12, md: 6 }}>
                    <Box sx={{ p: 1.5, borderRadius: 2, border: '1px solid #FCD34D', bgcolor: '#FFFBEB', display: 'grid', gap: 1 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        Ngoại lệ: {ex.exceptionFlag}
                      </Typography>
                      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        <FormControl size="small" sx={{ minWidth: 180, flex: 1 }}>
                          <InputLabel>Học sinh</InputLabel>
                          <Select
                            label="Học sinh"
                            value={current.studentId}
                            onChange={(e) => setAssignTarget((prev) => ({ ...prev, [ex.pageId]: { ...current, studentId: String(e.target.value) } }))}
                          >
                            {(period.roster || []).map((st) => (
                              <MenuItem key={st.studentId} value={st.studentId}>{st.displayName} ({st.email})</MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                        <TextField
                          size="small"
                          label="Mã đề"
                          sx={{ width: 90 }}
                          value={current.variantCode}
                          onChange={(e) => setAssignTarget((prev) => ({ ...prev, [ex.pageId]: { ...current, variantCode: e.target.value } }))}
                        />
                        <TextField
                          size="small"
                          type="number"
                          label="Trang"
                          sx={{ width: 80 }}
                          value={current.pageOrder}
                          onChange={(e) => setAssignTarget((prev) => ({ ...prev, [ex.pageId]: { ...current, pageOrder: Number(e.target.value) } }))}
                        />
                        <Button variant="contained" size="small" disabled={busy} onClick={() => void handleAssignException(ex.pageId)}>
                          Gán vào bài
                        </Button>
                      </Box>
                    </Box>
                  </Grid>
                );
              })}
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* Submissions table */}
      <Card>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Học sinh</TableCell>
                <TableCell>Nguồn tiếp nhận</TableCell>
                <TableCell>Mã đề</TableCell>
                <TableCell>Số trang</TableCell>
                <TableCell>Trạng thái</TableCell>
                <TableCell align="right">Thao tác</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(period.submissions || []).map((sub) => (
                <TableRow key={sub.examSubmissionId} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{sub.studentName}</TableCell>
                  <TableCell>
                    {sub.sourceChannel === 'STUDENT_TIMED_UPLOAD' ? 'Học sinh nộp từ xa' : 'Giáo viên nhập bài giấy'}
                  </TableCell>
                  <TableCell>{sub.variantCode}</TableCell>
                  <TableCell>{sub.pageCount}</TableCell>
                  <TableCell>
                    <Chip size="small" label={STATUS_LABELS[sub.status] || sub.status} />
                  </TableCell>
                  <TableCell align="right">
                    <Box sx={{ display: 'inline-flex', gap: 1 }}>
                      {sub.status === 'UPLOADED' && (
                        <Button
                          size="small"
                          startIcon={<AutoAwesomeOutlined fontSize="small" />}
                          disabled={busy}
                          onClick={() => void examApi.analyzeSubmission(sub.examSubmissionId).then(() => refetch())}
                        >
                          Phân tích AI
                        </Button>
                      )}
                      {sub.status !== 'ABSENT_NO_PAPER' && (
                        <Button
                          component={Link}
                          to={`/assessments/${encodeURIComponent(period.examPeriodId)}/submissions/${encodeURIComponent(sub.examSubmissionId)}`}
                          size="small"
                          variant="contained"
                        >
                          Chấm & Khoanh lỗi
                        </Button>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Card>

      {/* Override Modal */}
      <Dialog open={overrideOpen} onClose={() => setOverrideOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Quy định mốc giờ riêng / Mở cửa sổ nộp bổ sung</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
          <FormControl fullWidth size="small">
            <InputLabel>Học sinh</InputLabel>
            <Select label="Học sinh" value={ovStudentId} onChange={(e) => setOvStudentId(String(e.target.value))}>
              {(period.roster || []).map((st) => (
                <MenuItem key={st.studentId} value={st.studentId}>{st.displayName}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField size="small" type="number" label="Cộng thêm phút làm bài" value={ovExtraMin} onChange={(e) => setOvExtraMin(Number(e.target.value))} />
          <TextField size="small" type="datetime-local" label="Hạn nộp bổ sung (nếu cho nộp bù)" slotProps={{ inputLabel: { shrink: true } }} value={ovExtraSubmitUntil} onChange={(e) => setOvExtraSubmitUntil(e.target.value)} />
          <TextField size="small" label="Lý do hỗ trợ / mở cửa sổ bổ sung" value={ovReason} onChange={(e) => setOvReason(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOverrideOpen(false)}>Hủy</Button>
          <Button variant="contained" disabled={busy || !ovStudentId} onClick={() => void handleSaveOverride()}>Lưu mốc riêng</Button>
        </DialogActions>
      </Dialog>

      {/* Rubric Modal */}
      <Dialog open={rubricOpen} onClose={() => setRubricOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Lưu & áp dụng quy tắc chấm có phiên bản</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
          <TextField size="small" label="Tên quy tắc" value={rubricTitle} onChange={(e) => setRubricTitle(e.target.value)} />
          <Grid container spacing={1.5}>
            <Grid size={{ xs: 6 }}>
              <TextField fullWidth size="small" label="Mã câu áp dụng" value={rubricQCode} onChange={(e) => setRubricQCode(e.target.value)} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField fullWidth size="small" type="number" label="Điểm theo quy tắc" value={rubricScore} onChange={(e) => setRubricScore(e.target.value)} />
            </Grid>
          </Grid>
          <Button variant="outlined" size="small" onClick={() => void handlePreviewRubric()}>
            Xem trước số bài chưa chốt bị ảnh hưởng
          </Button>
          {rubricPreviewCount !== null && (
            <Box sx={{ display: 'grid', gap: 1 }}>
              <Alert severity="info">
                Có {rubricPreviewCount} bài chưa chốt (các bài đã chốt/đã trả giữ nguyên điểm cũ). Đang chọn áp dụng: {selectedRubricSubIds.length} bài.
              </Alert>
              {rubricCandidates.length > 0 && (
                <Box sx={{ maxHeight: 180, overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 1.5, p: 1, display: 'grid' }}>
                  {rubricCandidates.map((cand) => {
                    const checked = selectedRubricSubIds.includes(cand.examSubmissionId);
                    return (
                      <FormControlLabel
                        key={cand.examSubmissionId}
                        control={
                          <Checkbox
                            size="small"
                            checked={checked}
                            onChange={(e) => {
                              setSelectedRubricSubIds((prev) =>
                                e.target.checked
                                  ? [...prev, cand.examSubmissionId]
                                  : prev.filter((sid) => sid !== cand.examSubmissionId),
                              );
                            }}
                          />
                        }
                        label={`${cand.studentName} (${STATUS_LABELS[cand.status] || cand.status})`}
                      />
                    );
                  })}
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRubricOpen(false)}>Hủy</Button>
          <Button variant="contained" disabled={busy} onClick={() => void handleApplyRubric()}>Xác nhận & Áp dụng</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
