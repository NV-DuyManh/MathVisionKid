import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';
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
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Switch,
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
import Add from '@mui/icons-material/Add';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Class, TeacherQuizAnalytics, TeacherQuizQuestion } from '../types';
import ErrorState from '../components/common/ErrorState';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';

export default function QuizBuilderPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'create';
  const navigate = useNavigate();

  const [tab, setTab] = useState<'builder' | 'analytics'>('builder');
  const [classes, setClasses] = useState<Class[]>([]);
  const [analytics, setAnalytics] = useState<TeacherQuizAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState('');
  const [gradeLevel, setGradeLevel] = useState<number>(3);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<string>('15');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [hintsEnabled, setHintsEnabled] = useState(true);
  const [questions, setQuestions] = useState<TeacherQuizQuestion[]>([]);

  // Generator modal
  const [genOpen, setGenOpen] = useState(false);
  const [genOp, setGenOp] = useState('MIXED');
  const [genDiff, setGenDiff] = useState('MEDIUM');
  const [genType, setGenType] = useState<'NUMERIC' | 'MCQ'>('NUMERIC');
  const [genCount, setGenCount] = useState(5);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const cls = await AppTeacherService.getClasses({ archived: 'active' });
      setClasses(cls);
      if (!isNew && id) {
        const [detail, stats] = await Promise.all([
          AppTeacherService.getQuiz(id),
          AppTeacherService.getQuizAnalytics(id),
        ]);
        setTitle(detail.quiz.title);
        setDescription(detail.quiz.description || '');
        setClassId(detail.quiz.classId || '');
        setGradeLevel(detail.quiz.gradeLevel ?? 3);
        setTimeLimitMinutes(detail.quiz.timeLimitMinutes != null ? String(detail.quiz.timeLimitMinutes) : '');
        setShuffleQuestions(detail.quiz.shuffleQuestions);
        setHintsEnabled(detail.quiz.hintsEnabled);
        setQuestions(detail.questions || []);
        setAnalytics(stats);
      } else if (cls.length > 0) {
        setClassId(cls[0].id);
        setGradeLevel(cls[0].gradeLevel ?? 3);
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được dữ liệu quiz.');
    } finally {
      setLoading(false);
    }
  }, [id, isNew]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleGenerate = async () => {
    setSaving(true);
    setError(null);
    try {
      const generated = await AppTeacherService.generateQuizQuestions({
        operationType: genOp,
        difficulty: genDiff,
        gradeLevel,
        count: genCount,
        questionType: genType,
      });
      setQuestions((prev) => [...prev, ...generated]);
      setGenOpen(false);
      setNotice(`Đã thêm ${generated.length} câu hỏi có đáp án tính toán chính xác từ máy chủ.`);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không sinh được câu hỏi tự động.');
    } finally {
      setSaving(false);
    }
  };

  const addBlankQuestion = (type: 'NUMERIC' | 'MCQ') => {
    setQuestions((prev) => [
      ...prev,
      {
        questionType: type,
        prompt: '',
        correctAnswer: '',
        choices: type === 'MCQ' ? ['', '', '', ''] : undefined,
        points: 1,
      },
    ]);
  };

  const handleSave = async (nextStatus: 'DRAFT' | 'OPEN') => {
    if (!title.trim()) {
      setError('Vui lòng nhập tiêu đề quiz.');
      return;
    }
    if (questions.some((q) => !q.prompt.trim() || !q.correctAnswer.trim())) {
      setError('Mỗi câu hỏi cần có nội dung đề và đáp án đúng.');
      return;
    }
    if (nextStatus === 'OPEN' && (!classId || questions.length === 0)) {
      setError('Cần gắn lớp học và có ít nhất 1 câu hỏi trước khi mở quiz.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = {
        classId: classId || null,
        title: title.trim(),
        description: description.trim() || null,
        gradeLevel,
        timeLimitMinutes: timeLimitMinutes.trim() ? Number(timeLimitMinutes) : null,
        shuffleQuestions,
        hintsEnabled,
        status: nextStatus,
        questions,
      };
      if (isNew) {
        const created = await AppTeacherService.createQuiz(payload);
        navigate(`/quizzes/${encodeURIComponent(created.quiz.quizId)}`, { replace: true });
      } else if (id) {
        await AppTeacherService.updateQuiz(id, payload);
        setNotice(nextStatus === 'OPEN' ? 'Đã lưu và mở quiz cho lớp học.' : 'Đã lưu thay đổi quiz.');
        await loadData();
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa lưu được quiz.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <PageSkeleton />;
  if (error && !isNew && !title) return <ErrorState message={error} onRetry={loadData} />;

  return (
    <Box>
      <PageHeader
        title={isNew ? 'Tạo quiz mới' : title || 'Chi tiết quiz'}
        description="Soạn câu hỏi trắc nghiệm / điền số hoặc dùng bộ sinh phép toán đặt tính dọc từ máy chủ."
        actions={
          <Button component={RouterLink} to="/quizzes" variant="outlined">
            Danh sách quiz
          </Button>
        }
      />

      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      {!isNew && (
        <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab label="Biên soạn câu hỏi" value="builder" />
            <Tab label={`Phân tích kết quả (${analytics?.attemptCount ?? 0} lượt)`} value="analytics" />
          </Tabs>
        </Box>
      )}

      {tab === 'builder' && (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Card>
            <CardContent sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Cấu hình chung</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr 1fr' }, gap: 2 }}>
                <TextField label="Tiêu đề quiz" required value={title} onChange={(e) => setTitle(e.target.value)} />
                <FormControl fullWidth>
                  <InputLabel id="qb-class-label">Gắn lớp học</InputLabel>
                  <Select labelId="qb-class-label" label="Gắn lớp học" value={classId} onChange={(e) => setClassId(String(e.target.value))}>
                    <MenuItem value="">Chưa gắn lớp</MenuItem>
                    {classes.map((c) => (
                      <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControl fullWidth>
                  <InputLabel id="qb-grade-label">Khối lớp</InputLabel>
                  <Select labelId="qb-grade-label" label="Khối lớp" value={gradeLevel} onChange={(e) => setGradeLevel(Number(e.target.value))}>
                    {[1, 2, 3, 4, 5].map((g) => (
                      <MenuItem key={g} value={g}>Khối {g}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, gap: 2, alignItems: 'center' }}>
                <TextField label="Mô tả / Dặn dò" value={description} onChange={(e) => setDescription(e.target.value)} />
                <TextField
                  label="Giới hạn thời gian (phút)"
                  type="number"
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(e.target.value)}
                />
              </Box>
              <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
                <FormControlLabel
                  control={<Switch checked={shuffleQuestions} onChange={(e) => setShuffleQuestions(e.target.checked)} />}
                  label="Xáo trộn thứ tự câu hỏi"
                />
                <FormControlLabel
                  control={<Switch checked={hintsEnabled} onChange={(e) => setHintsEnabled(e.target.checked)} />}
                  label="Hiện gợi ý phương pháp cho học sinh"
                />
              </Box>
            </CardContent>
          </Card>

          <Card>
            <CardContent sx={{ display: 'grid', gap: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="h6" sx={{ fontWeight: 700 }}>
                  Ngân hàng câu hỏi ({questions.length} câu)
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button variant="contained" color="secondary" startIcon={<AutoAwesomeOutlined />} onClick={() => setGenOpen(true)}>
                    Sinh câu hỏi tự động
                  </Button>
                  <Button variant="outlined" startIcon={<Add />} onClick={() => addBlankQuestion('NUMERIC')}>
                    Thêm câu điền số
                  </Button>
                  <Button variant="outlined" startIcon={<Add />} onClick={() => addBlankQuestion('MCQ')}>
                    Thêm trắc nghiệm
                  </Button>
                </Box>
              </Box>

              <Divider />

              {questions.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                  Chưa có câu hỏi nào. Hãy nhấn "Sinh câu hỏi tự động" để máy chủ tạo phép tính cộng/trừ chính xác kèm giải thích.
                </Typography>
              ) : (
                questions.map((q, idx) => (
                  <Card key={idx} variant="outlined" sx={{ p: 2, borderRadius: '12px' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Chip label={`Câu ${idx + 1}`} size="small" color="primary" />
                        <Chip label={q.questionType === 'MCQ' ? 'Trắc nghiệm 4 lựa chọn' : 'Điền đáp án số'} size="small" variant="outlined" />
                      </Box>
                      <IconButton
                        aria-label={`Xóa câu ${idx + 1}`}
                        size="small"
                        color="error"
                        onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <DeleteOutlined fontSize="small" />
                      </IconButton>
                    </Box>

                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '3fr 1fr' }, gap: 1.5, mb: 1.5 }}>
                      <TextField
                        size="small"
                        label="Nội dung câu hỏi"
                        required
                        value={q.prompt}
                        onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, prompt: e.target.value } : it)))}
                      />
                      <TextField
                        size="small"
                        label="Đáp án đúng"
                        required
                        value={q.correctAnswer}
                        onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, correctAnswer: e.target.value } : it)))}
                      />
                    </Box>

                    {q.questionType === 'MCQ' && (
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1, mb: 1.5 }}>
                        {[0, 1, 2, 3].map((optIdx) => (
                          <TextField
                            key={optIdx}
                            size="small"
                            label={`Lựa chọn ${String.fromCharCode(65 + optIdx)}`}
                            value={q.choices?.[optIdx] ?? ''}
                            onChange={(e) =>
                              setQuestions((prev) =>
                                prev.map((it, i) => {
                                  if (i !== idx) return it;
                                  const next = [...(it.choices || ['', '', '', ''])];
                                  next[optIdx] = e.target.value;
                                  return { ...it, choices: next };
                                }),
                              )
                            }
                          />
                        ))}
                      </Box>
                    )}

                    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1.5 }}>
                      <TextField
                        size="small"
                        label="Gợi ý (tùy chọn)"
                        value={q.hint || ''}
                        onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, hint: e.target.value } : it)))}
                      />
                      <TextField
                        size="small"
                        label="Giải thích đáp án (tùy chọn)"
                        value={q.explanation || ''}
                        onChange={(e) => setQuestions((prev) => prev.map((it, i) => (i === idx ? { ...it, explanation: e.target.value } : it)))}
                      />
                    </Box>
                  </Card>
                ))
              )}

              <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5, pt: 1 }}>
                <Button variant="outlined" disabled={saving} onClick={() => handleSave('DRAFT')}>
                  Lưu bản nháp
                </Button>
                <Button variant="contained" disabled={saving} onClick={() => handleSave('OPEN')}>
                  {saving ? 'Đang lưu…' : 'Lưu & Mở quiz cho lớp'}
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Box>
      )}

      {tab === 'analytics' && analytics && (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1 }}>
                Thống kê tổng quan ({analytics.attemptCount} lượt nộp · Điểm trung bình {analytics.averageScore} / {analytics.maxScore})
              </Typography>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Câu hỏi</TableCell>
                      <TableCell>Đáp án đúng</TableCell>
                      <TableCell>Tỷ lệ đúng</TableCell>
                      <TableCell>Đáp án sai phổ biến</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {analytics.questions.map((q) => (
                      <TableRow key={q.questionId}>
                        <TableCell sx={{ fontWeight: 600 }}>{q.prompt}</TableCell>
                        <TableCell>{q.correctAnswer}</TableCell>
                        <TableCell>{q.correctRatePercent}% ({q.correctCount}/{q.answeredCount})</TableCell>
                        <TableCell>
                          {q.commonWrongAnswers.length > 0
                            ? q.commonWrongAnswers.map((w) => `${w.answer} (${w.count})`).join(', ')
                            : '–'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Box>
      )}

      <Dialog open={genOpen} onClose={() => !saving && setGenOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Sinh câu hỏi toán tự động</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
          <FormControl fullWidth size="small">
            <InputLabel id="gen-op-label">Phép toán</InputLabel>
            <Select labelId="gen-op-label" label="Phép toán" value={genOp} onChange={(e) => setGenOp(String(e.target.value))}>
              <MenuItem value="ADDITION">Cộng đặt tính dọc</MenuItem>
              <MenuItem value="SUBTRACTION">Trừ đặt tính dọc</MenuItem>
              <MenuItem value="MIXED">Trộn cộng và trừ</MenuItem>
            </Select>
          </FormControl>
          <FormControl fullWidth size="small">
            <InputLabel id="gen-diff-label">Độ khó</InputLabel>
            <Select labelId="gen-diff-label" label="Độ khó" value={genDiff} onChange={(e) => setGenDiff(String(e.target.value))}>
              <MenuItem value="EASY">Cơ bản</MenuItem>
              <MenuItem value="MEDIUM">Có nhớ / có mượn</MenuItem>
              <MenuItem value="HARD">Nhiều chữ số nâng cao</MenuItem>
            </Select>
          </FormControl>
          <FormControl fullWidth size="small">
            <InputLabel id="gen-type-label">Hình thức câu hỏi</InputLabel>
            <Select labelId="gen-type-label" label="Hình thức câu hỏi" value={genType} onChange={(e) => setGenType(e.target.value as 'NUMERIC' | 'MCQ')}>
              <MenuItem value="NUMERIC">Điền kết quả số</MenuItem>
              <MenuItem value="MCQ">Trắc nghiệm 4 lựa chọn</MenuItem>
            </Select>
          </FormControl>
          <TextField
            size="small"
            label="Số lượng câu (1–20)"
            type="number"
            value={genCount}
            onChange={(e) => setGenCount(Math.max(1, Math.min(20, Number(e.target.value) || 5)))}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setGenOpen(false)} disabled={saving}>Hủy</Button>
          <Button variant="contained" disabled={saving} onClick={handleGenerate}>
            {saving ? 'Đang sinh…' : 'Sinh câu hỏi'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
