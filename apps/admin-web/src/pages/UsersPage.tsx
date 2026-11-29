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
  const setPage = useCallback((value: number, replace = false) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (value) next.set('page', String(value)); else next.delete('page');
    return next;
  }, { replace, state }), [setParams, state]);
  const setFilter = (key: 'role' | 'active', value: string) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    next.delete('page');
    return next;
  }, { state });
  const creating = params.get('create') === 'true';
  const setCreating = (value: boolean) => setParams(prev => {
    const next = new URLSearchParams(prev);
    if (value) next.set('create', 'true'); else next.delete('create');
    return next;
  }, { replace: !value, state });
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
      <AdminTopbar title="Quản lý người dùng" />
      <PageContent>
        <PageHeader
          title="Danh bạ người dùng"
          description={
            users.data
              ? `${users.data.totalElements.toLocaleString('vi-VN')} tài khoản phù hợp trong hệ thống`
              : 'Tra cứu và quản lý tài khoản người dùng'
          }
          actions={
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => {
                setNotice('');
                setCreating(true);
              }}
              sx={{ borderRadius: 2.5, fontWeight: 700 }}
            >
              Tạo người dùng
            </Button>
          }
        />

        {notice && (
          <Alert severity="success" sx={{ mb: 2, borderRadius: 2.5 }} onClose={() => setNotice('')}>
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
              // Search can include an email address. Keep it in this browser history entry.
              const next = new URLSearchParams(params);
              next.delete('page');
              setParams(next, { state: { ...state, userSearch: query.trim() } });
            }}
          >
            <TextField
              size="small"
              label="Tìm theo tên hoặc email"
              value={query}
              onChange={(e) => setDraft({ search, value: e.target.value })}
              sx={{ flex: '1 1 220px', minWidth: 0 }}
              slotProps={{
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
              label="Vai trò"
              value={role}
              sx={{ flex: '1 1 145px', minWidth: 0, maxWidth: { md: 205 } }}
              onChange={(e) => {
                setFilter('role', e.target.value);
              }}
            >
              <MenuItem value="">Tất cả vai trò</MenuItem>
              <MenuItem value="STUDENT">Học sinh</MenuItem>
              <MenuItem value="TEACHER">Giáo viên</MenuItem>
              <MenuItem value="ADMIN">Quản trị viên</MenuItem>
            </TextField>
            <TextField
              size="small"
              select
              label="Trạng thái"
              value={active}
              sx={{ flex: '1 1 155px', minWidth: 0, maxWidth: { md: 220 } }}
              onChange={(e) => {
                setFilter('active', e.target.value);
              }}
            >
              <MenuItem value="">Tất cả trạng thái</MenuItem>
              <MenuItem value="true">Đang hoạt động</MenuItem>
              <MenuItem value="false">Đã bị khóa</MenuItem>
            </TextField>
            <Button
              type="submit"
              variant="outlined"
              disabled={users.isFetching}
              sx={{ justifySelf: 'start', whiteSpace: 'nowrap' }}
            >
              Tìm kiếm
            </Button>
          </Box>

          {!users.error && (
            <>
              <LedgerTable label="Vùng cuộn bảng tài khoản">
                <Table aria-label="Danh sách người dùng" sx={{ minWidth: 760 }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Người dùng</TableCell>
                      <TableCell>Vai trò</TableCell>
                      <TableCell>Khối</TableCell>
                      <TableCell>Trạng thái</TableCell>
                      <TableCell>Ngày tạo</TableCell>
                      <TableCell align="right">Thao tác</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {users.isLoading || pageOutOfRange ? (
                      <TableSkeleton rows={5} columns={6} />
                    ) : users.data?.content.length ? (
                      users.data.content.map((user) => (
                        <TableRow hover key={user.userId}>
                          <TableCell>
                            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
                              <Avatar
                                sx={{
                                  width: 36,
                                  height: 36,
                                  bgcolor: 'var(--admin-tint)',
                                  color: 'primary.main',
                                  fontSize: 14,
                                  fontWeight: 800,
                                }}
                              >
                                {user.displayName?.slice(0, 1)}
                              </Avatar>
                              <Box sx={{ minWidth: 0, maxWidth: 300, overflowWrap: 'anywhere' }}>
                                <Typography variant="body2" sx={{ fontWeight: 800, color: 'text.primary' }}>
                                  {user.displayName}
                                </Typography>
                                <Typography variant="caption" sx={{ color: '#64748B' }}>
                                  {user.email}
                                </Typography>
                              </Box>
                            </Box>
                          </TableCell>
                          <TableCell>
                            <RoleChip role={user.role} />
                          </TableCell>
                          <TableCell sx={{ color: '#334155' }}>
                            {user.gradeLevel ? `Khối ${user.gradeLevel}` : '—'}
                          </TableCell>
                          <TableCell>
                            <StatusChip active={user.active} />
                          </TableCell>
                          <TableCell sx={{ color: '#334155' }}>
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
                      ))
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
              {users.data && !pageOutOfRange && <TablePagination
                component="div"
                count={users.data.totalElements}
                page={page}
                onPageChange={(_, p) => setPage(p)}
                rowsPerPage={size}
                rowsPerPageOptions={PAGE_SIZE_OPTIONS}
                onRowsPerPageChange={(e) => {
                  const nextSize = Number(e.target.value);
                  setParams(previous => {
                    const next = new URLSearchParams(previous);
                    if (nextSize === DEFAULT_PAGE_SIZE) next.delete('size'); else next.set('size', String(nextSize));
                    next.delete('page');
                    return next;
                  }, { state });
                }}
              />}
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
