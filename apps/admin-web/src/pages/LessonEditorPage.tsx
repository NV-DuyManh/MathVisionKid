import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  IconButton,
  MenuItem,
  Skeleton,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import PublishOutlined from '@mui/icons-material/PublishOutlined';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import CheckBoxIcon from '@mui/icons-material/CheckBox';
import ErrorOutlineIcon from '@mui/icons-material/WarningAmberOutlined';
import AssignmentTurnedInOutlined from '@mui/icons-material/AssignmentTurnedInOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import Add from '@mui/icons-material/Add';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import DeleteOutline from '@mui/icons-material/DeleteOutlined';
import ArrowBack from '@mui/icons-material/ArrowBack';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useBlocker, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isAxiosError } from 'axios';
import { adminService } from '../services/api/adminService';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { RequestError } from '../components/common/RequestError';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LessonStatusChip } from '../components/lessons/LessonStatusChip';
import type { AdminLessonDetail, LessonExampleItem, LessonPracticeItem } from '../types';

type EditorTab = 'theory' | 'examples' | 'practice';

function createTempId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function LessonEditorPage() {
  const { lessonId } = useParams();
  const isNew = !lessonId;
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const initialGradeParam = Number(searchParams.get('grade') || 3);
  const defaultGrade = [1, 2, 3, 4, 5].includes(initialGradeParam) ? initialGradeParam : 3;

  const detailQuery = useQuery({
    queryKey: ['admin-lesson', lessonId],
    queryFn: () => adminService.getLesson(lessonId!),
    enabled: !isNew,
  });

  const [tab, setTab] = useState<EditorTab>('practice');
  const [gradeLevel, setGradeLevel] = useState<number>(defaultGrade);
  const [chapterId, setChapterId] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<number>(1);
  const [title, setTitle] = useState<string>('');
  const [explanation, setExplanation] = useState<string>('');
  const [examples, setExamples] = useState<LessonExampleItem[]>([
    { id: createTempId('ex'), level: 'easy', prompt: '', answer: '', hint: '' },
  ]);
  const [practice, setPractice] = useState<LessonPracticeItem[]>([
    { id: createTempId('q'), prompt: '', answer: '', hint: '' },
  ]);
  const [revision, setRevision] = useState<number>(1);
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [dirty, setDirtyState] = useState(false);
  const dirtyRef = useRef(false);
  const setDirty = useCallback((next: boolean) => {
    dirtyRef.current = next;
    setDirtyState(next);
  }, []);
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirtyRef.current && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search),
  );

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState('');
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmHide, setConfirmHide] = useState(false);
  const [previewPromptOpen, setPreviewPromptOpen] = useState(false);

  const publishOperationIdRef = useRef<string | null>(null);
  const savedNewLessonRef = useRef<AdminLessonDetail | null>(null);

  const chaptersQuery = useQuery({
    queryKey: ['admin-lesson-chapters', gradeLevel],
    queryFn: () => adminService.getLessonChapters(gradeLevel),
  });

  // Hydrate form from loaded lesson detail
  useEffect(() => {
    const d = detailQuery.data;
    if (!d || dirty || hydratedId === `${d.lessonId}:${d.revision}`) return;
    setGradeLevel(d.gradeLevel);
    setChapterId(d.chapterId);
    setSortOrder(d.sortOrder);
    setTitle(d.draft.title || '');
    setExplanation(d.draft.explanation || '');
    setExamples(
      d.draft.examples?.length
        ? d.draft.examples.map((e) => ({ ...e, hint: e.hint ?? '' }))
        : [{ id: createTempId('ex'), level: 'easy', prompt: '', answer: '', hint: '' }]
    );
    setPractice(
      d.draft.practice?.length
        ? d.draft.practice.map((p) => ({ ...p, hint: p.hint ?? '' }))
        : [{ id: createTempId('q'), prompt: '', answer: '', hint: '' }]
    );
    setRevision(d.revision);
    setHydratedId(`${d.lessonId}:${d.revision}`);
    setDirty(false);
    setConflict(false);
    publishOperationIdRef.current = null;
  }, [detailQuery.data, hydratedId, dirty, setDirty]);

  // Default chapter when creating new or switching grade
  useEffect(() => {
    const list = chaptersQuery.data ?? [];
    if (!list.length) return;
    if (!list.some((c) => c.chapterId === chapterId)) {
      setChapterId(list[0].chapterId);
    }
  }, [chaptersQuery.data, chapterId]);

  // Warn before closing tab with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const markDirty = () => {
    setDirty(true);
    setNotice('');
    publishOperationIdRef.current = null;
  };

  // Readiness checks for publish checklist
  const checks = useMemo(() => {
    const infoOk = Boolean(gradeLevel >= 1 && gradeLevel <= 5 && chapterId && sortOrder >= 1 && title.trim());
    const theoryAndExamplesOk =
      Boolean(explanation.trim()) &&
      examples.length > 0 &&
      examples.every((e) => Boolean(e.prompt.trim()) && Boolean(e.answer.trim()));
    const practiceOk =
      practice.length > 0 &&
      practice.every((q) => Boolean(q.id.trim()) && Boolean(q.prompt.trim()) && Boolean(q.answer.trim()));
    return { infoOk, theoryAndExamplesOk, practiceOk, allReady: infoOk && theoryAndExamplesOk && practiceOk };
  }, [gradeLevel, chapterId, sortOrder, title, explanation, examples, practice]);

  const buildPayload = () => ({
    gradeLevel,
    chapterId,
    sortOrder: Math.max(1, Number(sortOrder) || 1),
    title: title.trim(),
    explanation: explanation.trim(),
    examples: examples.map((e) => ({
      id: e.id,
      level: e.level,
      prompt: e.prompt.trim(),
      answer: e.answer.trim(),
      hint: e.hint?.trim() || undefined,
    })),
    practice: practice.map((q) => ({
      id: q.id,
      prompt: q.prompt.trim(),
      answer: q.answer.trim(),
      hint: q.hint?.trim() || undefined,
      curriculumProblemId: q.curriculumProblemId || undefined,
    })),
  });

  const persistDraft = async (payload: ReturnType<typeof buildPayload>) => {
    const existing = isNew ? savedNewLessonRef.current : null;
    const targetId = lessonId ?? existing?.lessonId;
    const saved = targetId
      ? await adminService.updateLesson(targetId, { ...payload, revision: existing?.revision ?? revision })
      : await adminService.createLesson(payload);

    if (isNew) savedNewLessonRef.current = saved;
    queryClient.setQueryData(['admin-lesson', saved.lessonId], saved);
    setRevision(saved.revision);
    setHydratedId(`${saved.lessonId}:${saved.revision}`);
    setDirty(false);
    void queryClient.invalidateQueries({ queryKey: ['admin-lessons'] });
    return saved;
  };

  const handleSaveDraft = async (): Promise<AdminLessonDetail | null> => {
    if (saving) return null;
    setSaving(true);
    setSaveError(null);
    setConflict(false);
    setNotice('');
    try {
      const payload = buildPayload();
      const saved = await persistDraft(payload);
      setNotice('Đã lưu bản nháp bài học.');
      if (isNew) {
        savedNewLessonRef.current = null;
        navigate(`/lessons/${saved.lessonId}/edit`, { replace: true });
      }
      return saved;
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 409) {
        setConflict(true);
      }
      setSaveError(err);
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    setConflict(false);
    try {
      const saved = (isNew && !savedNewLessonRef.current) || dirty
        ? await persistDraft(buildPayload())
        : isNew ? savedNewLessonRef.current : null;
      const targetId = saved?.lessonId ?? lessonId!;
      const targetRev = saved?.revision ?? revision;
      if (!publishOperationIdRef.current) {
        publishOperationIdRef.current = createUuid();
      }
      const published = await adminService.publishLesson(targetId, {
        revision: targetRev,
        operationId: publishOperationIdRef.current,
      });
      setRevision(published.revision);
      setHydratedId(`${published.lessonId}:${published.revision}`);
      setDirty(false);
      setConfirmPublish(false);
      publishOperationIdRef.current = null;
      setNotice(`Đã xuất bản bài học phiên bản v${published.publishedVersion}. Học sinh đã có thể xem trên Student Web.`);
      await queryClient.invalidateQueries({ queryKey: ['admin-lessons'] });
      queryClient.setQueryData(['admin-lesson', published.lessonId], published);
      if (isNew) {
        savedNewLessonRef.current = null;
        navigate(`/lessons/${published.lessonId}/edit`, { replace: true });
      }
    } catch (err) {
      if (isAxiosError(err) && err.response?.status === 409) {
        setConflict(true);
      }
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleHide = async () => {
    if (!lessonId || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const hidden = await adminService.hideLesson(lessonId, { revision });
      setRevision(hidden.revision);
      setHydratedId(`${hidden.lessonId}:${hidden.revision}`);
      setConfirmHide(false);
      setNotice('Đã ẩn bài học khỏi danh mục học sinh.');
      await queryClient.invalidateQueries({ queryKey: ['admin-lessons'] });
      queryClient.setQueryData(['admin-lesson', hidden.lessonId], hidden);
    } catch (err) {
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewClick = () => {
    if (isNew || dirty) {
      setPreviewPromptOpen(true);
      return;
    }
    navigate(`/lessons/${lessonId}/preview`);
  };

  const currentDetail = detailQuery.data;
  const currentStatus = currentDetail?.status ?? 'DRAFT';
  const nextVersion = (currentDetail?.publishedVersion ?? 0) + 1;

  const movePractice = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= practice.length) return;
    const copy = [...practice];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setPractice(copy);
    markDirty();
  };

  return (
    <Box>
      <AdminTopbar title="Biên tập" />
      <PageContent>
        <Button
          component={Link}
          to={`/lessons?grade=${gradeLevel}`}
          startIcon={<ArrowBack fontSize="small" />}
          sx={{ mb: 1.25, px: 0.75, color: '#5834E8', fontWeight: 700 }}
        >
          Danh sách bài học
        </Button>

        {/* Top Title + Actions bar matching Mockup 07 */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', md: 'center' },
            flexDirection: { xs: 'column', md: 'row' },
            gap: 2,
            mb: 2.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
            <Typography component="h1" variant="h1" sx={{ color: '#111638' }}>
              Biên tập bài học
            </Typography>
            <LessonStatusChip status={currentStatus} hasDraftChanges={currentDetail?.hasDraftChanges || dirty} />
          </Box>

          <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
            {!isNew && currentStatus === 'PUBLISHED' && (
              <Button
                variant="outlined"
                color="error"
                startIcon={<VisibilityOffOutlined fontSize="small" />}
                disabled={saving}
                onClick={() => setConfirmHide(true)}
              >
                Ẩn bài học
              </Button>
            )}
            <Button
              variant="outlined"
              startIcon={<VisibilityOutlined fontSize="small" />}
              disabled={saving}
              onClick={handlePreviewClick}
            >
              Xem trước
            </Button>
            <Button
              variant="outlined"
              startIcon={<SaveOutlined fontSize="small" />}
              disabled={saving}
              onClick={() => { void handleSaveDraft(); }}
            >
              {saving ? 'Đang lưu…' : 'Lưu bản nháp'}
            </Button>
            <Button
              variant="contained"
              startIcon={<PublishOutlined fontSize="small" />}
              disabled={saving || !checks.allReady}
              onClick={() => {
                setSaveError(null);
                setConfirmPublish(true);
              }}
            >
              Xuất bản
            </Button>
          </Box>
        </Box>

        {notice && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>
            {notice}
          </Alert>
        )}

        {conflict && (
          <Alert
            severity="warning"
            sx={{ mb: 2 }}
            action={
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  if (savedNewLessonRef.current && isNew) {
                    setDirty(false);
                    navigate(`/lessons/${savedNewLessonRef.current.lessonId}/edit`, { replace: true });
                    return;
                  }
                  if (dirtyRef.current && !window.confirm('Bỏ các thay đổi chưa lưu và tải lại bài học?')) return;
                  void detailQuery.refetch().then((result) => {
                    if (result.isSuccess) {
                      setHydratedId(null);
                      setDirty(false);
                    }
                  });
                }}
              >
                Tải lại bản mới nhất
              </Button>
            }
          >
            Bài học vừa được cập nhật ở phiên khác (xung đột revision). Tải lại bản mới nhất để đối chiếu trước khi lưu.
          </Alert>
        )}

        <RequestError error={detailQuery.error} retry={() => { void detailQuery.refetch(); }} />
        {!confirmPublish && !confirmHide && <RequestError error={saveError} />}

        {!isNew && detailQuery.isLoading ? (
          <Skeleton variant="rounded" height={420} />
        ) : (
          <Box
            component="fieldset"
            disabled={saving}
            sx={{
              m: 0,
              p: 0,
              border: 0,
              minWidth: 0,
              display: 'grid',
              gap: 2.25,
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.7fr) minmax(270px, 0.72fr)' },
              alignItems: 'start',
            }}
          >
            {/* Main Editor Card */}
            <Card>
              <CardContent sx={{ p: { xs: 2, sm: 2.75 } }}>
                {/* Metadata row: Grade, Chapter, Order */}
                <Box
                  sx={{
                    display: 'grid',
                    gap: 2,
                    gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '1fr 1.6fr 0.8fr' },
                    mb: 2,
                  }}
                >
                  <TextField
                    select
                    size="small"
                    label="Khối"
                    required
                    value={gradeLevel}
                    onChange={(e) => {
                      setGradeLevel(Number(e.target.value));
                      setChapterId('');
                      markDirty();
                    }}
                  >
                    {[1, 2, 3, 4, 5].map((g) => (
                      <MenuItem key={g} value={g}>
                        Khối {g}
                      </MenuItem>
                    ))}
                  </TextField>

                  <TextField
                    select
                    size="small"
                    label="Chương"
                    required
                    value={chapterId}
                    onChange={(e) => {
                      setChapterId(e.target.value);
                      markDirty();
                    }}
                  >
                    {(chaptersQuery.data ?? []).map((ch) => (
                      <MenuItem key={ch.chapterId} value={ch.chapterId}>
                        {ch.sortOrder}. {ch.title}
                      </MenuItem>
                    ))}
                  </TextField>

                  <TextField
                    size="small"
                    type="number"
                    label="Thứ tự"
                    required
                    value={sortOrder}
                    slotProps={{ htmlInput: { min: 1, max: 999 } }}
                    onChange={(e) => {
                      setSortOrder(Math.max(1, Number(e.target.value) || 1));
                      markDirty();
                    }}
                  />
                </Box>

                <TextField
                  fullWidth
                  size="small"
                  label="Tên bài"
                  required
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    markDirty();
                  }}
                  placeholder="Ví dụ: Cộng và trừ trong phạm vi 1.000"
                  sx={{ mb: 2.5 }}
                />

                {/* Segmented Tabs matching Mockup 07 */}
                <Box sx={{ borderBottom: '1px solid #ECEBF7', pb: 1.75, mb: 2.25 }}>
                  <Tabs value={tab} onChange={(_, value: EditorTab) => setTab(value)} variant="fullWidth"
                    aria-label="Phần nội dung bài học"
                    sx={{ minHeight: 40, '& .MuiTab-root': { minWidth: 0, minHeight: 40, px: 0.5, textTransform: 'none' } }}>
                    {[
                      { id: 'theory', label: 'Lý thuyết' },
                      { id: 'examples', label: `Ví dụ (${examples.length})` },
                      { id: 'practice', label: `Bài luyện tập (${practice.length})` },
                    ].map((t) => (
                      <Tab key={t.id} id={`lesson-tab-${t.id}`} aria-controls={`lesson-panel-${t.id}`}
                        value={t.id} label={t.label} />
                    ))}
                  </Tabs>
                </Box>

                {(['theory', 'examples', 'practice'] as const).map((panel) => panel !== tab &&
                  <div key={panel} hidden role="tabpanel" id={`lesson-panel-${panel}`} aria-labelledby={`lesson-tab-${panel}`} />,
                )}
                <Box role="tabpanel" id={`lesson-panel-${tab}`} aria-labelledby={`lesson-tab-${tab}`}>
                {/* Tab 1: Theory */}
                {tab === 'theory' && (
                  <Box sx={{ display: 'grid', gap: 1.5 }}>
                    <TextField
                      label="Nội dung lý thuyết"
                      required
                      multiline
                      minRows={6}
                      fullWidth
                      value={explanation}
                      onChange={(e) => {
                        setExplanation(e.target.value);
                        markDirty();
                      }}
                      placeholder="Giải thích kiến thức trọng tâm ngắn gọn, dễ hiểu cho học sinh tiểu học…"
                      helperText="Hỗ trợ ký hiệu toán học chuẩn (×, :, −, cm², phân số a/b)."
                    />
                  </Box>
                )}

                {/* Tab 2: Examples */}
                {tab === 'examples' && (
                  <Box sx={{ display: 'grid', gap: 2 }}>
                    {examples.map((ex, idx) => (
                      <Box
                        key={ex.id}
                        sx={{ border: '1px solid #E1E2F5', borderRadius: '12px', overflow: 'hidden' }}
                      >
                        <Box
                          sx={{
                            px: 2,
                            py: 1.1,
                            bgcolor: '#F3F1FC',
                            borderBottom: '1px solid #E1E2F5',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <MenuBookOutlined sx={{ fontSize: 18, color: '#5834E8' }} aria-hidden />
                            <Typography sx={{ fontWeight: 700, fontSize: '0.9rem', color: '#111638' }}>
                              Ví dụ {idx + 1} ({ex.level === 'advanced' ? 'Nâng cao' : 'Cơ bản'})
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <TextField
                              select
                              size="small"
                              aria-label={`Mức độ ví dụ ${idx + 1}`}
                              value={ex.level}
                              onChange={(e) => {
                                const copy = [...examples];
                                copy[idx] = { ...ex, level: e.target.value as 'easy' | 'advanced' };
                                setExamples(copy);
                                markDirty();
                              }}
                              sx={{ minWidth: 120, '& .MuiInputBase-root': { height: 32, fontSize: '0.8rem' } }}
                            >
                              <MenuItem value="easy">Cơ bản</MenuItem>
                              <MenuItem value="advanced">Nâng cao</MenuItem>
                            </TextField>
                            {examples.length > 1 && (
                              <Tooltip title="Xóa ví dụ">
                                <IconButton
                                  size="small"
                                  aria-label={`Xóa ví dụ ${idx + 1}`}
                                  onClick={() => {
                                    setExamples(examples.filter((_, i) => i !== idx));
                                    markDirty();
                                  }}
                                  sx={{ color: '#B91C3B' }}
                                >
                                  <DeleteOutline fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Box>
                        </Box>
                        <Box sx={{ p: 2, display: 'grid', gap: 1.5 }}>
                          <TextField
                            size="small"
                            label="Đề ví dụ"
                            required
                            fullWidth
                            value={ex.prompt}
                            onChange={(e) => {
                              const copy = [...examples];
                              copy[idx] = { ...ex, prompt: e.target.value };
                              setExamples(copy);
                              markDirty();
                            }}
                          />
                          <TextField
                            size="small"
                            label="Lời giải / Đáp án"
                            required
                            fullWidth
                            value={ex.answer}
                            onChange={(e) => {
                              const copy = [...examples];
                              copy[idx] = { ...ex, answer: e.target.value };
                              setExamples(copy);
                              markDirty();
                            }}
                          />
                          <TextField
                            size="small"
                            label="Gợi ý (tùy chọn)"
                            fullWidth
                            value={ex.hint ?? ''}
                            onChange={(e) => {
                              const copy = [...examples];
                              copy[idx] = { ...ex, hint: e.target.value };
                              setExamples(copy);
                              markDirty();
                            }}
                          />
                        </Box>
                      </Box>
                    ))}
                    <Box>
                      <Button
                        variant="outlined"
                        startIcon={<Add />}
                        onClick={() => {
                          setExamples([
                            ...examples,
                            { id: createTempId('ex'), level: examples.length === 0 ? 'easy' : 'advanced', prompt: '', answer: '', hint: '' },
                          ]);
                          markDirty();
                        }}
                      >
                        Thêm ví dụ
                      </Button>
                    </Box>
                  </Box>
                )}

                {/* Tab 3: Practice Questions matching Mockup 07 */}
                {tab === 'practice' && (
                  <Box sx={{ display: 'grid', gap: 2 }}>
                    {practice.map((q, idx) => (
                      <Box
                        key={q.id}
                        sx={{ border: '1px solid #E1E2F5', borderRadius: '12px', overflow: 'hidden' }}
                      >
                        <Box
                          sx={{
                            px: 2,
                            py: 1.1,
                            bgcolor: '#F3F1FC',
                            borderBottom: '1px solid #E1E2F5',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 1,
                          }}
                        >
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <MenuBookOutlined sx={{ fontSize: 18, color: '#5834E8' }} aria-hidden />
                            <Typography sx={{ fontWeight: 700, fontSize: '0.92rem', color: '#111638' }}>
                              Câu {idx + 1}
                            </Typography>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Tooltip title="Đưa lên">
                              <span>
                                <IconButton
                                  size="small"
                                  aria-label={`Đưa câu ${idx + 1} lên`}
                                  disabled={idx === 0}
                                  onClick={() => movePractice(idx, -1)}
                                >
                                  <ArrowUpward fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            <Tooltip title="Đưa xuống">
                              <span>
                                <IconButton
                                  size="small"
                                  aria-label={`Đưa câu ${idx + 1} xuống`}
                                  disabled={idx === practice.length - 1}
                                  onClick={() => movePractice(idx, 1)}
                                >
                                  <ArrowDownward fontSize="small" />
                                </IconButton>
                              </span>
                            </Tooltip>
                            {practice.length > 1 && (
                              <Tooltip title="Xóa câu hỏi">
                                <IconButton
                                  size="small"
                                  aria-label={`Xóa câu ${idx + 1}`}
                                  onClick={() => {
                                    setPractice(practice.filter((_, i) => i !== idx));
                                    markDirty();
                                  }}
                                  sx={{ color: '#B91C3B' }}
                                >
                                  <DeleteOutline fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Box>
                        </Box>
                        <Box sx={{ p: 2, display: 'grid', gap: 1.5 }}>
                          <TextField
                            size="small"
                            label="Đề bài"
                            required
                            fullWidth
                            value={q.prompt}
                            onChange={(e) => {
                              const copy = [...practice];
                              copy[idx] = { ...q, prompt: e.target.value };
                              setPractice(copy);
                              markDirty();
                            }}
                            placeholder="Ví dụ: Tính 245 + 132"
                          />
                          <TextField
                            size="small"
                            label="Đáp án"
                            required
                            fullWidth
                            value={q.answer}
                            onChange={(e) => {
                              const copy = [...practice];
                              copy[idx] = { ...q, answer: e.target.value };
                              setPractice(copy);
                              markDirty();
                            }}
                            placeholder="Ví dụ: 377"
                          />
                          <TextField
                            size="small"
                            label="Gợi ý"
                            fullWidth
                            value={q.hint ?? ''}
                            onChange={(e) => {
                              const copy = [...practice];
                              copy[idx] = { ...q, hint: e.target.value };
                              setPractice(copy);
                              markDirty();
                            }}
                            placeholder="Cộng lần lượt hàng đơn vị, hàng chục và hàng trăm."
                          />
                        </Box>
                      </Box>
                    ))}
                    <Box>
                      <Button
                        variant="outlined"
                        startIcon={<Add />}
                        onClick={() => {
                          setPractice([...practice, { id: createTempId('q'), prompt: '', answer: '', hint: '' }]);
                          markDirty();
                        }}
                      >
                        Thêm câu hỏi
                      </Button>
                    </Box>
                  </Box>
                )}
                </Box>
              </CardContent>
            </Card>

            {/* Right Sidebar Checklist Card matching Mockup 07 */}
            <Card component="aside" aria-labelledby="publish-checklist-heading">
              <Box
                className="mvk-card-banner"
                id="publish-checklist-heading"
                sx={{ display: 'flex', alignItems: 'center', gap: 1 }}
              >
                <AssignmentTurnedInOutlined sx={{ fontSize: 20, color: '#5834E8' }} aria-hidden />
                <span>Kiểm tra trước khi xuất bản</span>
              </Box>
              <CardContent sx={{ p: 2.25 }}>
                <Box sx={{ display: 'grid', gap: 2 }}>
                  {[
                    {
                      ok: checks.infoOk,
                      title: 'Thông tin bài học',
                      desc: checks.infoOk
                        ? 'Khối, chương, thứ tự và tên bài đã đầy đủ.'
                        : 'Vui lòng điền đủ khối, chương, thứ tự và tên bài.',
                    },
                    {
                      ok: checks.theoryAndExamplesOk,
                      title: 'Lý thuyết và ví dụ',
                      desc: checks.theoryAndExamplesOk
                        ? 'Đã có nội dung lý thuyết và ví dụ.'
                        : 'Cần có nội dung lý thuyết và ít nhất 1 ví dụ có đề và lời giải.',
                    },
                    {
                      ok: checks.practiceOk,
                      title: 'Đáp án bài luyện tập',
                      desc: checks.practiceOk
                        ? 'Các câu hỏi bài luyện tập đã có đáp án.'
                        : 'Mỗi câu luyện tập cần có đủ đề bài và đáp án.',
                    },
                  ].map((item, i) => (
                    <Box
                      key={item.title}
                      sx={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 1.25,
                        pt: i === 0 ? 0 : 1.75,
                        borderTop: i === 0 ? 0 : '1px solid #ECEBF7',
                      }}
                    >
                      {item.ok ? (
                        <CheckBoxIcon sx={{ color: '#16A34A', fontSize: 22, mt: 0.1 }} aria-hidden />
                      ) : (
                        <ErrorOutlineIcon sx={{ color: '#D97706', fontSize: 22, mt: 0.1 }} aria-hidden />
                      )}
                      <Box>
                        <Typography variant="subtitle2" sx={{ color: '#111638', fontWeight: 700 }}>
                          {item.title}
                        </Typography>
                        <Typography variant="caption" sx={{ color: '#4A5273', display: 'block', mt: 0.25 }}>
                          {item.desc}
                        </Typography>
                      </Box>
                    </Box>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Box>
        )}

        <ConfirmDialog
          open={blocker.state === 'blocked'}
          title="Rời trang khi chưa lưu?"
          message="Các thay đổi trong biểu mẫu chưa được lưu."
          confirmText="Rời trang"
          cancelText="Tiếp tục chỉnh sửa"
          isDestructive
          onConfirm={() => blocker.proceed?.()}
          onCancel={() => blocker.reset?.()}
        />

        {/* Confirm Publish Dialog */}
        <ConfirmDialog
          open={confirmPublish}
          title="Xác nhận xuất bản bài học"
          message={`Xuất bản bài "${title || '(Chưa đặt tên)'}" · Khối ${gradeLevel} thành phiên bản v${nextVersion}? Sau khi xuất bản, học sinh sẽ thấy nội dung mới trên Student Web.`}
          confirmText="Xuất bản ngay"
          loading={saving}
          error={saveError}
          onCancel={() => {
            setConfirmPublish(false);
            const saved = savedNewLessonRef.current;
            if (isNew && saved && !dirtyRef.current) navigate(`/lessons/${saved.lessonId}/edit`, { replace: true });
          }}
          onConfirm={() => { void handlePublish(); }}
        />

        {/* Confirm Hide Dialog */}
        <ConfirmDialog
          open={confirmHide}
          title="Ẩn bài học khỏi danh mục"
          message={`Ẩn bài "${title}" khỏi danh mục Student Web? ID bài học, phiên bản và lịch sử vẫn được giữ nguyên.`}
          confirmText="Ẩn bài học"
          isDestructive
          loading={saving}
          error={saveError}
          onCancel={() => setConfirmHide(false)}
          onConfirm={() => { void handleHide(); }}
        />

        {/* Unsaved changes before preview */}
        <ConfirmDialog
          open={previewPromptOpen}
          title="Lưu bản nháp trước khi xem trước"
          message="Bạn có thay đổi chưa lưu. Lưu bản nháp ngay để màn hình Xem trước hiển thị đúng phiên bản vừa chỉnh sửa?"
          confirmText="Lưu nháp và xem trước"
          loading={saving}
          error={saveError}
          onCancel={() => setPreviewPromptOpen(false)}
          onConfirm={() => {
            void handleSaveDraft().then((saved) => {
              if (saved) {
                setPreviewPromptOpen(false);
                navigate(`/lessons/${saved.lessonId}/preview`);
              }
            });
          }}
        />
      </PageContent>
    </Box>
  );
}
