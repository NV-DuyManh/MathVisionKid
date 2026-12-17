import { useState } from 'react';
import {
  Box,
  Button,
  Card,
  InputAdornment,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import Add from '@mui/icons-material/Add';
import Search from '@mui/icons-material/Search';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { adminService } from '../services/api/adminService';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { PageHeader } from '../components/common/PageHeader';
import { LedgerTable } from '../components/common/LedgerTable';
import { RequestError } from '../components/common/RequestError';
import { TableSkeleton } from '../components/common/LoadingSkeleton';
import { EmptyState } from '../components/common/EmptyState';
import { LessonStatusChip } from '../components/lessons/LessonStatusChip';

const GRADES = [1, 2, 3, 4, 5] as const;

export function LessonsPage() {
  const [params, setParams] = useSearchParams();
  const rawGrade = Number(params.get('grade') || 3);
  const grade = GRADES.includes(rawGrade as (typeof GRADES)[number]) ? rawGrade : 3;
  const chapterId = params.get('chapterId') || '';
  const status = params.get('status') || '';
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const appliedQuery = params.get('q') || '';
  const rawPage = Number(params.get('page') || 0);
  const page = Number.isSafeInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const [size, setSize] = useState(10);

  const updateParam = (updates: Record<string, string | undefined>, resetPage = true) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(updates)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      if (resetPage) next.delete('page');
      return next;
    });
  };

  const chapters = useQuery({
    queryKey: ['admin-lesson-chapters', grade],
    queryFn: () => adminService.getLessonChapters(grade),
  });

  const lessons = useQuery({
    queryKey: ['admin-lessons', grade, chapterId, status, appliedQuery, page, size],
    queryFn: () =>
      adminService.getLessons({
        gradeLevel: grade,
        chapterId: chapterId || undefined,
        status: status || undefined,
        query: appliedQuery || undefined,
        page,
        size,
      }),
  });

  return (
    <Box>
      <AdminTopbar title="Bài học" />
      <PageContent>
        <PageHeader
          title="Quản lý bài học"
          description="Quản lý nội dung theo khối và chương"
          actions={
            <Button component={Link} to={`/lessons/new?grade=${grade}`} variant="contained" startIcon={<Add />}>
              Tạo bài học
            </Button>
          }
        />

        <RequestError error={lessons.error} retry={() => { void lessons.refetch(); }} />

        <Card aria-busy={lessons.isFetching}>
          {/* Grade selector bar matching Mockup 06 */}
          <Box sx={{ px: { xs: 2, sm: 2.5 }, pt: 2.25, pb: 1.5, borderBottom: '1px solid #ECEBF7' }}>
            <Box
              role="tablist"
              aria-label="Chọn khối lớp"
              sx={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                gap: 0.5,
                p: 0.5,
                bgcolor: '#F8F7FE',
                border: '1px solid #E1E2F5',
                borderRadius: '11px',
              }}
            >
              {GRADES.map((g) => {
                const active = grade === g;
                return (
                  <Button
                    key={g}
                    role="tab"
                    aria-selected={active}
                    size="small"
                    onClick={() => updateParam({ grade: String(g), chapterId: undefined })}
                    sx={{
                      minWidth: 88,
                      minHeight: 36,
                      borderRadius: '8px',
                      fontWeight: active ? 700 : 600,
                      bgcolor: active ? '#5834E8' : 'transparent',
                      color: active ? '#FFFFFF' : '#111638',
                      '&:hover': {
                        bgcolor: active ? '#492BC7' : '#EEEBFF',
                      },
                    }}
                  >
                    Khối {g}
                  </Button>
                );
              })}
            </Box>
          </Box>

          {/* Search & filter row */}
          <Box
            component="form"
            className="filter-bar"
            onSubmit={(e) => {
              e.preventDefault();
              updateParam({ q: searchInput.trim() || undefined });
            }}
          >
            <TextField
              size="small"
              placeholder="Tìm tên bài học"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              sx={{ flex: '1 1 240px', minWidth: 0 }}
              slotProps={{
                htmlInput: { 'aria-label': 'Tìm tên bài học' },
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search fontSize="small" sx={{ color: '#64748B' }} />
                    </InputAdornment>
                  ),
                },
              }}
            />
            <TextField
              size="small"
              select
              aria-label="Lọc theo chương"
              value={chapterId}
              sx={{ flex: '0 1 230px', minWidth: 180 }}
              onChange={(e) => updateParam({ chapterId: e.target.value || undefined })}
              slotProps={{ select: { displayEmpty: true } }}
            >
              <MenuItem value="">Tất cả chương</MenuItem>
              {(chapters.data ?? []).map((ch) => (
                <MenuItem key={ch.chapterId} value={ch.chapterId}>
                  {ch.sortOrder}. {ch.title}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              select
              aria-label="Lọc theo trạng thái"
              value={status}
              sx={{ flex: '0 1 190px', minWidth: 165 }}
              onChange={(e) => updateParam({ status: e.target.value || undefined })}
              slotProps={{ select: { displayEmpty: true } }}
            >
              <MenuItem value="">Tất cả trạng thái</MenuItem>
              <MenuItem value="PUBLISHED">Đã xuất bản</MenuItem>
              <MenuItem value="DRAFT">Bản nháp</MenuItem>
              <MenuItem value="HIDDEN">Đã ẩn</MenuItem>
            </TextField>
            <Button type="submit" variant="contained" disabled={lessons.isFetching} sx={{ whiteSpace: 'nowrap', px: 2.5 }}>
              Tìm kiếm
            </Button>
          </Box>

          {!lessons.error && (
            <>
              <LedgerTable label="Vùng cuộn danh sách bài học">
                <Table aria-label={`Danh sách bài học Khối ${grade}`} sx={{ minWidth: 920 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: 76, textAlign: 'center' }}>Thứ tự</TableCell>
                      <TableCell sx={{ minWidth: 280 }}>Bài học</TableCell>
                      <TableCell sx={{ minWidth: 180 }}>Chương</TableCell>
                      <TableCell sx={{ minWidth: 130 }}>Trạng thái</TableCell>
                      <TableCell sx={{ minWidth: 110 }}>Cập nhật</TableCell>
                      <TableCell align="right" sx={{ minWidth: 220 }}>Thao tác</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {lessons.isLoading ? (
                      <TableSkeleton rows={6} columns={6} />
                    ) : lessons.data?.content.length ? (
                      lessons.data.content.map((lesson) => (
                        <TableRow hover key={lesson.lessonId}>
                          <TableCell sx={{ fontWeight: 700, color: '#111638', textAlign: 'center' }}>
                            {lesson.sortOrder}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                              <Box
                                aria-hidden
                                sx={{
                                  width: 34,
                                  height: 34,
                                  borderRadius: '9px',
                                  bgcolor: '#EEEBFF',
                                  color: '#5834E8',
                                  display: 'grid',
                                  placeItems: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                <MenuBookOutlined sx={{ fontSize: 18 }} />
                              </Box>
                              <Typography variant="body2" sx={{ fontWeight: 700, color: '#111638', overflowWrap: 'anywhere' }}>
                                {lesson.title}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell sx={{ color: '#4A5273' }}>{lesson.chapterTitle}</TableCell>
                          <TableCell>
                            <LessonStatusChip status={lesson.status} hasDraftChanges={lesson.hasDraftChanges} />
                          </TableCell>
                          <TableCell sx={{ color: '#4A5273', whiteSpace: 'nowrap' }}>
                            {new Date(lesson.updatedAt).toLocaleDateString('vi-VN')}
                          </TableCell>
                          <TableCell align="right">
                            <Box sx={{ display: 'inline-flex', gap: 1, flexWrap: 'nowrap' }}>
                              <Button
                                component={Link}
                                to={`/lessons/${lesson.lessonId}/preview`}
                                variant="outlined"
                                size="small"
                                startIcon={<VisibilityOutlined sx={{ fontSize: 16 }} />}
                                sx={{ whiteSpace: 'nowrap' }}
                              >
                                Xem trước
                              </Button>
                              <Button
                                component={Link}
                                to={`/lessons/${lesson.lessonId}/edit`}
                                variant="outlined"
                                size="small"
                                startIcon={<EditOutlined sx={{ fontSize: 16 }} />}
                                sx={{ whiteSpace: 'nowrap' }}
                              >
                                Chỉnh sửa
                              </Button>
                            </Box>
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <EmptyState
                            title="Chưa có bài học phù hợp"
                            description="Thử bộ lọc khác hoặc tạo bài học mới cho khối này."
                            actionText="Tạo bài học"
                            onAction={() => {
                              window.location.href = `/lessons/new?grade=${grade}`;
                            }}
                          />
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </LedgerTable>

              <TablePagination
                component="div"
                count={lessons.data?.totalElements || 0}
                page={page}
                rowsPerPage={size}
                rowsPerPageOptions={[10, 20, 50]}
                onPageChange={(_, p) => updateParam({ page: p ? String(p) : undefined }, false)}
                onRowsPerPageChange={(e) => {
                  setSize(Number(e.target.value));
                  updateParam({ page: undefined }, false);
                }}
              />
            </>
          )}
        </Card>
      </PageContent>
    </Box>
  );
}
