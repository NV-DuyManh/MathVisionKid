import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActions,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Skeleton,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  Add,
  ArchiveOutlined,
  ContentCopyOutlined,
  EditOutlined,
  People,
  UnarchiveOutlined,
} from '@mui/icons-material';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Class } from '../types';
import { EmptyState } from '../components/common/EmptyState';
import { PageHeader } from '../components/common/PageHeader';

export default function ClassesPage() {
  const navigate = useNavigate();
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [archivedTab, setArchivedTab] = useState<'active' | 'archived' | 'all'>('active');
  const [gradeFilter, setGradeFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  // Create/Edit Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Class | null>(null);
  const [name, setName] = useState('');
  const [gradeLevel, setGradeLevel] = useState<number>(3);
  const [academicYear, setAcademicYear] = useState('2025-2026');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Archive confirm
  const [archiveTarget, setArchiveTarget] = useState<Class | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await AppTeacherService.getClasses(
        archivedTab === 'active' ? undefined : { archived: archivedTab },
      );
      setClasses(Array.isArray(data) ? data : []);
    } catch (err: any) {
      const serverMsg = err?.response?.data?.error?.message;
      setError(serverMsg ? `Chưa tải được danh sách lớp học. ${serverMsg}` : 'Chưa tải được danh sách lớp học.');
    } finally {
      setLoading(false);
    }
  }, [archivedTab]);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((cls) => {
      if (gradeFilter && String(cls.gradeLevel ?? '') !== gradeFilter) return false;
      if (q && !cls.name.toLowerCase().includes(q) && !(cls.joinCode || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [classes, gradeFilter, search]);

  const openCreateModal = () => {
    setEditing(null);
    setName('');
    setGradeLevel(3);
    setAcademicYear('2025-2026');
    setDescription('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (cls: Class) => {
    setEditing(cls);
    setName(cls.name);
    setGradeLevel(cls.gradeLevel ?? 3);
    setAcademicYear(cls.academicYear || '2025-2026');
    setDescription(cls.description || '');
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Vui lòng nhập tên lớp học.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await AppTeacherService.updateClass(editing.id, {
          name: name.trim(),
          gradeLevel,
          academicYear: academicYear.trim() || undefined,
          description: description.trim(),
        });
      } else {
        await AppTeacherService.createClass({
          name: name.trim(),
          gradeLevel,
          academicYear: academicYear.trim() || undefined,
          description: description.trim() || undefined,
        });
      }
      setFormOpen(false);
      await loadClasses();
    } catch (err: any) {
      setFormError(err?.response?.data?.error?.message || 'Chưa lưu được thông tin lớp học.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!archiveTarget) return;
    setSaving(true);
    try {
      if (archiveTarget.archived) {
        await AppTeacherService.unarchiveClass(archiveTarget.id);
      } else {
        await AppTeacherService.archiveClass(archiveTarget.id);
      }
      setArchiveTarget(null);
      await loadClasses();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể cập nhật trạng thái lớp học.');
      setArchiveTarget(null);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCode = (cls: Class) => {
    if (!cls.joinCode) return;
    navigator.clipboard?.writeText(cls.joinCode).catch(() => undefined);
    setCopiedId(cls.id);
    setTimeout(() => setCopiedId((prev) => (prev === cls.id ? null : prev)), 2000);
  };

  return (
    <Box>
      <PageHeader
        title="Danh sách Lớp học"
        description="Quản lý danh sách lớp, mã tham gia, yêu cầu vào lớp và sĩ số học sinh."
        actions={
          <Button variant="contained" startIcon={<Add />} onClick={openCreateModal}>
            Tạo lớp học
          </Button>
        }
      />

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs value={archivedTab} onChange={(_, val) => setArchivedTab(val)} aria-label="Lọc trạng thái lớp học">
          <Tab label="Đang dạy" value="active" />
          <Tab label="Đã lưu trữ" value="archived" />
          <Tab label="Tất cả" value="all" />
        </Tabs>
      </Box>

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
        <TextField
          size="small"
          label="Tìm lớp hoặc mã lớp"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 220, flex: { xs: '1 1 100%', sm: '0 1 260px' } }}
        />
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <InputLabel id="class-grade-filter-label">Khối lớp</InputLabel>
          <Select
            labelId="class-grade-filter-label"
            label="Khối lớp"
            value={gradeFilter}
            onChange={(e) => setGradeFilter(String(e.target.value))}
          >
            <MenuItem value="">Tất cả khối</MenuItem>
            {[1, 2, 3, 4, 5].map((g) => (
              <MenuItem key={g} value={String(g)}>
                Khối {g}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      {loading && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }, gap: 2 }}>
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} variant="rounded" height={180} sx={{ borderRadius: '14px' }} />
          ))}
        </Box>
      )}

      {!loading && error && (
        <Alert
          severity="error"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={() => void loadClasses()}>
              Thử lại
            </Button>
          }
        >
          {error}
        </Alert>
      )}

      {!loading && !error && filtered.length === 0 && (
        <EmptyState
          title="Chưa có lớp học nào được phân công"
          description={
            classes.length > 0
              ? 'Không có lớp nào khớp với bộ lọc hiện tại.'
              : 'Nhấn "Tạo lớp học" để khởi tạo lớp mới hoặc liên hệ quản trị viên.'
          }
          actionText={classes.length === 0 ? 'Tạo lớp học' : undefined}
          onAction={classes.length === 0 ? openCreateModal : undefined}
        />
      )}

      {!loading && !error && filtered.length > 0 && (
        <Box
          component="ul"
          aria-label="Lớp được phân công"
          sx={{
            listStyle: 'none',
            m: 0,
            p: 0,
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {filtered.map((cls) => {
            const displayClassTitle = cls.name.startsWith('Lớp ') ? cls.name : `Lớp ${cls.name}`;
            return (
            <Card component="li" key={cls.id} sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
              <CardContent sx={{ flex: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1 }}>
                  <Typography variant="h6" component="h2" sx={{ fontWeight: 700, color: '#171A2E' }}>
                    {displayClassTitle}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                    {typeof cls.gradeLevel === 'number' && (
                      <Chip label={`Khối ${cls.gradeLevel}`} size="small" color="primary" variant="outlined" />
                    )}
                    {cls.archived && <Chip label="Đã lưu trữ" size="small" />}
                  </Box>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: '#5B6078', mb: 1 }}>
                  <People fontSize="small" />
                  <Typography variant="body2">
                    {cls.studentCount} học sinh {cls.academicYear ? `· ${cls.academicYear}` : ''}
                  </Typography>
                </Box>

                {cls.joinCode && (
                  <Box
                    sx={{
                      mt: 1,
                      px: 1.25,
                      py: 0.75,
                      borderRadius: '10px',
                      bgcolor: '#F6F7FB',
                      border: '1px solid #E6E8F0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                    }}
                  >
                    <Typography variant="caption" sx={{ color: '#5B6078' }}>
                      Mã lớp:{' '}
                      <Box component="strong" sx={{ color: '#3B24B8', letterSpacing: '0.06em', fontSize: '0.8rem' }}>
                        {cls.joinCode}
                      </Box>
                    </Typography>
                    <Button
                      size="small"
                      startIcon={<ContentCopyOutlined fontSize="small" />}
                      onClick={() => handleCopyCode(cls)}
                      sx={{ minHeight: 28, fontSize: '0.75rem' }}
                    >
                      {copiedId === cls.id ? 'Đã chép' : 'Sao chép'}
                    </Button>
                  </Box>
                )}

                {typeof cls.pendingJoinRequestsCount === 'number' && cls.pendingJoinRequestsCount > 0 && (
                  <Alert severity="info" sx={{ mt: 1.25, py: 0.25, fontSize: '0.8rem' }}>
                    Có {cls.pendingJoinRequestsCount} yêu cầu xin vào lớp chờ duyệt
                  </Alert>
                )}
              </CardContent>
              <CardActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                  <Button component={RouterLink} to={`/classes/${encodeURIComponent(cls.id)}`} variant="contained" size="small">
                    Xem học sinh
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => navigate(`/assignments/create?classId=${encodeURIComponent(cls.id)}`)}
                  >
                    Tạo bài tập cho lớp
                  </Button>
                  <Button
                    component={RouterLink}
                    to={`/assignments/create?classId=${encodeURIComponent(cls.id)}`}
                    size="small"
                  >
                    Giao bài tập
                  </Button>
                </Box>
                <Box sx={{ display: 'flex', gap: 0.5 }}>
                  <Button size="small" startIcon={<EditOutlined fontSize="small" />} onClick={() => openEditModal(cls)}>
                    Sửa
                  </Button>
                  <Button
                    size="small"
                    color={cls.archived ? 'primary' : 'inherit'}
                    startIcon={cls.archived ? <UnarchiveOutlined fontSize="small" /> : <ArchiveOutlined fontSize="small" />}
                    onClick={() => setArchiveTarget(cls)}
                  >
                    {cls.archived ? 'Khôi phục' : 'Lưu trữ'}
                  </Button>
                </Box>
              </CardActions>
            </Card>
            );
          })}
        </Box>
      )}

      <Dialog open={formOpen} onClose={() => !saving && setFormOpen(false)} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={handleSaveClass}>
          <DialogTitle>{editing ? `Chỉnh sửa ${editing.name}` : 'Tạo lớp học mới'}</DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
            {formError && <Alert severity="error">{formError}</Alert>}
            <TextField
              label="Tên lớp học"
              required
              fullWidth
              value={name}
              placeholder="Ví dụ: Lớp 3A"
              onChange={(e) => setName(e.target.value)}
            />
            <FormControl fullWidth>
              <InputLabel id="create-class-grade-label">Khối lớp</InputLabel>
              <Select
                labelId="create-class-grade-label"
                label="Khối lớp"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(Number(e.target.value))}
              >
                {[1, 2, 3, 4, 5].map((g) => (
                  <MenuItem key={g} value={g}>
                    Khối {g}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              label="Năm học"
              fullWidth
              value={academicYear}
              placeholder="2025-2026"
              onChange={(e) => setAcademicYear(e.target.value)}
            />
            <TextField
              label="Ghi chú / Mô tả lớp"
              fullWidth
              multiline
              minRows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setFormOpen(false)} disabled={saving}>
              Hủy
            </Button>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : 'Tạo lớp'}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog open={Boolean(archiveTarget)} onClose={() => !saving && setArchiveTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{archiveTarget?.archived ? 'Khôi phục lớp học?' : 'Lưu trữ lớp học?'}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {archiveTarget?.archived
              ? `Lớp "${archiveTarget?.name}" sẽ xuất hiện lại trong danh sách đang giảng dạy.`
              : `Lớp "${archiveTarget?.name}" sẽ chuyển sang mục Lưu trữ và không tiếp nhận bài mới.`}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setArchiveTarget(null)} disabled={saving} variant="outlined">
            Hủy
          </Button>
          <Button
            onClick={handleConfirmArchive}
            disabled={saving}
            variant="contained"
            color={archiveTarget?.archived ? 'primary' : 'warning'}
          >
            {saving ? 'Đang xử lý…' : archiveTarget?.archived ? 'Khôi phục' : 'Lưu trữ'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
