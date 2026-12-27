import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Chip,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import AddOutlined from '@mui/icons-material/AddOutlined';
import WarningAmberOutlined from '@mui/icons-material/WarningAmberOutlined';
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined';
import UndoOutlined from '@mui/icons-material/UndoOutlined';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import { AppTeacherService } from '../services/api/ServiceLocator';
import { newCreationRequestId } from '../services/api/newCreationRequestId';
import { examApi, type ExamPeriodDetail, type ExamQuestionSpec } from '../services/api/examApi';
import type { Class } from '../types';

function toLocalDateTimeInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AssessmentCreatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlPeriodId = searchParams.get('periodId') || '';
  const { data: classes = [] } = useQuery<Class[]>({
    queryKey: ['teacher-classes'],
    queryFn: () => AppTeacherService.getClasses(),
  });

  const [creationRequestId] = useState(() => newCreationRequestId());
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [sourceMode, setSourceMode] = useState<'PAPER_EXAM' | 'TIMED_HOMEWORK'>('PAPER_EXAM');
  const [lockTutor, setLockTutor] = useState(true);
  const [workOpensAt, setWorkOpensAt] = useState(() => toLocalDateTimeInput(new Date()));
  const [workClosesAt, setWorkClosesAt] = useState(() => toLocalDateTimeInput(new Date(Date.now() + 2 * 3600_000)));
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [uploadGraceMinutes, setUploadGraceMinutes] = useState(2);

  const [period, setPeriod] = useState<ExamPeriodDetail | null>(null);
  const [variantCode, setVariantCode] = useState('DEFAULT');
  const [hasVariants, setHasVariants] = useState(false);
  const [questions, setQuestions] = useState<ExamQuestionSpec[]>([]);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const fetchedIdsRef = useRef<Set<string>>(new Set());
  const createdBlobUrlsRef = useRef<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!urlPeriodId) return;
    if (period?.examPeriodId === urlPeriodId) return;
    let cancelled = false;
    (async () => {
      try {
        const detail = await examApi.getPeriod(urlPeriodId);
        if (cancelled) return;
        setPeriod(detail);
        setClassId(detail.classId);
        setTitle(detail.title);
        setSourceMode(detail.sourceMode);
        setLockTutor(Boolean(detail.lockTutorDuringWork));
        if (detail.workOpensAt) setWorkOpensAt(toLocalDateTimeInput(new Date(detail.workOpensAt)));
        if (detail.workClosesAt) setWorkClosesAt(toLocalDateTimeInput(new Date(detail.workClosesAt)));
        if (detail.durationMinutes) setDurationMinutes(detail.durationMinutes);
        if (detail.uploadGraceMinutes !== null && detail.uploadGraceMinutes !== undefined) {
          setUploadGraceMinutes(detail.uploadGraceMinutes);
        }
        setHasVariants(Boolean(detail.activeSpecVersion?.hasVariants));
        setQuestions(detail.questions || []);
      } catch {
        if (!cancelled) setError('Không tải lại được kỳ nháp đã tạo.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [urlPeriodId, period?.examPeriodId]);

  useEffect(() => {
    const pages = period?.sourcePages || [];
    const periodId = period?.examPeriodId;
    if (!periodId) return;
    let cancelled = false;
    (async () => {
      for (const pg of pages) {
        if (!fetchedIdsRef.current.has(pg.sourcePageId)) {
          fetchedIdsRef.current.add(pg.sourcePageId);
          try {
            const url = await examApi.fetchProtectedBlobUrl(
              `/teacher/assessments/${encodeURIComponent(periodId)}/source-pages/${encodeURIComponent(pg.sourcePageId)}/file`,
            );
            if (cancelled) {
              if (url.startsWith('blob:')) URL.revokeObjectURL(url);
              continue;
            }
            if (url.startsWith('blob:')) {
              createdBlobUrlsRef.current.push(url);
            }
            setPreviewUrls((prev) => ({ ...prev, [pg.sourcePageId]: url }));
          } catch {
            fetchedIdsRef.current.delete(pg.sourcePageId);
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [period]);

  useEffect(() => {
    return () => {
      createdBlobUrlsRef.current.forEach((url) => {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      });
      createdBlobUrlsRef.current = [];
    };
  }, []);

  const handleCreateDraft = async () => {
    setError(null);
    setNotice(null);
    if (!classId || !title.trim()) {
      setError('Vui lòng chọn lớp học và nhập tên kỳ kiểm tra / bài giao.');
      return;
    }
    setBusy(true);
    try {
      const created = await examApi.createPeriod({
        creationRequestId,
        classId,
        title: title.trim(),
        sourceMode,
        lockTutorDuringWork: sourceMode === 'TIMED_HOMEWORK' ? lockTutor : false,
        workOpensAt: sourceMode === 'TIMED_HOMEWORK' ? new Date(workOpensAt).toISOString() : undefined,
        workClosesAt: sourceMode === 'TIMED_HOMEWORK' ? new Date(workClosesAt).toISOString() : undefined,
        durationMinutes: sourceMode === 'TIMED_HOMEWORK' ? Number(durationMinutes) : undefined,
        uploadGraceMinutes: sourceMode === 'TIMED_HOMEWORK' ? Number(uploadGraceMinutes) : 5,
      });
      const detail = await examApi.getPeriod(created.examPeriodId);
      setPeriod(detail);
      setQuestions(detail.questions || []);
      setSearchParams({ periodId: created.examPeriodId }, { replace: true });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
      setNotice('Đã khởi tạo kỳ nháp. Bây giờ cô có thể tải Đề và Đáp án/Hướng dẫn chấm.');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa khởi tạo được kỳ kiểm tra.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadAsset = async (role: 'PROMPT_DOC' | 'ANSWER_KEY_DOC', fileList: FileList | null) => {
    if (!period || !fileList || fileList.length === 0) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const updated = await examApi.uploadSpecAssets(period.examPeriodId, role, variantCode, Array.from(fileList));
      setPeriod(updated);
      setQuestions(updated.questions || []);
      setHasVariants(Boolean(updated.activeSpecVersion?.hasVariants));
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessment-detail', period.examPeriodId] });
      const rejectedCount = updated.rejectedFiles?.length ?? 0;
      const acceptedCount = updated.acceptedFiles?.length ?? 0;
      setNotice(
        `Đã nạp ${acceptedCount} tệp hợp lệ${rejectedCount > 0 ? `, từ chối ${rejectedCount} tệp không hợp lệ` : ''}.`,
      );
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải lên được tài liệu.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddManualQuestion = () => {
    const usedNums = new Set(
      questions
        .map((q) => /^Q(\d+)$/i.exec((q.questionCode || '').trim())?.[1])
        .filter(Boolean)
        .map(Number),
    );
    let nextNum = questions.length + 1;
    while (usedNums.has(nextNum)) nextNum += 1;
    const nextOrder = questions.reduce((max, q) => Math.max(max, q.displayOrder || 0), 0) + 1;
    setQuestions((prev) => [
      ...prev,
      {
        questionCode: `Q${nextNum}`,
        displayOrder: nextOrder,
        variantCode,
        promptText: '',
        normalizedExpression: '',
        referenceAnswer: '',
        maxScore: 2,
        discrepancyNote: null,
        discrepancyResolved: true,
      },
    ]);
  };

  const handleRemoveQuestion = (removeIndex: number) => {
    setError(null);
    setQuestions((prev) => prev.filter((_, idx) => idx !== removeIndex));
  };

  const handleClearManualQuestions = () => {
    setError(null);
    setQuestions([]);
    setNotice('Đã xóa hết câu hỏi nháp trên màn hình. Bấm "Lưu nháp" để cập nhật hoặc thêm câu mới.');
  };

  const handleResetQuestions = () => {
    if (!period) return;
    setError(null);
    setQuestions(period.questions || []);
    setNotice('Đã hoàn tác về danh sách câu hỏi đã lưu.');
  };

  const handleDeleteAsset = async (assetId: string, label?: string) => {
    if (!period || busy) return;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const updated = await examApi.deleteSpecAsset(period.examPeriodId, assetId);
      setPeriod(updated);
      setHasVariants(Boolean(updated.activeSpecVersion?.hasVariants));
      const keptPageIds = new Set((updated.sourcePages || []).map((pg) => pg.sourcePageId));
      setPreviewUrls((prev) => {
        const next: Record<string, string> = {};
        for (const [pgId, url] of Object.entries(prev)) {
          if (keptPageIds.has(pgId)) {
            next[pgId] = url;
          } else {
            fetchedIdsRef.current.delete(pgId);
            if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          }
        }
        return next;
      });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessment-detail', period.examPeriodId] });
      setNotice(`Đã xóa tài liệu${label ? ` "${label}"` : ''} khỏi kỳ nháp.`);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa xóa được tài liệu.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDraftPeriod = async () => {
    if (!period || busy) return;
    if (!window.confirm(`Bạn muốn hủy và xóa kỳ nháp "${period.title}"? Toàn bộ tài liệu và câu hỏi nháp chưa chốt sẽ bị xóa.`)) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await examApi.deletePeriod(period.examPeriodId);
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
      navigate('/assessments', { replace: true });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa xóa được kỳ nháp.');
    } finally {
      setBusy(false);
    }
  };

  const isSpecLocked = period?.activeSpecVersion?.status === 'CONFIRMED';
  const savedQuestionsJson = JSON.stringify(period?.questions || []);
  const hasUnsavedQuestionChanges = Boolean(period) && JSON.stringify(questions) !== savedQuestionsJson;

  const handleSaveAndLock = async (confirmAndLock: boolean) => {
    if (!period) return;
    if (confirmAndLock && questions.length === 0) {
      setError('Cần ít nhất 1 câu hỏi (đọc từ đề hoặc nhập thủ công) để xác nhận & khóa đề.');
      return;
    }
    if (questions.some((q) => !Number.isFinite(Number(q.maxScore)) || Number(q.maxScore) <= 0)) {
      setError('Điểm tối đa của mỗi câu hỏi phải lớn hơn 0.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (sourceMode === 'TIMED_HOMEWORK') {
        await examApi.updateSchedule(period.examPeriodId, {
          lockTutorDuringWork: lockTutor,
          workOpensAt: new Date(workOpensAt).toISOString(),
          workClosesAt: new Date(workClosesAt).toISOString(),
          durationMinutes: Number(durationMinutes),
          uploadGraceMinutes: Number(uploadGraceMinutes),
        });
      }
      const saved = await examApi.saveSpec(period.examPeriodId, {
        hasVariants,
        confirmAndLock,
        questions: questions.map((q, idx) => {
          const score = Number(q.maxScore);
          const half = Number((score / 2).toFixed(2));
          return {
            questionCode: (q.questionCode || '').trim() || `Q${idx + 1}`,
            displayOrder: q.displayOrder || idx + 1,
            variantCode: (q.variantCode || '').trim() || 'DEFAULT',
            promptText: (q.promptText || '').trim() || `Câu ${idx + 1}`,
            normalizedExpression: q.normalizedExpression,
            referenceAnswer: q.referenceAnswer,
            maxScore: score,
            criteria: [
              { label: 'Đặt tính đúng', maxPoints: half },
              { label: 'Kết quả đúng', maxPoints: Number((score - half).toFixed(2)) },
            ],
            discrepancyNote: q.discrepancyNote,
            discrepancyResolved: q.discrepancyResolved,
          };
        }),
      });
      setPeriod(saved);
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessment-detail', period.examPeriodId] });
      if (confirmAndLock) {
        navigate(`/assessments/${encodeURIComponent(period.examPeriodId)}`);
      } else {
        setNotice('Đã lưu nháp đề và hướng dẫn chấm.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa lưu/khóa được phiên bản đề.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Tạo bài kiểm tra / Giao bài có giờ"
        description="Bước 1: Chọn nguồn và cấu hình lịch (nếu có giờ) → Bước 2: Tải đề & đáp án → Bước 3: Đối chiếu ảnh nguồn và khóa hướng dẫn chấm."
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      {/* Step 1: Basic period & timed schedule */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ display: 'grid', gap: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            1. Thông tin kỳ & nguồn bài
          </Typography>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small" disabled={Boolean(period)}>
                <InputLabel id="exam-class-label">Lớp học</InputLabel>
                <Select labelId="exam-class-label" label="Lớp học" value={classId} onChange={(e) => setClassId(String(e.target.value))}>
                  {classes.map((c) => (
                    <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <TextField
                fullWidth
                size="small"
                label="Tên kỳ kiểm tra / bài giao"
                value={title}
                disabled={Boolean(period)}
                onChange={(e) => setTitle(e.target.value)}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small" disabled={Boolean(period)}>
                <InputLabel id="exam-mode-label">Nguồn bài</InputLabel>
                <Select
                  labelId="exam-mode-label"
                  label="Nguồn bài"
                  value={sourceMode}
                  onChange={(e) => setSourceMode(e.target.value as 'PAPER_EXAM' | 'TIMED_HOMEWORK')}
                >
                  <MenuItem value="PAPER_EXAM">Kiểm tra trên giấy (cô nhập bài cả lớp)</MenuItem>
                  <MenuItem value="TIMED_HOMEWORK">Giao bài có giờ (học sinh chụp vở tại nhà)</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>

          {sourceMode === 'TIMED_HOMEWORK' && (
            <Box sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC', border: '1px solid #E2E8F0', display: 'grid', gap: 1.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                Lịch làm bài có giờ (đồng bộ giờ máy chủ)
              </Typography>
              <Grid container spacing={2}>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <TextField fullWidth size="small" type="datetime-local" label="Giờ mở" slotProps={{ inputLabel: { shrink: true } }} value={workOpensAt} onChange={(e) => setWorkOpensAt(e.target.value)} />
                </Grid>
                <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                  <TextField fullWidth size="small" type="datetime-local" label="Giờ đóng làm bài" slotProps={{ inputLabel: { shrink: true } }} value={workClosesAt} onChange={(e) => setWorkClosesAt(e.target.value)} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <TextField fullWidth size="small" type="number" label="Thời lượng (phút)" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} />
                </Grid>
                <Grid size={{ xs: 6, md: 3 }}>
                  <TextField fullWidth size="small" type="number" label="Thời gian chụp/nộp thêm (phút)" value={uploadGraceMinutes} onChange={(e) => setUploadGraceMinutes(Number(e.target.value))} />
                </Grid>
              </Grid>
              <FormControlLabel
                control={<Switch checked={lockTutor} onChange={(e) => setLockTutor(e.target.checked)} />}
                label="Tạm khóa Chụp hỏi bài / Trợ lý AI trong lúc học sinh đang làm (chụp vở để nộp vẫn hoạt động)"
              />
            </Box>
          )}

          {!period ? (
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="contained" disabled={busy} onClick={() => void handleCreateDraft()}>
                Khởi tạo kỳ nháp
              </Button>
            </Box>
          ) : period.status === 'DRAFT' && !period.publishedSpecVersion ? (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="caption" color="text.secondary">
                Đang chỉnh sửa kỳ nháp. Bạn có thể tải/xóa tài liệu, chỉnh câu hỏi hoặc hủy kỳ nháp nếu không dùng nữa.
              </Typography>
              <Button
                size="small"
                color="error"
                variant="outlined"
                startIcon={<DeleteOutlineOutlined />}
                disabled={busy}
                onClick={() => void handleDeleteDraftPeriod()}
              >
                Hủy & xóa kỳ nháp
              </Button>
            </Box>
          ) : null}
        </CardContent>
      </Card>

      {/* Step 2 & 3: Upload Prompt + Answer Key side-by-side with Extracted Draft & Discrepancies */}
      {period && (
        <Grid container spacing={2.5}>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Card>
              <CardContent sx={{ display: 'grid', gap: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    2. Đề & Đáp án gốc
                  </Typography>
                  <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel id="variant-select">Mã đề</InputLabel>
                    <Select labelId="variant-select" label="Mã đề" value={variantCode} onChange={(e) => setVariantCode(String(e.target.value))}>
                      <MenuItem value="DEFAULT">Chung</MenuItem>
                      <MenuItem value="A">Mã đề A</MenuItem>
                      <MenuItem value="B">Mã đề B</MenuItem>
                    </Select>
                  </FormControl>
                </Box>

                <Box sx={{ display: 'grid', gap: 1 }}>
                  <Button variant="outlined" component="label" startIcon={<UploadFileOutlined />} disabled={busy || isSpecLocked}>
                    Tải tài liệu Đề bài (PDF / JPEG / PNG)
                    <input
                      type="file"
                      hidden
                      multiple
                      accept=".pdf,image/jpeg,image/png"
                      onChange={(e) => {
                        const fl = e.target.files;
                        void handleUploadAsset('PROMPT_DOC', fl).finally(() => { e.target.value = ''; });
                      }}
                    />
                  </Button>
                  <Button variant="outlined" component="label" startIcon={<UploadFileOutlined />} disabled={busy || isSpecLocked}>
                    Tải Đáp án / Hướng dẫn chấm (chỉ giáo viên xem)
                    <input
                      type="file"
                      hidden
                      multiple
                      accept=".pdf,image/jpeg,image/png"
                      onChange={(e) => {
                        const fl = e.target.files;
                        void handleUploadAsset('ANSWER_KEY_DOC', fl).finally(() => { e.target.value = ''; });
                      }}
                    />
                  </Button>
                </Box>

                {period.assets && period.assets.length > 0 && (
                  <Box sx={{ display: 'grid', gap: 0.75 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      Tài liệu đã tải lên ({period.assets.length})
                    </Typography>
                    {period.assets.map((asset) => (
                      <Box
                        key={asset.assetId}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 1,
                          p: 1,
                          borderRadius: 1.5,
                          bgcolor: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                        }}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                            {asset.originalFilename}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {asset.assetRole === 'PROMPT_DOC' ? 'Đề bài' : 'Đáp án'} · {asset.variantCode} · {asset.pageCount} trang
                          </Typography>
                        </Box>
                        {!isSpecLocked && (
                          <Button
                            size="small"
                            color="error"
                            startIcon={<DeleteOutlineOutlined />}
                            disabled={busy}
                            aria-label={`Xóa tài liệu ${asset.originalFilename}`}
                            onClick={() => void handleDeleteAsset(asset.assetId, asset.originalFilename)}
                          >
                            Xóa
                          </Button>
                        )}
                      </Box>
                    ))}
                  </Box>
                )}

                {period.rejectedFiles && period.rejectedFiles.length > 0 && (
                  <Alert severity="warning">
                    Tệp bị từ chối: {period.rejectedFiles.map((r) => `${r.filename} (${r.reason})`).join('; ')}
                  </Alert>
                )}

                <Divider />
                <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                  Ảnh trang nguồn ({period.sourcePages?.length ?? 0})
                </Typography>
                <Box sx={{ display: 'grid', gap: 1.5, maxHeight: 520, overflowY: 'auto' }}>
                  {(period.sourcePages || []).map((pg) => (
                    <Box key={pg.sourcePageId} sx={{ p: 1, borderRadius: 2, border: '1px solid #E2E8F0' }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75, gap: 1 }}>
                        <Chip size="small" label={`${pg.assetRole === 'PROMPT_DOC' ? 'Đề' : 'Đáp án'} · ${pg.variantCode} · Trang ${pg.pageIndex}`} />
                        {!isSpecLocked && pg.assetId && (
                          <Button
                            size="small"
                            color="error"
                            startIcon={<DeleteOutlineOutlined />}
                            disabled={busy}
                            aria-label={`Xóa tài liệu trang ${pg.pageIndex}`}
                            onClick={() => void handleDeleteAsset(pg.assetId!)}
                          >
                            Xóa tài liệu
                          </Button>
                        )}
                      </Box>
                      {previewUrls[pg.sourcePageId] ? (
                        <Box component="img" src={previewUrls[pg.sourcePageId]} alt={`Trang ${pg.pageIndex}`} sx={{ width: '100%', borderRadius: 1 }} />
                      ) : (
                        <Typography variant="caption" color="text.secondary">{pg.extractedText || 'Đang tải ảnh xem trước…'}</Typography>
                      )}
                    </Box>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, lg: 7 }}>
            <Card>
              <CardContent sx={{ display: 'grid', gap: 2 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>
                    3. Bản nháp câu hỏi & cách cho điểm
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    {questions.length > 0 && (
                      <Button
                        size="small"
                        color="error"
                        startIcon={<DeleteOutlineOutlined />}
                        disabled={busy}
                        onClick={handleClearManualQuestions}
                      >
                        Xóa tất cả ({questions.length})
                      </Button>
                    )}
                    <Button size="small" startIcon={<AddOutlined />} disabled={busy} onClick={handleAddManualQuestion}>
                      Thêm câu thủ công
                    </Button>
                  </Box>
                </Box>

                {questions.length === 0 && (
                  <Box sx={{ p: 2.5, borderRadius: 2, border: '1px dashed #CBD5E1', bgcolor: '#F8FAFC', textAlign: 'center' }}>
                    <Typography variant="body2" color="text.secondary">
                      Chưa có câu hỏi nào. Thầy cô có thể tải Đề & Đáp án ở cột bên trái để trích xuất tự động, hoặc bấm <strong>Thêm câu thủ công</strong>.
                    </Typography>
                  </Box>
                )}

                {questions.map((q, idx) => (
                  <Box key={q.questionId || `${idx}-${q.variantCode}-${q.questionCode}`} sx={{ p: 1.75, borderRadius: 2, border: q.discrepancyResolved ? '1px solid #E2E8F0' : '1.5px solid #D97706', bgcolor: q.discrepancyResolved ? '#FFFFFF' : '#FFFBEB', display: 'grid', gap: 1.25 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                      <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#334155' }}>
                        Câu #{idx + 1} · {q.questionCode || `Q${idx + 1}`}
                      </Typography>
                      <Button
                        size="small"
                        color="error"
                        startIcon={<DeleteOutlineOutlined />}
                        disabled={busy}
                        aria-label={`Xóa câu ${q.questionCode || idx + 1}`}
                        onClick={() => handleRemoveQuestion(idx)}
                      >
                        Xóa
                      </Button>
                    </Box>
                    {!q.discrepancyResolved && q.discrepancyNote && (
                      <Alert severity="warning" icon={<WarningAmberOutlined />} action={
                        <FormControlLabel
                          control={<Checkbox size="small" checked={q.discrepancyResolved} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, discrepancyResolved: e.target.checked } : it)))} />}
                          label="Đã xác nhận"
                        />
                      }>
                        {q.discrepancyNote}
                      </Alert>
                    )}
                    <Grid container spacing={1.25}>
                      <Grid size={{ xs: 4, sm: 2 }}>
                        <TextField fullWidth size="small" label="Mã câu" value={q.questionCode} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, questionCode: e.target.value } : it)))} />
                      </Grid>
                      <Grid size={{ xs: 4, sm: 2 }}>
                        <TextField fullWidth size="small" label="Mã đề" value={q.variantCode} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, variantCode: e.target.value } : it)))} />
                      </Grid>
                      <Grid size={{ xs: 4, sm: 2 }}>
                        <TextField fullWidth size="small" type="number" label="Điểm" value={q.maxScore} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, maxScore: Number(e.target.value) } : it)))} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 6 }}>
                        <TextField fullWidth size="small" label="Đáp án tham chiếu" value={q.referenceAnswer || ''} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, referenceAnswer: e.target.value } : it)))} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 7 }}>
                        <TextField fullWidth size="small" label="Nội dung câu hỏi" value={q.promptText} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, promptText: e.target.value } : it)))} />
                      </Grid>
                      <Grid size={{ xs: 12, sm: 5 }}>
                        <TextField fullWidth size="small" label="Biểu thức chuẩn (nếu có)" value={q.normalizedExpression || ''} onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, normalizedExpression: e.target.value } : it)))} />
                      </Grid>
                    </Grid>
                  </Box>
                ))}

                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 1, flexWrap: 'wrap' }}>
                  {hasUnsavedQuestionChanges && (
                    <Button variant="text" color="inherit" startIcon={<UndoOutlined />} disabled={busy} onClick={handleResetQuestions}>
                      Hủy thay đổi
                    </Button>
                  )}
                  <Button variant="outlined" disabled={busy} onClick={() => void handleSaveAndLock(false)}>
                    Lưu nháp
                  </Button>
                  <Button variant="contained" startIcon={<LockOutlined />} disabled={busy || questions.length === 0} onClick={() => void handleSaveAndLock(true)}>
                    Xác nhận & Khóa phiên bản đề
                  </Button>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}
