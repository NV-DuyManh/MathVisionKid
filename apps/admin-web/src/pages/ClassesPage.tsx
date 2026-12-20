import { useState } from 'react';
import {
  Alert,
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
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { adminService } from '../services/api/adminService';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { LedgerTable } from '../components/common/LedgerTable';
import { PageHeader } from '../components/common/PageHeader';
import { RequestError } from '../components/common/RequestError';
import { TableSkeleton } from '../components/common/LoadingSkeleton';
import { EmptyState } from '../components/common/EmptyState';
import { ClassFormDialog } from '../components/classes/ClassFormDialog';

const ACADEMIC_YEARS = ['2024-2025', '2025-2026', '2026-2027'];

export function ClassesPage() {
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  const creating = params.get('create') === 'true';
  const setCreating = (value: boolean) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set('create', 'true');
        else next.delete('create');
        return next;
      },
      { replace: !value }
    );

  const [saved, setSaved] = useState(false);

  const query = useQuery({
    queryKey: ['admin-classes', appliedQuery, gradeFilter, yearFilter, page, size],
    queryFn: () =>
      adminService.getClasses({
        query: appliedQuery || undefined,
        gradeLevel: gradeFilter ? Number(gradeFilter) : undefined,
        academicYear: yearFilter || undefined,
        page,
        size,
      }),
  });

  const hasFilters = Boolean(appliedQuery || gradeFilter || yearFilter);

  return (
    <Box>
      <AdminTopbar title="Lớp học" />
      <PageContent>
        <PageHeader
          title="Danh sách lớp học"
          description={
            query.data
              ? `Quản lý ${query.data.totalElements.toLocaleString('vi-VN')} lớp, giáo viên phụ trách và danh sách học sinh.`
              : 'Quản lý lớp, giáo viên phụ trách và danh sách học sinh.'
          }
          actions={
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => {
                setSaved(false);
                setCreating(true);
              }}
            >
              Tạo lớp học
            </Button>
          }
        />

        {saved && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSaved(false)}>
            Đã tạo lớp học thành công.
          </Alert>
        )}

        <RequestError
          error={query.error}
          retry={() => {
            void query.refetch();
          }}
        />

        {!query.error && (
          <Card aria-busy={query.isFetching}>
            <Box
              component="form"
              className="filter-bar"
              onSubmit={(e) => {
                e.preventDefault();
                setAppliedQuery(searchInput.trim());
                setPage(0);
              }}
            >
              <TextField
                size="small"
                placeholder="Tìm theo tên lớp"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                sx={{ flex: '1 1 240px', minWidth: 0 }}
                slotProps={{
                  htmlInput: { 'aria-label': 'Tìm theo tên lớp' },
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
                aria-label="Lọc theo khối"
                value={gradeFilter}
                sx={{ flex: '0 1 170px', minWidth: 150 }}
                onChange={(e) => {
                  setGradeFilter(e.target.value);
                  setPage(0);
                }}
                slotProps={{ select: { displayEmpty: true } }}
              >
                <MenuItem value="">Tất cả khối</MenuItem>
                {[1, 2, 3, 4, 5].map((g) => (
                  <MenuItem key={g} value={String(g)}>
                    Khối {g}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                select
                aria-label="Lọc theo năm học"
                value={yearFilter}
                sx={{ flex: '0 1 190px', minWidth: 170 }}
                onChange={(e) => {
                  setYearFilter(e.target.value);
                  setPage(0);
                }}
                slotProps={{ select: { displayEmpty: true } }}
              >
                <MenuItem value="">Tất cả năm học</MenuItem>
                {ACADEMIC_YEARS.map((y) => (
                  <MenuItem key={y} value={y}>
                    {y}
                  </MenuItem>
                ))}
              </TextField>
              <Button type="submit" variant="contained" disabled={query.isFetching} sx={{ whiteSpace: 'nowrap', px: 2.5 }}>
                Tìm kiếm
              </Button>
            </Box>

            <LedgerTable label="Vùng cuộn bảng lớp học">
              <Table aria-label="Danh sách lớp học" sx={{ minWidth: 720 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Lớp học</TableCell>
                    <TableCell>Khối</TableCell>
                    <TableCell>Năm học</TableCell>
                    <TableCell>Giáo viên phụ trách</TableCell>
                    <TableCell align="right">Sĩ số</TableCell>
                    <TableCell align="right">Thao tác</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {query.isLoading ? (
                    <TableSkeleton rows={5} columns={6} />
                  ) : query.data?.content.length ? (
                    query.data.content.map((c) => (
                      <TableRow key={c.classId} hover>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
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
                              <SchoolOutlined sx={{ fontSize: 18 }} />
                            </Box>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#111638', overflowWrap: 'anywhere' }}>
                              {c.name}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell sx={{ color: '#111638' }}>Khối {c.gradeLevel}</TableCell>
                        <TableCell sx={{ color: '#4A5273' }}>{c.academicYear || 'Chưa xác định'}</TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600, color: '#111638', overflowWrap: 'anywhere' }}>
                            {c.teacher?.displayName || 'Chưa phân công'}
                          </Typography>
                          {c.teacher?.email && (
                            <Typography variant="caption" sx={{ color: '#5A6282', overflowWrap: 'anywhere' }}>
                              {c.teacher.email}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 700, color: '#111638', whiteSpace: 'nowrap' }}>
                          {c.studentCount.toLocaleString('vi-VN')}
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            component={Link}
                            to={`/classes/${c.classId}`}
                            variant="outlined"
                            size="small"
                            aria-label={`Xem chi tiết ${c.name}`}
                            sx={{ whiteSpace: 'nowrap' }}
                          >
                            Chi tiết
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6}>
                        <EmptyState
                          title={hasFilters ? 'Không tìm thấy lớp học phù hợp' : 'Chưa có lớp học'}
                          description={
                            hasFilters
                              ? 'Thử điều chỉnh từ khóa, khối hoặc năm học khác.'
                              : 'Tạo lớp và chọn giáo viên để bắt đầu.'
                          }
                          actionText={hasFilters ? 'Xóa bộ lọc' : 'Tạo lớp học'}
                          onAction={() => {
                            if (hasFilters) {
                              setSearchInput('');
                              setAppliedQuery('');
                              setGradeFilter('');
                              setYearFilter('');
                              setPage(0);
                            } else {
                              setCreating(true);
                            }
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
              count={query.data?.totalElements || 0}
              page={page}
              rowsPerPage={size}
              rowsPerPageOptions={[10, 20, 50]}
              onPageChange={(_, p) => setPage(p)}
              onRowsPerPageChange={(e) => {
                setSize(Number(e.target.value));
                setPage(0);
              }}
            />
          </Card>
        )}

        {creating && (
          <ClassFormDialog
            onSaved={() => setSaved(true)}
            onClose={() => setCreating(false)}
          />
        )}
      </PageContent>
    </Box>
  );
}
