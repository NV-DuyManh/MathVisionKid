import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControl,
  Grid,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  TextField,
  Typography,
} from '@mui/material';
import RotateRightOutlined from '@mui/icons-material/RotateRightOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import DeleteOutlineOutlined from '@mui/icons-material/DeleteOutlineOutlined';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import PageHeader from '../components/common/PageHeader';
import { examApi, type ExamErrorAnnotationDto } from '../services/api/examApi';
import { newCreationRequestId } from '../services/api/newCreationRequestId';

export default function AssessmentSubmissionPage() {
  const { id: periodId = '', subId = '' } = useParams();
  const queryClient = useQueryClient();
  const { data: detail, isLoading, isError, refetch } = useQuery({
    queryKey: ['teacher-exam-submission', subId],
    queryFn: () => examApi.getSubmissionDetail(subId),
    enabled: Boolean(subId),
  });

  const [activePageIndex, setActivePageIndex] = useState(0);
  const [pageBlobUrl, setPageBlobUrl] = useState<string>('');
  const [annotations, setAnnotations] = useState<ExamErrorAnnotationDto[]>([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>('');
  const [scores, setScores] = useState<Record<string, string>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [generalComment, setGeneralComment] = useState('');
  const [editClassification, setEditClassification] = useState('INITIAL_FINALIZE');
  const [editReason, setEditReason] = useState('');
  const [recheckReplies, setRecheckReplies] = useState<Record<string, string>>({});
  const replyInFlight = useRef(false);
  const pendingReply = useRef<{ intent: string; operationId: string } | null>(null);

  // Interactive box drawing state
  const canvasRef = useRef<HTMLDivElement>(null);
  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [drawDraft, setDrawDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!detail) return;
    setAnnotations(detail.annotations || []);
    if (detail.questions.length > 0) {
      setSelectedQuestionId((prev) => prev || detail.questions[0].questionId);
    }
    const nextScores: Record<string, string> = {};
    const nextComments: Record<string, string> = {};
    detail.questions.forEach((q) => {
      const val = q.teacherScore ?? q.aiProposedScore;
      nextScores[q.questionId] = val !== null && val !== undefined ? String(val) : '';
      nextComments[q.questionId] = q.teacherComment || '';
    });
    setScores(nextScores);
    setComments(nextComments);
  }, [detail]);

  const activePage = detail?.pages?.[activePageIndex];
  const activePageId = activePage?.pageId;
  const activePageVersion = activePage?.pageVersion;

  useEffect(() => {
    if (!activePageId) return;
    let cancelled = false;
    let createdUrl = '';
    (async () => {
      try {
        const url = await examApi.fetchProtectedBlobUrl(`/teacher/assessments/pages/${encodeURIComponent(activePageId)}/image`);
        if (cancelled) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setPageBlobUrl(url);
      } catch {
        if (!cancelled) setPageBlobUrl('');
      }
    })();
    return () => {
      cancelled = true;
      if (createdUrl.startsWith('blob:')) URL.revokeObjectURL(createdUrl);
    };
  }, [activePageId, activePageVersion]);

  if (isLoading) return <Skeleton variant="rounded" height={420} />;
  if (isError || !detail) {
    return <Alert severity="error">Không tải được chi tiết bài làm của học sinh.</Alert>;
  }

  const pageAnnotations = annotations.filter(
    (a) => activePage && a.pageId === activePage.pageId && a.pageVersion === activePage.pageVersion,
  );

  const getRelativePoint = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!activePage || !selectedQuestionId) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    setDrawStart(pt);
    setDrawDraft({ x: pt.x, y: pt.y, w: 0.01, h: 0.01 });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!drawStart) return;
    const pt = getRelativePoint(e.clientX, e.clientY);
    setDrawDraft({
      x: Math.min(drawStart.x, pt.x),
      y: Math.min(drawStart.y, pt.y),
      w: Math.max(0.02, Math.abs(pt.x - drawStart.x)),
      h: Math.max(0.02, Math.abs(pt.y - drawStart.y)),
    });
  };

  const handleMouseUp = () => {
    if (!drawStart || !drawDraft || !activePage || !selectedQuestionId) {
      setDrawStart(null);
      setDrawDraft(null);
      return;
    }
    if (drawDraft.w >= 0.03 && drawDraft.h >= 0.03) {
      setAnnotations((prev) => [
        ...prev,
        {
          questionId: selectedQuestionId,
          pageId: activePage.pageId,
          pageVersion: activePage.pageVersion,
          x: Number(drawDraft.x.toFixed(4)),
          y: Number(drawDraft.y.toFixed(4)),
          w: Number(drawDraft.w.toFixed(4)),
          h: Number(drawDraft.h.toFixed(4)),
          commentText: 'Cô đánh dấu bước cần sửa.',
          sourceType: 'TEACHER',
        },
      ]);
    }
    setDrawStart(null);
    setDrawDraft(null);
  };

  const handleSave = async (finalizeSubmission: boolean) => {
    setError(null);
    setBusy(true);
    try {
      await examApi.saveGrading(subId, {
        expectedLockVersion: detail.lockVersion,
        editClassification,
        reason: editReason || undefined,
        generalComment: generalComment || undefined,
        operationId: newCreationRequestId(),
        questionGrades: detail.questions.map((q) => ({
          questionId: q.questionId,
          ocrTranscript: q.ocrTranscript || undefined,
          teacherScore: scores[q.questionId] !== '' ? Number(scores[q.questionId]) : null,
          teacherComment: comments[q.questionId] || undefined,
        })),
        annotations,
        finalizeSubmission,
      });
      setNotice(finalizeSubmission ? 'Đã chốt điểm bài làm.' : 'Đã lưu nháp điểm và khung lỗi.');
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessment-detail', periodId] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa lưu được điểm.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishSingle = async () => {
    setError(null);
    setBusy(true);
    try {
      await examApi.publishSubmissions(periodId, {
        operationId: newCreationRequestId(),
        examSubmissionIds: [subId],
      });
      setNotice('Đã trả kết quả riêng cho học sinh.');
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessment-detail', periodId] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Cần Chốt điểm trước khi Trả bài.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplyRecheck = async (recheckId: string, reviseGrades: boolean) => {
    if (replyInFlight.current) return;
    const teacherResponse = recheckReplies[recheckId]?.trim();
    if (!teacherResponse) {
      setError('Vui lòng nhập phản hồi gửi lại cho học sinh.');
      return;
    }
    const payload = {
      expectedLockVersion: detail.lockVersion,
      teacherResponse,
      reviseGrades,
      commentOnly: !reviseGrades,
      generalComment: generalComment || undefined,
      questionGrades: detail.questions.map(q => ({
        questionId: q.questionId,
        teacherScore: scores[q.questionId] !== '' ? Number(scores[q.questionId]) : null,
        teacherComment: comments[q.questionId] || undefined,
      })),
      annotations,
    };
    const intent = JSON.stringify([recheckId, payload]);
    if (pendingReply.current?.intent !== intent) {
      pendingReply.current = { intent, operationId: newCreationRequestId() };
    }
    replyInFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await examApi.replyRecheck(recheckId, { ...payload, operationId: pendingReply.current.operationId });
      pendingReply.current = null;
      setRecheckReplies(previous => ({ ...previous, [recheckId]: '' }));
      setNotice('Đã trả lời yêu cầu xem lại điểm và cập nhật lịch sử.');
      await refetch();
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessment-detail', periodId] });
      void queryClient.invalidateQueries({ queryKey: ['teacher-assessments'] });
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa xử lý được yêu cầu xem lại.');
    } finally {
      replyInFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title={`${detail.studentName} · ${detail.examTitle}`}
        description={`Nguồn: ${detail.sourceChannel === 'STUDENT_TIMED_UPLOAD' ? 'Học sinh nộp từ xa' : 'Giáo viên nhập bài giấy'} · Mã đề ${detail.variantCode} · Phiên bản đề v${detail.specVersionNumber} · Trạng thái: ${detail.status}`}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button variant="outlined" disabled={busy} onClick={() => void handleSave(false)}>
              Lưu nháp
            </Button>
            <Button variant="contained" startIcon={<CheckCircleOutlined />} disabled={busy} onClick={() => void handleSave(true)}>
              Chốt điểm
            </Button>
            <Button variant="contained" color="success" startIcon={<SendOutlined />} disabled={busy || detail.status !== 'FINALIZED'} onClick={() => void handlePublishSingle()}>
              Trả bài
            </Button>
          </Box>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }}>{notice}</Alert>}

      <Grid container spacing={2.5}>
        {/* Left: Page viewer + Bounding Box Drawing */}
        <Grid size={{ xs: 12, lg: 7 }}>
          <Card>
            <CardContent sx={{ display: 'grid', gap: 1.5 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                  {detail.pages.map((pg, idx) => (
                    <Chip
                      key={pg.pageId}
                      label={`Trang ${pg.pageOrder} (v${pg.pageVersion})`}
                      color={idx === activePageIndex ? 'primary' : 'default'}
                      onClick={() => setActivePageIndex(idx)}
                    />
                  ))}
                </Box>
                {activePage && (
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button
                      size="small"
                      startIcon={<RotateRightOutlined />}
                      disabled={busy}
                      onClick={() => void examApi.rotatePage(subId, activePage.pageId, 90).then(() => refetch())}
                    >
                      Xoay 90°
                    </Button>
                    <Button size="small" component="label" startIcon={<UploadFileOutlined />} disabled={busy}>
                      Thay ảnh mới
                      <input
                        type="file"
                        hidden
                        accept="image/jpeg,image/png"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void examApi.replacePage(subId, activePage.pageId, file).then(() => refetch());
                        }}
                      />
                    </Button>
                  </Box>
                )}
              </Box>

              <Typography variant="caption" color="text.secondary">
                Kéo chuột trực tiếp lên ảnh để khoanh khung lỗi cho câu hỏi đang chọn bên phải. Khung lỗi gắn chặt với đúng phiên bản ảnh (v{activePage?.pageVersion ?? 1}).
              </Typography>

              <Box
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                sx={{
                  position: 'relative',
                  width: '100%',
                  borderRadius: 2,
                  overflow: 'hidden',
                  border: '1px solid #CBD5E1',
                  userSelect: 'none',
                  cursor: 'crosshair',
                }}
              >
                {pageBlobUrl ? (
                  <Box component="img" src={pageBlobUrl} alt="Ảnh bài làm" draggable={false} sx={{ display: 'block', width: '100%' }} />
                ) : (
                  <Box sx={{ p: 4, textAlign: 'center' }}>Đang tải ảnh bài làm…</Box>
                )}

                {pageAnnotations.map((box, bIdx) => (
                  <Box
                    key={box.annotationId || `draft-${bIdx}`}
                    sx={{
                      position: 'absolute',
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                      border: '2px solid #DC2626',
                      bgcolor: 'rgba(220, 38, 38, 0.12)',
                      pointerEvents: 'none',
                    }}
                  />
                ))}

                {drawDraft && (
                  <Box
                    sx={{
                      position: 'absolute',
                      left: `${drawDraft.x * 100}%`,
                      top: `${drawDraft.y * 100}%`,
                      width: `${drawDraft.w * 100}%`,
                      height: `${drawDraft.h * 100}%`,
                      border: '2px dashed #4A2BD0',
                      bgcolor: 'rgba(74, 43, 208, 0.1)',
                      pointerEvents: 'none',
                    }}
                  />
                )}
              </Box>

              {pageAnnotations.length > 0 && (
                <Box sx={{ display: 'grid', gap: 1 }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                    Khung lỗi trên trang hiện tại ({pageAnnotations.length})
                  </Typography>
                  {pageAnnotations.map((box, idx) => (
                    <Box key={box.annotationId || idx} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <TextField
                        size="small"
                        fullWidth
                        label={`Nhận xét khung #${idx + 1}`}
                        value={box.commentText}
                        onChange={(e) => {
                          const target = box;
                          setAnnotations((prev) => prev.map((it) => (it === target ? { ...it, commentText: e.target.value } : it)));
                        }}
                      />
                      <Button
                        size="small"
                        color="error"
                        startIcon={<DeleteOutlineOutlined />}
                        onClick={() => setAnnotations((prev) => prev.filter((it) => it !== box))}
                      >
                        Xóa
                      </Button>
                    </Box>
                  ))}
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>

        {/* Right: Per-Question Grading, Edit Classification, Recheck & History */}
        <Grid size={{ xs: 12, lg: 5 }} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Card>
            <CardContent sx={{ display: 'grid', gap: 1.75 }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>
                Chấm từng câu (tổng hợp số thập phân chính xác)
              </Typography>

              {detail.questions.map((q) => (
                <Box
                  key={q.questionId}
                  onClick={() => setSelectedQuestionId(q.questionId)}
                  sx={{
                    p: 1.5,
                    borderRadius: 2,
                    border: selectedQuestionId === q.questionId ? '1.5px solid #4A2BD0' : '1px solid #E2E8F0',
                    bgcolor: selectedQuestionId === q.questionId ? '#F5F3FF' : '#FFFFFF',
                    display: 'grid',
                    gap: 1,
                    cursor: 'pointer',
                  }}
                >
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {q.questionCode} · Tối đa {q.maxScore} điểm
                    </Typography>
                    <Chip size="small" label={q.aiStatus} />
                  </Box>
                  <Typography variant="body2">{q.promptText}</Typography>
                  {q.ocrTranscript && (
                    <Typography variant="caption" color="text.secondary">
                      OCR đọc được: {q.ocrTranscript}
                    </Typography>
                  )}
                  {q.aiReason && (
                    <Typography variant="caption" sx={{ color: '#B45309' }}>
                      Gợi ý hệ thống: {q.aiReason}
                    </Typography>
                  )}
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <TextField
                      size="small"
                      type="number"
                      slotProps={{ htmlInput: { step: '0.25', min: '0', max: String(q.maxScore) } }}
                      label="Điểm cô chốt"
                      sx={{ width: 130 }}
                      value={scores[q.questionId] ?? ''}
                      onChange={(e) => setScores((prev) => ({ ...prev, [q.questionId]: e.target.value }))}
                    />
                    <TextField
                      size="small"
                      fullWidth
                      label="Nhận xét riêng câu"
                      value={comments[q.questionId] ?? ''}
                      onChange={(e) => setComments((prev) => ({ ...prev, [q.questionId]: e.target.value }))}
                    />
                  </Box>
                </Box>
              ))}

              <Divider />
              <FormControl size="small" fullWidth>
                <InputLabel>Bản chất thay đổi khi lưu</InputLabel>
                <Select
                  label="Bản chất thay đổi khi lưu"
                  value={editClassification}
                  onChange={(e) => setEditClassification(String(e.target.value))}
                >
                  <MenuItem value="INITIAL_FINALIZE">Chốt điểm lần đầu</MenuItem>
                  <MenuItem value="OCR_FIX">Sửa nhận dạng (chỉ cập nhật bằng chứng bài này)</MenuItem>
                  <MenuItem value="SINGLE_ADJUSTMENT">Điều chỉnh riêng cho em này</MenuItem>
                  <MenuItem value="RUBRIC_REGRADE">Đổi quy tắc chấm chung</MenuItem>
                  <MenuItem value="COMMENT_ONLY">Chỉ sửa nhận xét / khung lỗi</MenuItem>
                </Select>
              </FormControl>
              <TextField size="small" label="Nhận xét tổng quát" value={generalComment} onChange={(e) => setGeneralComment(e.target.value)} />
              <TextField size="small" label="Lý do chỉnh điểm (lưu lịch sử)" value={editReason} onChange={(e) => setEditReason(e.target.value)} />
            </CardContent>
          </Card>

          {/* Recheck Requests */}
          {detail.recheckRequests.length > 0 && (
            <Card>
              <CardContent sx={{ display: 'grid', gap: 1.5 }}>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Yêu cầu xem lại điểm ({detail.recheckRequests.length})
                </Typography>
                {detail.recheckRequests.map((rr) => (
                  <Box key={rr.recheckId} sx={{ p: 1.5, borderRadius: 2, border: '1px solid #E2E8F0', display: 'grid', gap: 1 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                      <Chip size="small" label={rr.status} color={rr.status === 'RESOLVED' ? 'success' : 'warning'} />
                      {rr.beforeScore !== null && rr.afterScore !== null && (
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>
                          {rr.beforeScore} → {rr.afterScore} điểm
                        </Typography>
                      )}
                    </Box>
                    <Typography variant="body2">Lý do em gửi: {rr.reason}</Typography>
                    {rr.status !== 'RESOLVED' ? (
                      <>
                        <TextField size="small" label="Phản hồi của cô" disabled={busy} value={recheckReplies[rr.recheckId] || ''} onChange={(e) => { const value = e.target.value; setRecheckReplies(previous => ({ ...previous, [rr.recheckId]: value })); }} />
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          <Button size="small" variant="outlined" disabled={busy} onClick={() => void handleReplyRecheck(rr.recheckId, false)}>
                            Giữ nguyên điểm & trả lời
                          </Button>
                          <Button size="small" variant="contained" disabled={busy} onClick={() => void handleReplyRecheck(rr.recheckId, true)}>
                            Trả bản sửa mới
                          </Button>
                        </Box>
                      </>
                    ) : (
                      <Typography variant="caption" color="text.secondary">
                        Cô đã phản hồi: {rr.teacherResponse}
                      </Typography>
                    )}
                  </Box>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Version History */}
          {detail.gradeHistory.length > 0 && (
            <Card>
              <CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                  Lịch sử phiên bản điểm ({detail.gradeHistory.length})
                </Typography>
                {detail.gradeHistory.map((hv) => (
                  <Box key={hv.gradeVersionId} sx={{ py: 0.75, borderBottom: '1px solid #F1F5F9', display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="caption">
                      v{hv.versionNumber} · {hv.editClassification} {hv.isPublished ? '(Đã công bố)' : '(Chốt nháp)'}
                    </Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>
                      {hv.totalScore} / {hv.maxScore}
                    </Typography>
                  </Box>
                ))}
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>
    </Box>
  );
}
