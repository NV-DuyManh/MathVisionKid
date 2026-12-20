import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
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
import InputAdornment from '@mui/material/InputAdornment';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { adminService } from '../services/api/adminService';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { LedgerTable } from '../components/common/LedgerTable';
import { PageHeader } from '../components/common/PageHeader';
import { RequestError } from '../components/common/RequestError';
import { TableSkeleton } from '../components/common/LoadingSkeleton';
import { EmptyState } from '../components/common/EmptyState';
import { RoleChip } from '../components/common/RoleChip';
import { StatusChip } from '../components/common/StatusChip';
import { UserFormDialog } from '../components/users/UserFormDialog';

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_OPTIONS = [DEFAULT_PAGE_SIZE, 20, 50];

const AVATAR_TONES = [
  { bg: '#E9E5FF', fg: '#492BC7' },
  { bg: '#DFF3FF', fg: '#1D4ED8' },
  { bg: '#FFE6F0', fg: '#BE185D' },
  { bg: '#DFF7E9', fg: '#115739' },
  { bg: '#FEF3C7', fg: '#9A5B13' },
  { bg: '#EDE9FE', fg: '#5B21B6' },
];

function getInitials(name?: string | null): string {
  if (!name?.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarTone(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function UsersPage() {
  const [params, setParams] = useSearchParams();
  const { state, search: listParams } = useLocation();
  const search: string = typeof state?.userSearch === 'string' ? state.userSearch : '';
  const [draft, setDraft] = useState<{ search: string; value: string }>();
  const query = draft && draft.search === search ? draft.value : search;
  const role = params.get('role') || '';
  const active = params.get('active') || '';
  const rawPage = Number(params.get('page') || 0);
  const page = Number.isSafeInteger(rawPage) && rawPage >= 0 ? rawPage : 0;
  const requestedSize = Number(params.get('size'));
  const size = PAGE_SIZE_OPTIONS.includes(requestedSize) ? requestedSize : DEFAULT_PAGE_SIZE;

  const setPage = useCallback(
    (value: number, replace = false) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set('page', String(value));
          else next.delete('page');
          return next;
        },
        { replace, state }
      ),
    [setParams, state]
  );

  const setFilter = (key: 'role' | 'active', value: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete('page');
        return next;
      },
      { state }
    );

  const creating = params.get('create') === 'true';
  const setCreating = (value: boolean) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('create', 'true');
        else next.delete('create');
        return next;
      },
      { replace: !value, state }
    );

  const [notice, setNotice] = useState('');
  const users = useQuery({
    queryKey: ['admin-users', role, active, search, page, size],
    queryFn: () =>
      adminService.getUsers({
        role: role || undefined,
        active: active ? active === 'true' : undefined,
        query: search || undefined,
        page,
        size,
      }),
  });

  const lastPage = users.data ? Math.max(0, users.data.totalPages - 1) : page;
  const pageOutOfRange = page > lastPage;
  useEffect(() => {
    if (users.isSuccess && !users.isFetching && pageOutOfRange) {
      setPage(lastPage, true);
    }
  }, [lastPage, pageOutOfRange, setPage, users.isFetching, users.isSuccess]);

  return (
    <Box>
      <AdminTopbar title="Người dùng" />
      <PageContent>
        <PageHeader
          title="Danh bạ người dùng"
          description={
            users.data
              ? `Tra cứu và quản lý ${users.data.totalElements.toLocaleString('vi-VN')} tài khoản học sinh, giáo viên và quản trị viên.`
              : 'Tra cứu và quản lý tài khoản học sinh, giáo viên và quản trị viên.'
          }
          actions={
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => {
                setNotice('');
                setCreating(true);
              }}
            >
              Tạo người dùng
            </Button>
          }
        />

        {notice && (
          <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>
            {notice}
          </Alert>
        )}

        <RequestError
          error={users.error}
          retry={() => {
            void users.refetch();
          }}
        />

        <Card aria-busy={users.isFetching || pageOutOfRange}>
          <Box
            component="form"
            className="filter-bar"
            onSubmit={(e) => {
              e.preventDefault();
              setDraft(undefined);
              const next = new URLSearchParams(params);
              next.delete('page');
              setParams(next, { state: { ...state, userSearch: query.trim() } });
            }}
          >
            <TextField
              size="small"
              placeholder="Tìm theo tên hoặc email"
              value={query}
              onChange={(e) => setDraft({ search, value: e.target.value })}
              sx={{ flex: '1 1 240px', minWidth: 0 }}
              slotProps={{
                htmlInput: { 'aria-label': 'Tìm theo tên hoặc email' },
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
              value={role}
              sx={{ flex: '0 1 180px', minWidth: 160 }}
              onChange={(e) => setFilter('role', e.target.value)}
              slotProps={{ select: { displayEmpty: true, SelectDisplayProps: { 'aria-label': 'Lọc theo vai trò' } } }}
            >
              <MenuItem value="">Tất cả vai trò</MenuItem>
              <MenuItem value="STUDENT">Học sinh</MenuItem>
              <MenuItem value="TEACHER">Giáo viên</MenuItem>
              <MenuItem value="ADMIN">Quản trị viên</MenuItem>
            </TextField>
            <TextField
              size="small"
              select
              value={active}
              sx={{ flex: '0 1 190px', minWidth: 170 }}
              onChange={(e) => setFilter('active', e.target.value)}
              slotProps={{ select: { displayEmpty: true, SelectDisplayProps: { 'aria-label': 'Lọc theo trạng thái' } } }}
            >
              <MenuItem value="">Tất cả trạng thái</MenuItem>
              <MenuItem value="true">Hoạt động</MenuItem>
              <MenuItem value="false">Đã khóa</MenuItem>
            </TextField>
            <Button
              type="submit"
              variant="contained"
              disabled={users.isFetching}
              sx={{ whiteSpace: 'nowrap', px: 2.5 }}
            >
              Tìm kiếm
            </Button>
          </Box>

          {!users.error && (
            <>
              <LedgerTable label="Vùng cuộn bảng tài khoản">
                <Table aria-label="Danh sách người dùng" sx={{ minWidth: 840 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ minWidth: 260 }}>Người dùng</TableCell>
                      <TableCell sx={{ minWidth: 130 }}>Vai trò</TableCell>
                      <TableCell sx={{ minWidth: 85 }}>Khối</TableCell>
                      <TableCell sx={{ minWidth: 120 }}>Trạng thái</TableCell>
                      <TableCell sx={{ minWidth: 110 }}>Ngày tạo</TableCell>
                      <TableCell align="right" sx={{ minWidth: 100 }}>Thao tác</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {users.isLoading || pageOutOfRange ? (
                      <TableSkeleton rows={5} columns={6} />
                    ) : users.data?.content.length ? (
                      users.data.content.map((user) => {
                        const tone = getAvatarTone(user.userId);
                        return (
                          <TableRow hover key={user.userId}>
                            <TableCell>
                              <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                                <Avatar
                                  variant="rounded"
                                  aria-hidden
                                  sx={{
                                    width: 38,
                                    height: 38,
                                    borderRadius: '10px',
                                    bgcolor: tone.bg,
                                    color: tone.fg,
                                    fontSize: '0.8125rem',
                                    fontWeight: 800,
                                  }}
                                >
                                  {getInitials(user.displayName)}
                                </Avatar>
                                <Box sx={{ minWidth: 0, maxWidth: 300, overflowWrap: 'anywhere' }}>
                                  <Typography variant="body2" sx={{ fontWeight: 700, color: '#111638' }}>
                                    {user.displayName}
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: '#5A6282' }}>
                                    {user.email}
                                  </Typography>
                                </Box>
                              </Box>
                            </TableCell>
                            <TableCell>
                              <RoleChip role={user.role} />
                            </TableCell>
                            <TableCell sx={{ color: '#111638', fontWeight: 500 }}>
                              {user.gradeLevel ? `Khối ${user.gradeLevel}` : '—'}
                            </TableCell>
                            <TableCell>
                              <StatusChip active={user.active} />
                            </TableCell>
                            <TableCell sx={{ color: '#4A5273' }}>
                              {new Date(user.createdAt).toLocaleDateString('vi-VN')}
                            </TableCell>
                            <TableCell align="right">
                              <Button
                                component={Link}
                                to={`/users/${user.userId}`}
                                state={{ userListParams: listParams, userSearch: search }}
                                variant="outlined"
                                size="small"
                                aria-label={`Xem chi tiết ${user.displayName}`}
                                sx={{ whiteSpace: 'nowrap' }}
                              >
                                Chi tiết
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow>
                        <TableCell colSpan={6}>
                          <EmptyState
                            title="Không tìm thấy người dùng"
                            description="Thử tên, email hoặc bộ lọc khác."
                          />
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </LedgerTable>
              {users.data && !pageOutOfRange && (
                <TablePagination
                  component="div"
                  count={users.data.totalElements}
                  page={page}
                  onPageChange={(_, p) => setPage(p)}
                  rowsPerPage={size}
                  rowsPerPageOptions={PAGE_SIZE_OPTIONS}
                  onRowsPerPageChange={(e) => {
                    const nextSize = Number(e.target.value);
                    setParams(
                      (previous) => {
                        const next = new URLSearchParams(previous);
                        if (nextSize === DEFAULT_PAGE_SIZE) next.delete('size');
                        else next.set('size', String(nextSize));
                        next.delete('page');
                        return next;
                      },
                      { state }
                    );
                  }}
                />
              )}
            </>
          )}
        </Card>

        {creating && (
          <UserFormDialog
            onSaved={() => setNotice('Đã tạo tài khoản thành công.')}
            onClose={() => setCreating(false)}
          />
        )}
      </PageContent>
    </Box>
  );
}
