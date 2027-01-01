import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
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
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import BookmarkAddOutlined from '@mui/icons-material/BookmarkAddOutlined';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Star from '@mui/icons-material/Star';
import StarBorder from '@mui/icons-material/StarBorder';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { LibraryCatalog, TeacherLesson } from '../types';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import FilterBar from '../components/common/FilterBar';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';

export default function LibraryPage() {
  const [catalog, setCatalog] = useState<LibraryCatalog | null>(null);
  const [gradeLevel, setGradeLevel] = useState<string>('ALL');
  const [chapterId, setChapterId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [previewLesson, setPreviewLesson] = useState<TeacherLesson | null>(null);
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);
  const [collectionName, setCollectionName] = useState('');
  const [selectedLessonForCollection, setSelectedLessonForCollection] = useState<TeacherLesson | null>(null);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await AppTeacherService.getLibraryCatalog({
        gradeLevel: gradeLevel !== 'ALL' ? Number(gradeLevel) : undefined,
        chapterId: chapterId || undefined,
        q: search.trim() || undefined,
        favoritesOnly,
      });
      setCatalog(data);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được thư viện bài học.');
    } finally {
      setLoading(false);
    }
  }, [chapterId, favoritesOnly, gradeLevel, search]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const handleToggleFavorite = async (lesson: TeacherLesson) => {
    try {
      await AppTeacherService.toggleLessonFavorite(lesson.lessonId, !lesson.favorite);
      await loadCatalog();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa cập nhật được mục yêu thích.');
    }
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectionName.trim()) return;
    try {
      const created = await AppTeacherService.createLessonCollection(collectionName.trim());
      if (selectedLessonForCollection) {
        await AppTeacherService.addLessonToCollection(created.collectionId, selectedLessonForCollection.lessonId);
      }
      setCollectionName('');
      setCollectionDialogOpen(false);
      setSelectedLessonForCollection(null);
      setNotice('Đã tạo bộ sưu tập bài học.');
      await loadCatalog();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tạo được bộ sưu tập.');
    }
  };

  return (
    <Box>
      <PageHeader
        title="Thư viện bài học"
        description="Kho bài giảng Toán tiểu học lớp 1–5 chính thức trong hệ thống, lưu bài yêu thích và gắn nhanh vào bài giao."
        actions={
          <Button variant="outlined" startIcon={<Add />} onClick={() => { setSelectedLessonForCollection(null); setCollectionDialogOpen(true); }}>
            Tạo bộ sưu tập
          </Button>
        }
      />

      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {error && catalog && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs
          value={gradeLevel}
          onChange={(_, v) => {
            setGradeLevel(v);
            setChapterId('');
          }}
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Tất cả khối" value="ALL" />
          {[1, 2, 3, 4, 5].map((g) => (
            <Tab key={g} label={`Lớp ${g}`} value={String(g)} />
          ))}
        </Tabs>
      </Box>

      <FilterBar>
        <TextField
          size="small"
          label="Tìm bài học"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ minWidth: 220, flex: { xs: '1 1 100%', sm: '0 1 260px' } }}
        />
        <FormControl size="small" sx={{ minWidth: 220 }}>
          <InputLabel id="lib-chapter-filter">Chương</InputLabel>
          <Select labelId="lib-chapter-filter" label="Chương" value={chapterId} onChange={(e) => setChapterId(String(e.target.value))}>
            <MenuItem value="">Tất cả chương</MenuItem>
            {(catalog?.chapters || []).map((c) => (
              <MenuItem key={c.chapterId} value={c.chapterId}>
                Lớp {c.gradeLevel}: {c.title}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControlLabel
          control={<Switch checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} />}
          label="Chỉ hiện bài yêu thích"
        />
      </FilterBar>

      {catalog && catalog.collections.length > 0 && (
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
          {catalog.collections.map((col) => (
            <Chip
              key={col.collectionId}
              label={`${col.name} (${col.lessonIds.length} bài)`}
              onDelete={async () => {
                await AppTeacherService.deleteLessonCollection(col.collectionId);
                await loadCatalog();
              }}
              deleteIcon={<DeleteOutlined />}
              variant="outlined"
              color="primary"
            />
          ))}
        </Box>
      )}

      {loading && <PageSkeleton />}
      {!loading && error && !catalog && <ErrorState message={error} onRetry={loadCatalog} />}

      {!loading && catalog && catalog.lessons.length === 0 && (
        <EmptyState
          title="Chưa tìm thấy bài học phù hợp"
          description="Thử đổi từ khóa hoặc chọn khối lớp khác."
        />
      )}

      {!loading && catalog && catalog.lessons.length > 0 && (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {catalog.lessons.map((lesson) => (
            <Card key={lesson.lessonId} sx={{ display: 'flex', flexDirection: 'column' }}>
              <CardContent sx={{ flex: 1 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1, mb: 1 }}>
                  <Chip label={`Lớp ${lesson.gradeLevel}`} size="small" color="primary" variant="outlined" />
                  <IconButton
                    size="small"
                    aria-label={lesson.favorite ? 'Bỏ yêu thích' : 'Yêu thích bài học'}
                    onClick={() => handleToggleFavorite(lesson)}
                    sx={{ color: lesson.favorite ? '#D97706' : '#5B6078' }}
                  >
                    {lesson.favorite ? <Star fontSize="small" /> : <StarBorder fontSize="small" />}
                  </IconButton>
                </Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
                  {lesson.title}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  {lesson.chapterTitle}
                </Typography>
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {lesson.explanation}
                </Typography>
              </CardContent>
              <CardActions sx={{ px: 2, pb: 2, pt: 0, justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                <Button size="small" variant="outlined" onClick={() => setPreviewLesson(lesson)}>
                  Xem nội dung
                </Button>
                <Box sx={{ display: 'flex', gap: 0.5 }}>
                  <IconButton
                    size="small"
                    aria-label="Lưu vào bộ sưu tập"
                    onClick={() => {
                      setSelectedLessonForCollection(lesson);
                      setCollectionDialogOpen(true);
                    }}
                  >
                    <BookmarkAddOutlined fontSize="small" />
                  </IconButton>
                  <Button
                    component={RouterLink}
                    to={`/assignments/create?lessonId=${encodeURIComponent(lesson.lessonId)}`}
                    size="small"
                    variant="contained"
                  >
                    Giao bài
                  </Button>
                </Box>
              </CardActions>
            </Card>
          ))}
        </Box>
      )}

      <Dialog open={Boolean(previewLesson)} onClose={() => setPreviewLesson(null)} maxWidth="md" fullWidth>
        <DialogTitle>{previewLesson?.title}</DialogTitle>
        <DialogContent dividers sx={{ display: 'grid', gap: 2 }}>
          <Typography variant="body2">{previewLesson?.explanation}</Typography>
          {previewLesson && previewLesson.examples.length > 0 && (
            <Box>
              <Divider sx={{ my: 1 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Ví dụ minh họa</Typography>
              {previewLesson.examples.map((ex) => (
                <Box key={ex.id} sx={{ p: 1.25, mb: 1, borderRadius: '10px', bgcolor: '#F6F7FB' }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{ex.prompt}</Typography>
                  <Typography variant="caption" color="text.secondary">Đáp án: {ex.answer}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPreviewLesson(null)}>Đóng</Button>
          {previewLesson && (
            <Button
              component={RouterLink}
              to={`/assignments/create?lessonId=${encodeURIComponent(previewLesson.lessonId)}`}
              variant="contained"
            >
              Thêm vào bài giao
            </Button>
          )}
        </DialogActions>
      </Dialog>

      <Dialog open={collectionDialogOpen} onClose={() => setCollectionDialogOpen(false)} maxWidth="xs" fullWidth>
        <Box component="form" onSubmit={handleCreateCollection}>
          <DialogTitle>
            {selectedLessonForCollection ? `Lưu "${selectedLessonForCollection.title}"` : 'Tạo bộ sưu tập mới'}
          </DialogTitle>
          <DialogContent sx={{ display: 'grid', gap: 2, pt: '12px !important' }}>
            {selectedLessonForCollection && catalog && catalog.collections.length > 0 && (
              <Box sx={{ display: 'grid', gap: 1 }}>
                <Typography variant="caption" color="text.secondary">Chọn bộ sưu tập có sẵn:</Typography>
                {catalog.collections.map((col) => (
                  <Button
                    key={col.collectionId}
                    size="small"
                    variant="outlined"
                    onClick={async () => {
                      await AppTeacherService.addLessonToCollection(col.collectionId, selectedLessonForCollection.lessonId);
                      setCollectionDialogOpen(false);
                      setSelectedLessonForCollection(null);
                      setNotice(`Đã thêm vào "${col.name}".`);
                      await loadCatalog();
                    }}
                  >
                    + {col.name}
                  </Button>
                ))}
                <Divider />
              </Box>
            )}
            <TextField
              label="Hoặc tạo bộ sưu tập mới"
              size="small"
              fullWidth
              value={collectionName}
              onChange={(e) => setCollectionName(e.target.value)}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setCollectionDialogOpen(false)}>Đóng</Button>
            <Button type="submit" variant="contained" disabled={!collectionName.trim()}>Tạo mới</Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
