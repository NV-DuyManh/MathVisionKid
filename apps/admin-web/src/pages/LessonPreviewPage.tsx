import { checkPracticeAnswer } from '../../../../packages/shared-contracts/src/practiceAnswer';
import { useRef, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, Skeleton, TextField, Typography } from '@mui/material';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import PublishOutlined from '@mui/icons-material/PublishOutlined';
import LaptopMacOutlined from '@mui/icons-material/LaptopMacOutlined';
import SmartphoneOutlined from '@mui/icons-material/SmartphoneOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import AssignmentTurnedInOutlined from '@mui/icons-material/AssignmentTurnedInOutlined';
import LightbulbOutlined from '@mui/icons-material/LightbulbOutlined';
import CheckOutlined from '@mui/icons-material/CheckOutlined';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { adminService } from '../services/api/adminService';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { RequestError } from '../components/common/RequestError';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { LessonStatusChip } from '../components/lessons/LessonStatusChip';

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

export function LessonPreviewPage() {
  const { lessonId = '' } = useParams();
  const queryClient = useQueryClient();
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [source, setSource] = useState<'draft' | 'published'>('draft');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, 'correct' | 'incorrect'>>({});
  const [hintsOpen, setHintsOpen] = useState<Record<string, boolean>>({});
  const [confirmPublish, setConfirmPublish] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<unknown>(null);
  const [notice, setNotice] = useState('');
  const opIdRef = useRef<string | null>(null);

  const query = useQuery({
    queryKey: ['admin-lesson', lessonId],
    queryFn: () => adminService.getLesson(lessonId),
    enabled: Boolean(lessonId),
  });

  const detail = query.data;
  const activeSnapshot =
    source === 'published' && detail?.published ? detail.published : detail?.draft;

  const handlePublish = async () => {
    if (!detail || publishing) return;
    setPublishing(true);
    setPublishError(null);
    try {
      if (!opIdRef.current) opIdRef.current = createUuid();
      const published = await adminService.publishLesson(detail.lessonId, {
        revision: detail.revision,
        operationId: opIdRef.current,
      });
      opIdRef.current = null;
      setConfirmPublish(false);
      setNotice(`Đã xuất bản bài học phiên bản v${published.publishedVersion}.`);
      queryClient.setQueryData(['admin-lesson', detail.lessonId], published);
      await queryClient.invalidateQueries({ queryKey: ['admin-lessons'] });
    } catch (err) {
      setPublishError(err);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <Box>
      <AdminTopbar title="Xem trước" />
      <PageContent>
        {/* Top bar matching Mockup 08 */}
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: { xs: 'flex-start', md: 'center' },
            flexDirection: { xs: 'column', md: 'row' },
            gap: 2,
            mb: 2,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Typography component="h1" variant="h1" sx={{ color: '#111638' }}>
              Xem trước bài học
            </Typography>
            {detail && (
              <>
                <LessonStatusChip status={detail.status} hasDraftChanges={detail.hasDraftChanges} />
                <Typography variant="body2" sx={{ color: '#4A5273' }}>
                  {source === 'draft' && (detail.status !== 'PUBLISHED' || detail.hasDraftChanges)
                    ? 'Học sinh chưa thấy bản nháp này.'
                    : `Đang xem phiên bản công bố v${detail.publishedVersion}.`}
                </Typography>
              </>
            )}
          </Box>

          <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
            <Button
              component={Link}
              to={`/lessons/${lessonId}/edit`}
              variant="outlined"
              startIcon={<ChevronLeft />}
            >
              Quay lại biên tập
            </Button>
            {detail && (
              <Button
                variant="contained"
                startIcon={<PublishOutlined fontSize="small" />}
                onClick={() => {
                  setPublishError(null);
                  setConfirmPublish(true);
                }}
              >
                Xuất bản
              </Button>
            )}
          </Box>
        </Box>

        {notice && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>
            {notice}
          </Alert>
        )}

        <RequestError error={query.error} retry={() => { void query.refetch(); }} />

        {/* Controls: Viewport + Version switcher */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 2.25 }}>
          <div className="mvk-seg" role="group" aria-label="Chế độ màn hình xem trước">
            <button
              type="button"
              aria-pressed={viewport === 'desktop'}
              onClick={() => setViewport('desktop')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <LaptopMacOutlined sx={{ fontSize: 17 }} aria-hidden />
              Máy tính
            </button>
            <button
              type="button"
              aria-pressed={viewport === 'mobile'}
              onClick={() => setViewport('mobile')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              <SmartphoneOutlined sx={{ fontSize: 17 }} aria-hidden />
              Điện thoại
            </button>
          </div>

          {detail?.published && (
            <div className="mvk-seg" role="group" aria-label="Phiên bản xem trước">
              <button
                type="button"
                aria-pressed={source === 'draft'}
                onClick={() => setSource('draft')}
              >
                Bản nháp hiện tại
              </button>
              <button
                type="button"
                aria-pressed={source === 'published'}
                onClick={() => setSource('published')}
              >
                Đang công bố (v{detail.publishedVersion})
              </button>
            </div>
          )}
        </Box>

        {query.isLoading ? (
          <Skeleton variant="rounded" height={420} />
        ) : (
          detail &&
          activeSnapshot && (
            <Box
              sx={{
                mx: 'auto',
                width: viewport === 'mobile' ? 'min(100%, 390px)' : '100%',
                transition: 'width 200ms ease',
              }}
            >
              <Card sx={{ borderRadius: '18px', borderColor: '#DCD9F5' }}>
                <CardContent sx={{ p: { xs: 2.25, sm: 3.5 } }}>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 1.25 }}>
                    <Chip
                      size="small"
                      label={`Khối ${detail.gradeLevel}`}
                      sx={{ bgcolor: '#E9E5FF', color: '#3C2DAB', fontWeight: 700 }}
                    />
                    <Chip
                      size="small"
                      label={detail.chapterTitle}
                      sx={{ bgcolor: '#EEEBFF', color: '#492BC7', fontWeight: 700 }}
                    />
                  </Box>

                  <Typography
                    component="h2"
                    sx={{
                      fontSize: viewport === 'mobile' ? '1.45rem' : '1.9rem',
                      fontWeight: 800,
                      color: '#111638',
                      lineHeight: 1.2,
                      mb: 2.5,
                    }}
                  >
                    {activeSnapshot.title}
                  </Typography>

                  <Box
                    sx={{
                      display: 'grid',
                      gap: 2.25,
                      gridTemplateColumns: viewport === 'mobile' ? 'minmax(0, 1fr)' : { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
                      alignItems: 'start',
                    }}
                  >
                    {/* Left: Theory & Examples */}
                    <Box sx={{ border: '1px solid #E1E2F5', borderRadius: '14px', overflow: 'hidden' }}>
                      <Box
                        sx={{
                          px: 2.25,
                          py: 1.5,
                          bgcolor: '#F1EEFF',
                          borderBottom: '1px solid #E1E2F5',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                        }}
                      >
                        <MenuBookOutlined sx={{ color: '#5834E8', fontSize: 20 }} aria-hidden />
                        <Typography sx={{ fontWeight: 800, color: '#3C2DAB', fontSize: '1.05rem' }}>
                          Lý thuyết
                        </Typography>
                      </Box>
                      <Box sx={{ p: 2.25, display: 'grid', gap: 2 }}>
                        <Typography sx={{ color: '#111638', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
                          {activeSnapshot.explanation || 'Chưa có nội dung lý thuyết.'}
                        </Typography>

                        {(activeSnapshot.examples ?? []).map((ex, idx) => (
                          <Box
                            key={ex.id}
                            sx={{
                              p: 2,
                              borderRadius: '12px',
                              bgcolor: '#FFF8E6',
                              border: '1px solid #F6DC9C',
                            }}
                          >
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1, color: '#9A5B13', fontWeight: 800 }}>
                              <LightbulbOutlined sx={{ fontSize: 18 }} aria-hidden />
                              <span>Ví dụ {idx + 1}:</span>
                            </Box>
                            <Typography sx={{ color: '#111638', fontWeight: 600, mb: 1 }}>
                              {ex.prompt}
                            </Typography>
                            <Box
                              sx={{
                                p: 1.5,
                                borderRadius: '10px',
                                bgcolor: '#FFFFFF',
                                textAlign: 'center',
                                fontWeight: 800,
                                fontSize: '1.1rem',
                                color: '#3C2DAB',
                              }}
                            >
                              {ex.answer}
                            </Box>
                          </Box>
                        ))}
                      </Box>
                    </Box>

                    {/* Right: Interactive Practice (no progress saved, answers hidden) */}
                    <Box sx={{ border: '1px solid #E1E2F5', borderRadius: '14px', overflow: 'hidden' }}>
                      <Box
                        sx={{
                          px: 2.25,
                          py: 1.5,
                          bgcolor: '#F1EEFF',
                          borderBottom: '1px solid #E1E2F5',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                        }}
                      >
                        <AssignmentTurnedInOutlined sx={{ color: '#5834E8', fontSize: 20 }} aria-hidden />
                        <Typography sx={{ fontWeight: 800, color: '#3C2DAB', fontSize: '1.05rem' }}>
                          Bài luyện tập
                        </Typography>
                      </Box>
                      <Box sx={{ p: 2.25, display: 'grid', gap: 2.25 }}>
                        {(activeSnapshot.practice ?? []).length === 0 ? (
                          <Typography color="text.secondary" variant="body2">
                            Chưa có câu hỏi bài luyện tập.
                          </Typography>
                        ) : (
                          activeSnapshot.practice.map((q, idx) => {
                            const val = answers[q.id] ?? '';
                            const res = results[q.id];
                            const showHint = Boolean(hintsOpen[q.id]);
                            return (
                              <Box
                                key={q.id}
                                sx={{
                                  pt: idx === 0 ? 0 : 2,
                                  borderTop: idx === 0 ? 0 : '1px solid #ECEBF7',
                                  display: 'grid',
                                  gap: 1.25,
                                }}
                              >
                                <Box>
                                  <Chip
                                    size="small"
                                    label={`Câu ${idx + 1}`}
                                    sx={{ bgcolor: '#E9E5FF', color: '#3C2DAB', fontWeight: 700, mb: 1 }}
                                  />
                                  <Typography sx={{ fontWeight: 700, color: '#111638', fontSize: '1.02rem' }}>
                                    {q.prompt}
                                  </Typography>
                                </Box>
                                <TextField
                                  size="small"
                                  fullWidth
                                  placeholder="Nhập đáp án"
                                  slotProps={{ htmlInput: { 'aria-label': `Đáp án câu ${idx + 1}` } }}
                                  value={val}
                                  onChange={(e) => {
                                    setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
                                    setResults((prev) => {
                                      const next = { ...prev };
                                      delete next[q.id];
                                      return next;
                                    });
                                  }}
                                />
                                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                  <Button
                                    variant="contained"
                                    size="small"
                                    startIcon={<CheckOutlined fontSize="small" />}
                                    disabled={!val.trim()}
                                    onClick={() => {
                                      const ok = checkPracticeAnswer(val, q.answer, q.prompt);
                                      setResults((prev) => ({ ...prev, [q.id]: ok ? 'correct' : 'incorrect' }));
                                    }}
                                  >
                                    Kiểm tra
                                  </Button>
                                  <Button
                                    variant="outlined"
                                    size="small"
                                    startIcon={<LightbulbOutlined fontSize="small" />}
                                    onClick={() =>
                                      setHintsOpen((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                                    }
                                  >
                                    {showHint ? 'Ẩn gợi ý' : 'Xem gợi ý'}
                                  </Button>
                                </Box>
                                {res === 'correct' && (
                                  <Alert severity="success" sx={{ py: 0.25 }}>
                                    Chính xác! (Chế độ xem trước không lưu tiến độ học sinh.)
                                  </Alert>
                                )}
                                {res === 'incorrect' && (
                                  <Alert severity="warning" sx={{ py: 0.25 }}>
                                    Chưa đúng. Thử kiểm tra lại hoặc mở gợi ý.
                                  </Alert>
                                )}
                                {showHint && (
                                  <Box sx={{ p: 1.5, borderRadius: '10px', bgcolor: '#F4F2FD', border: '1px solid #DFDCFA' }}>
                                    <Typography variant="body2" sx={{ color: '#3C2DAB' }}>
                                      {q.hint || activeSnapshot.explanation || 'Chưa có gợi ý riêng cho câu này.'}
                                    </Typography>
                                  </Box>
                                )}
                              </Box>
                            );
                          })
                        )}
                      </Box>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Box>
          )
        )}

        <ConfirmDialog
          open={confirmPublish}
          title="Xác nhận xuất bản bài học"
          message={`Xuất bản bài "${detail?.draft.title || ''}" · Khối ${detail?.gradeLevel ?? ''} thành phiên bản v${(detail?.publishedVersion ?? 0) + 1}?`}
          confirmText="Xuất bản ngay"
          loading={publishing}
          error={publishError}
          onCancel={() => setConfirmPublish(false)}
          onConfirm={() => { void handlePublish(); }}
        />
      </PageContent>
    </Box>
  );
}
