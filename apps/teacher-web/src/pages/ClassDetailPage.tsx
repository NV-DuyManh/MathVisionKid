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
  FormControl,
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
import CheckOutlined from '@mui/icons-material/CheckOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import ContentCopyOutlined from '@mui/icons-material/ContentCopyOutlined';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import PersonAddOutlined from '@mui/icons-material/PersonAddOutlined';
import RefreshOutlined from '@mui/icons-material/RefreshOutlined';
import SwapHorizOutlined from '@mui/icons-material/SwapHorizOutlined';
import UploadFileOutlined from '@mui/icons-material/UploadFileOutlined';
import { appConfig } from '../config/runtime';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type {
  Assignment,
  Class,
  ClassDetail,
  ImportStudentsResult,
  JoinRequestItem,
  TeacherQuizSummary,
  TeacherReportsResponse,
} from '../types';
import ConfirmDialog from '../components/common/ConfirmDialog';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';
import StatusChip from '../components/common/StatusChip';

export default function ClassDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<'students' | 'assignments' | 'quizzes' | 'results' | 'settings'>('students');
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [allClasses, setAllClasses] = useState<Class[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequestItem[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [quizzes, setQuizzes] = useState<TeacherQuizSummary[]>([]);
  const [reports, setReports] = useState<TeacherReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Add student dialog
  const [addOpen, setAddOpen] = useState(false);
  const [studentEmail, setStudentEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  // CSV Import dialog
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [importPreview, setImportPreview] = useState<ImportStudentsResult | null>(null);

  // Remove / Transfer student
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);
  const [transferTarget, setTransferTarget] = useState<{ id: string; name: string } | null>(null);
  const [targetClassId, setTargetClassId] = useState('');

  // Settings tab state
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState<number>(3);
  const [editYear, setEditYear] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [studentQuery, setStudentQuery] = useState('');

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const cls = await AppTeacherService.getClassDetail(id);
      setDetail(cls);
      setEditName(cls.name);
      setEditGrade(cls.gradeLevel ?? 3);
      setEditYear(cls.academicYear || '');
      setEditDesc(cls.description || '');
      const [clsList, reqs] = await Promise.all([
        AppTeacherService.getClasses({ archived: 'active' }).catch(() => []),
        typeof AppTeacherService.getJoinRequests === 'function' && (cls.pendingJoinRequestsCount ?? 0) > 0
          ? AppTeacherService.getJoinRequests(id).catch(() => [])
          : Promise.resolve([]),
      ]);
      setAllClasses(clsList.filter((c) => c.id !== id));
      setJoinRequests(reqs);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không tải được thông tin chi tiết lớp học.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!id) return;
    if (tab === 'assignments' && typeof AppTeacherService.getAssignments === 'function') {
      AppTeacherService.getAssignments({ classId: id }).then(setAssignments).catch(() => setAssignments([]));
    } else if (tab === 'quizzes' && typeof AppTeacherService.getQuizzes === 'function') {
      AppTeacherService.getQuizzes({ classId: id }).then(setQuizzes).catch(() => setQuizzes([]));
    } else if (tab === 'results' && typeof AppTeacherService.getReports === 'function') {
      AppTeacherService.getReports({ classId: id, range: '30d' }).then(setReports).catch(() => setReports(null));
    }
  }, [id, tab]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !studentEmail.trim()) return;
    setBusy(true);
    setDialogError(null);
    try {
      await AppTeacherService.addStudentToClass(id, { email: studentEmail.trim() });
      setAddOpen(false);
      setStudentEmail('');
      setActionNotice('Đã thêm học sinh vào lớp.');
      await loadData();
    } catch (err: any) {
      setDialogError(err?.response?.data?.error?.message || 'Không thêm được học sinh.');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setImportPreview(null);
  };

  const handlePreviewImport = async () => {
    if (!id || !csvText.trim()) return;
    setBusy(true);
    setDialogError(null);
    try {
      const res = await AppTeacherService.importStudents(id, csvText, true);
      setImportPreview(res);
    } catch (err: any) {
      setDialogError(err?.response?.data?.error?.message || 'Chưa kiểm tra được tệp danh sách.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    if (!id || !csvText.trim()) return;
    setBusy(true);
    setDialogError(null);
    try {
      const res = await AppTeacherService.importStudents(id, csvText, false);
      setImportPreview(res);
      setActionNotice(`Đã thêm ${res.committedCount} học sinh vào lớp.`);
      await loadData();
    } catch (err: any) {
      setDialogError(err?.response?.data?.error?.message || 'Chưa nhập được danh sách học sinh.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRequestDecision = async (requestId: string, approve: boolean) => {
    if (!id) return;
    setBusy(true);
    try {
      if (approve) {
        await AppTeacherService.approveJoinRequest(id, requestId);
        setActionNotice('Đã duyệt yêu cầu tham gia lớp.');
      } else {
        await AppTeacherService.rejectJoinRequest(id, requestId);
        setActionNotice('Đã từ chối yêu cầu tham gia lớp.');
      }
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể xử lý yêu cầu.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!id || !removeTarget) return;
    setBusy(true);
    try {
      await AppTeacherService.removeStudentFromClass(id, removeTarget.id);
      setRemoveTarget(null);
      setActionNotice(`Đã gỡ học sinh "${removeTarget.name}" khỏi lớp.`);
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể gỡ học sinh.');
      setRemoveTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const handleTransferStudent = async () => {
    if (!id || !transferTarget || !targetClassId) return;
    setBusy(true);
    setDialogError(null);
    try {
      await AppTeacherService.transferStudent(id, transferTarget.id, targetClassId);
      setTransferTarget(null);
      setTargetClassId('');
      setActionNotice(`Đã chuyển lớp cho học sinh "${transferTarget.name}".`);
      await loadData();
    } catch (err: any) {
      setDialogError(err?.response?.data?.error?.message || 'Chưa thể chuyển lớp cho học sinh.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !editName.trim()) return;
    setBusy(true);
    try {
      await AppTeacherService.updateClass(id, {
        name: editName.trim(),
        gradeLevel: editGrade,
        academicYear: editYear.trim(),
        description: editDesc.trim(),
      });
      setActionNotice('Đã lưu thông tin lớp học.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa lưu được cài đặt lớp.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInviteLink = () => {
    if (!detail?.joinCode) return;
    const url = `${appConfig.portalOrigin}/classes/join?code=${encodeURIComponent(detail.joinCode)}`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setActionNotice('Đã sao chép đường dẫn mời vào lớp.');
  };

  if (loading) return <PageSkeleton />;
  if (error && !detail) return <ErrorState message={error} onRetry={loadData} />;
  if (!detail) return <EmptyState title="Không tìm thấy lớp học" description="Kiểm tra lại đường dẫn hoặc quay về danh sách lớp." />;

  const pendingRequests = joinRequests.filter((r) => r.status === 'PENDING');

  return (
    <Box>
      <PageHeader
        title={detail.name}
        description={`Khối ${detail.gradeLevel ?? '–'} · ${detail.studentCount} học sinh${detail.academicYear ? ` · ${detail.academicYear}` : ''}`}
        actions={
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button component={RouterLink} to={`/assignments?classId=${encodeURIComponent(detail.id)}`} variant="outlined">
              Bài tập của lớp
            </Button>
            <Button component={RouterLink} to={`/assignments/create?classId=${encodeURIComponent(detail.id)}`} variant="contained">
              Giao bài cho lớp
            </Button>
            <Button component={RouterLink} to="/classes" variant="outlined">
              Danh sách lớp
            </Button>
          </Box>
        }
      />

      {actionNotice && (
        <Alert severity="success" onClose={() => setActionNotice(null)} sx={{ mb: 2 }}>
          {actionNotice}
        </Alert>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {/* Join code banner */}
      <Card sx={{ mb: 2.5 }}>
        <CardContent sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
          <Box>
            <Typography variant="caption" sx={{ color: '#5B6078', fontWeight: 700, textTransform: 'uppercase' }}>
              Mã tham gia lớp học
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 0.5 }}>
              <Typography variant="h4" sx={{ fontWeight: 800, color: '#3B24B8', letterSpacing: '0.1em' }}>
                {detail.joinCode || 'CHƯA CÓ'}
              </Typography>
              <Chip
                size="small"
                label={detail.joinCodeEnabled ? 'Đang mở nhận' : 'Đã tạm khóa'}
                color={detail.joinCodeEnabled ? 'success' : 'default'}
              />
            </Box>
          </Box>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button size="small" variant="outlined" startIcon={<ContentCopyOutlined />} onClick={handleCopyInviteLink} disabled={!detail.joinCode}>
              Chép link mời
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<RefreshOutlined />}
              disabled={busy}
              onClick={async () => {
                await AppTeacherService.regenerateJoinCode(detail.id);
                setActionNotice('Đã tạo lại mã lớp mới.');
                await loadData();
              }}
            >
              Đổi mã mới
            </Button>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
              <Switch
                checked={Boolean(detail.joinCodeEnabled)}
                disabled={busy}
                slotProps={{ input: { 'aria-label': 'Bật tắt mã tham gia lớp' } }}
                onChange={async (e) => {
                  await AppTeacherService.toggleJoinCode(detail.id, e.target.checked);
                  await loadData();
                }}
              />
              <Typography variant="body2">Cho phép xin vào lớp</Typography>
            </Box>
          </Box>
        </CardContent>
      </Card>

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto">
          <Tab label={`Học sinh (${detail.students.length})`} value="students" />
          <Tab label="Bài đã giao" value="assignments" />
          <Tab label="Quiz" value="quizzes" />
          <Tab label="Kết quả lớp" value="results" />
          <Tab label="Cài đặt lớp" value="settings" />
        </Tabs>
      </Box>

      {tab === 'students' && (
        <Box sx={{ display: 'grid', gap: 2.5 }}>
          {pendingRequests.length > 0 && (
            <Card sx={{ borderColor: '#F3D88B', bgcolor: '#FFFDF5' }}>
              <CardContent>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
                  Yêu cầu tham gia lớp chờ duyệt ({pendingRequests.length})
                </Typography>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Học sinh</TableCell>
                        <TableCell>Email</TableCell>
                        <TableCell>Ghi chú</TableCell>
                        <TableCell align="right">Xử lý</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {pendingRequests.map((req) => (
                        <TableRow key={req.requestId}>
                          <TableCell sx={{ fontWeight: 600 }}>{req.studentName || 'Học sinh'}</TableCell>
                          <TableCell>{req.studentEmail}</TableCell>
                          <TableCell>{req.note || '–'}</TableCell>
                          <TableCell align="right">
                            <Box sx={{ display: 'inline-flex', gap: 1 }}>
                              <Button
                                size="small"
                                variant="contained"
                                startIcon={<CheckOutlined />}
                                disabled={busy}
                                onClick={() => handleJoinRequestDecision(req.requestId, true)}
                              >
                                Duyệt
                              </Button>
                              <Button
                                size="small"
                                color="error"
                                variant="outlined"
                                startIcon={<CloseOutlined />}
                                disabled={busy}
                                onClick={() => handleJoinRequestDecision(req.requestId, false)}
                              >
                                Từ chối
                              </Button>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5, mb: 2 }}>
                <Typography variant="h6" component="h2" sx={{ fontWeight: 700 }}>
                  Danh sách học sinh
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Button size="small" variant="outlined" startIcon={<UploadFileOutlined />} onClick={() => { setImportPreview(null); setDialogError(null); setImportOpen(true); }}>
                    Nhập CSV / Danh sách
                  </Button>
                  <Button size="small" variant="contained" startIcon={<PersonAddOutlined />} onClick={() => { setDialogError(null); setAddOpen(true); }}>
                    Thêm học sinh
                  </Button>
                </Box>
              </Box>

              {(() => {
                const q = studentQuery.trim().toLowerCase();
                const filteredStudents = detail.students.filter(
                  (st) => !q || (st.name || '').toLowerCase().includes(q) || (st.email || '').toLowerCase().includes(q),
                );
                return (
                  <Box sx={{ display: 'grid', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
                      <TextField
                        size="small"
                        label="Tìm theo tên học sinh"
                        value={studentQuery}
                        onChange={(e) => setStudentQuery(e.target.value)}
                        sx={{ minWidth: 220 }}
                      />
                      <Typography role="status" variant="body2" color="text.secondary">
                        {filteredStudents.length} / {detail.students.length} học sinh
                      </Typography>
                    </Box>

                    {filteredStudents.length === 0 ? (
                      <EmptyState
                        title={detail.students.length === 0 ? 'Lớp học chưa có học sinh nào' : 'Không tìm thấy học sinh phù hợp'}
                        description="Chia sẻ mã lớp cho học sinh hoặc nhập danh sách tài khoản học sinh qua email/CSV."
                      />
                    ) : (
                      <Box component="ul" aria-label="Học sinh trong lớp" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1 }}>
                        {filteredStudents.map((st) => (
                          <Box
                            component="li"
                            key={st.id}
                            sx={{
                              p: 1.5,
                              borderRadius: '10px',
                              border: '1px solid #E6E8F0',
                              display: 'flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 1.5,
                            }}
                          >
                            <Box>
                              <Typography
                                component={RouterLink}
                                to={`/students/${encodeURIComponent(st.id)}`}
                                sx={{ fontWeight: 700, color: '#3B24B8', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                              >
                                {st.name || st.email}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                {st.email || '–'}{st.gradeLevel ? ` · Lớp ${st.gradeLevel}` : ''}
                              </Typography>
                            </Box>
                            <Box sx={{ display: 'inline-flex', gap: 0.75, flexWrap: 'wrap' }}>
                              <Button component={RouterLink} to={`/students/${encodeURIComponent(st.id)}`} size="small">
                                Hồ sơ
                              </Button>
                              {allClasses.length > 0 && (
                                <Button
                                  size="small"
                                  startIcon={<SwapHorizOutlined fontSize="small" />}
                                  onClick={() => {
                                    setDialogError(null);
                                    setTargetClassId(allClasses[0]?.id || '');
                                    setTransferTarget({ id: st.id, name: st.name || st.email || 'Học sinh' });
                                  }}
                                >
                                  Chuyển lớp
                                </Button>
                              )}
                              <Button
                                size="small"
                                color="error"
                                startIcon={<DeleteOutlined fontSize="small" />}
                                onClick={() => setRemoveTarget({ id: st.id, name: st.name || st.email || 'Học sinh' })}
                              >
                                Gỡ
                              </Button>
                            </Box>
                          </Box>
                        ))}
                      </Box>
                    )}
                  </Box>
                );
              })()}
            </CardContent>
          </Card>
        </Box>
      )}

      {tab === 'assignments' && (
        <Card>
          <CardContent>
            {assignments.length === 0 ? (
              <EmptyState
                title="Chưa có bài giao nào trong lớp này"
                description="Tạo bài tập mới để giao cho toàn lớp hoặc nhóm học sinh."
                actionText="Tạo bài giao"
                onAction={() => { window.location.assign(`/assignments/create?classId=${encodeURIComponent(detail.id)}`); }}
              />
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Tên bài</TableCell>
                      <TableCell>Trạng thái</TableCell>
                      <TableCell>Tiến độ nộp</TableCell>
                      <TableCell align="right">Chi tiết</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {assignments.map((a) => {
                      const aid = a.assignmentId || a.id || '';
                      return (
                        <TableRow key={aid}>
                          <TableCell sx={{ fontWeight: 600 }}>{a.title}</TableCell>
                          <TableCell>
                            <StatusChip status={a.effectiveStatus || a.status || 'ACTIVE'} />
                          </TableCell>
                          <TableCell>
                            {a.submittedCount ?? 0} / {a.totalTargetCount ?? detail.studentCount} học sinh
                          </TableCell>
                          <TableCell align="right">
                            <Button component={RouterLink} to={`/assignments/${encodeURIComponent(aid)}`} size="small">
                              Theo dõi
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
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
            {quizzes.length === 0 ? (
              <EmptyState title="Lớp chưa có quiz nào" description="Tạo quiz trong mục Quiz để học sinh luyện tập trực tuyến." />
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Tiêu đề</TableCell>
                      <TableCell>Trạng thái</TableCell>
                      <TableCell>Số câu</TableCell>
                      <TableCell>Lượt làm</TableCell>
                      <TableCell align="right">Phân tích</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {quizzes.map((q) => (
                      <TableRow key={q.quizId}>
                        <TableCell sx={{ fontWeight: 600 }}>{q.title}</TableCell>
                        <TableCell>
                          <StatusChip status={q.status} />
                        </TableCell>
                        <TableCell>{q.questionCount} câu</TableCell>
                        <TableCell>{q.attemptCount}</TableCell>
                        <TableCell align="right">
                          <Button component={RouterLink} to={`/quizzes/${encodeURIComponent(q.quizId)}`} size="small">
                            Xem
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

      {tab === 'results' && (
        <Card>
          <CardContent>
            {!reports || reports.totalSubmissions === 0 ? (
              <EmptyState title="Chưa có dữ liệu kết quả của lớp" description="Kết quả thống kê sẽ xuất hiện sau khi học sinh nộp bài hoặc đợt chấm được duyệt." />
            ) : (
              <Box sx={{ display: 'grid', gap: 2 }}>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
                  <Box sx={{ p: 2, borderRadius: '12px', border: '1px solid #E6E8F0' }}>
                    <Typography variant="caption" color="text.secondary">Tổng bài nộp (30 ngày)</Typography>
                    <Typography variant="h4" sx={{ fontWeight: 700 }}>{reports.totalSubmissions}</Typography>
                  </Box>
                  <Box sx={{ p: 2, borderRadius: '12px', border: '1px solid #E6E8F0' }}>
                    <Typography variant="caption" color="text.secondary">Đã chốt điểm</Typography>
                    <Typography variant="h4" sx={{ fontWeight: 700 }}>{reports.reviewedCount}</Typography>
                  </Box>
                  <Box sx={{ p: 2, borderRadius: '12px', border: '1px solid #E6E8F0' }}>
                    <Typography variant="caption" color="text.secondary">Điểm trung bình</Typography>
                    <Typography variant="h4" sx={{ fontWeight: 700 }}>
                      {reports.averageScorePercent != null ? `${reports.averageScorePercent}%` : '–'}
                    </Typography>
                  </Box>
                </Box>
                <Button component={RouterLink} to="/reports" variant="outlined" sx={{ justifySelf: 'start' }}>
                  Xem báo cáo đầy đủ & cảnh báo sớm
                </Button>
              </Box>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'settings' && (
        <Card>
          <CardContent component="form" onSubmit={handleSaveSettings} sx={{ display: 'grid', gap: 2, maxWidth: 520 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>Thông tin lớp học</Typography>
            <TextField label="Tên lớp học" required value={editName} onChange={(e) => setEditName(e.target.value)} />
            <FormControl fullWidth>
              <InputLabel id="edit-class-grade">Khối lớp</InputLabel>
              <Select labelId="edit-class-grade" label="Khối lớp" value={editGrade} onChange={(e) => setEditGrade(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((g) => (
                  <MenuItem key={g} value={g}>Khối {g}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField label="Năm học" value={editYear} onChange={(e) => setEditYear(e.target.value)} />
            <TextField label="Mô tả lớp học" multiline minRows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
            <Divider />
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button type="submit" variant="contained" disabled={busy}>
                {busy ? 'Đang lưu…' : 'Lưu cài đặt'}
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Add Student Dialog */}
      <Dialog open={addOpen} onClose={() => !busy && setAddOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleAddStudent}>
          <DialogTitle>Thêm học sinh vào lớp</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
            {dialogError && <Alert severity="error">{dialogError}</Alert>}
            <TextField
              label="Email tài khoản học sinh"
              type="email"
              required
              fullWidth
              value={studentEmail}
              onChange={(e) => setStudentEmail(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setAddOpen(false)} disabled={busy}>Hủy</Button>
            <Button type="submit" variant="contained" disabled={busy}>{busy ? 'Đang thêm…' : 'Thêm vào lớp'}</Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* CSV Import Dialog */}
      <Dialog open={importOpen} onClose={() => !busy && setImportOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Nhập danh sách học sinh từ CSV</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
          {dialogError && <Alert severity="error">{dialogError}</Alert>}
          <Typography variant="body2" color="text.secondary">
            Tải tệp `.csv` hoặc dán mỗi dòng 1 email học sinh (hỗ trợ cột `email` hoặc `họ tên, email`). Hệ thống kiểm tra từng dòng trước khi thêm vào lớp.
          </Typography>
          <Box>
            <Button component="label" variant="outlined" size="small" startIcon={<UploadFileOutlined />}>
              Chọn tệp CSV
              <input type="file" hidden accept=".csv,text/csv,text/plain" onChange={handleCsvFileChange} />
            </Button>
          </Box>
          <TextField
            label="Nội dung CSV"
            multiline
            minRows={4}
            fullWidth
            value={csvText}
            placeholder={'email\nhocsinh1@truonghoc.vn\nhocsinh2@truonghoc.vn'}
            onChange={(e) => {
              setCsvText(e.target.value);
              setImportPreview(null);
            }}
          />

          {importPreview && (
            <Box sx={{ display: 'grid', gap: 1 }}>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Chip label={`Hợp lệ: ${importPreview.readyCount}`} color="success" size="small" />
                <Chip label={`Bỏ qua: ${importPreview.skippedCount}`} size="small" />
                <Chip label={`Lỗi: ${importPreview.errorCount}`} color={importPreview.errorCount > 0 ? 'error' : 'default'} size="small" />
              </Box>
              <TableContainer sx={{ maxHeight: 220, border: '1px solid #E6E8F0', borderRadius: '10px' }}>
                <Table size="small" stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell>Dòng</TableCell>
                      <TableCell>Email</TableCell>
                      <TableCell>Học sinh</TableCell>
                      <TableCell>Kết quả</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {importPreview.rows.map((r) => (
                      <TableRow key={`${r.rowNumber}-${r.email}`}>
                        <TableCell>{r.rowNumber}</TableCell>
                        <TableCell>{r.email}</TableCell>
                        <TableCell>{r.displayName || '–'}</TableCell>
                        <TableCell>
                          <Typography variant="caption" color={r.status === 'ERROR' ? 'error' : r.status === 'READY' ? 'success.main' : 'text.secondary'}>
                            {r.message}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setImportOpen(false)} disabled={busy}>Đóng</Button>
          <Button variant="outlined" disabled={busy || !csvText.trim()} onClick={handlePreviewImport}>
            Xem trước & Kiểm tra
          </Button>
          <Button
            variant="contained"
            disabled={busy || !importPreview || importPreview.readyCount === 0}
            onClick={handleCommitImport}
          >
            Xác nhận thêm ({importPreview?.readyCount ?? 0})
          </Button>
        </DialogActions>
      </Dialog>

      {/* Transfer Student Dialog */}
      <Dialog open={Boolean(transferTarget)} onClose={() => !busy && setTransferTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Chuyển lớp cho {transferTarget?.name}</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
          {dialogError && <Alert severity="error">{dialogError}</Alert>}
          <FormControl fullWidth>
            <InputLabel id="transfer-target-class">Lớp đích</InputLabel>
            <Select
              labelId="transfer-target-class"
              label="Lớp đích"
              value={targetClassId}
              onChange={(e) => setTargetClassId(String(e.target.value))}
            >
              {allClasses.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.name} {c.gradeLevel ? `(Khối ${c.gradeLevel})` : ''}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setTransferTarget(null)} disabled={busy}>Hủy</Button>
          <Button variant="contained" disabled={busy || !targetClassId} onClick={handleTransferStudent}>
            Chuyển lớp
          </Button>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Gỡ học sinh khỏi lớp?"
        description={`Học sinh "${removeTarget?.name}" sẽ không còn trong lớp ${detail.name}, nhưng lịch sử bài nộp cũ vẫn được giữ nguyên.`}
        confirmLabel="Gỡ khỏi lớp"
        destructive
        busy={busy}
        onConfirm={handleConfirmRemove}
        onClose={() => setRemoveTarget(null)}
      />
    </Box>
  );
}
