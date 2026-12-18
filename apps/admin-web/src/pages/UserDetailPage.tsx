import { useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import EditOutlined from '@mui/icons-material/EditOutlined';
import VpnKeyOutlined from '@mui/icons-material/VpnKeyOutlined';
import LockOutlined from '@mui/icons-material/LockOutlined';
import LockOpenOutlined from '@mui/icons-material/LockOpenOutlined';
import ArrowBack from '@mui/icons-material/ArrowBack';
import { adminService } from '../services/api/adminService';
import { useAdminAction } from '../hooks/useAdminAction';
import { useAuth } from '../context/AuthContext';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { RequestError } from '../components/common/RequestError';
import { RoleChip } from '../components/common/RoleChip';
import { StatusChip } from '../components/common/StatusChip';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { UserFormDialog } from '../components/users/UserFormDialog';
import { PasswordResetDialog } from '../components/users/PasswordResetDialog';
import { StudentGradeManagement } from '../components/users/StudentGradeManagement';

function getInitials(name?: string | null): string {
  if (!name?.trim()) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function UserDetailPage() {
  const { userId = '' } = useParams();
  return <UserDetail key={userId} userId={userId} />;
}

function UserDetail({ userId }: { userId: string }) {
  const { user: actor } = useAuth();
  const { state } = useLocation();
  const listParams =
    typeof state?.userListParams === 'string' && state.userListParams.startsWith('?')
      ? state.userListParams
      : '';
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);
  const action = useAdminAction();
  const query = useQuery({ queryKey: ['admin-user', userId], queryFn: () => adminService.getUser(userId) });
  const user = query.data;
  const isOwnAccount = Boolean(user && actor?.userId === user.userId);
  const classTitle =
    user?.role === 'TEACHER'
      ? 'Lớp đang phụ trách'
      : user?.role === 'STUDENT'
        ? 'Lớp đang tham gia'
        : 'Phạm vi quản trị';

  return (
    <Box>
      <AdminTopbar title="Chi tiết" />
      <PageContent>
        <Button
          component={Link}
          to={{ pathname: '/users', search: listParams }}
          state={{ userSearch: state?.userSearch }}
          startIcon={<ArrowBack fontSize="small" />}
          sx={{ mb: 1.5, px: 0.75, color: '#5834E8', fontWeight: 700 }}
        >
          Danh bạ người dùng
        </Button>

        <RequestError error={query.error} retry={() => { void query.refetch(); }} />
        {!confirm && <RequestError error={action.error} />}
        {action.notice && <Alert severity="success" sx={{ mb: 2 }}>{action.notice}</Alert>}

        {query.isLoading ? (
          <Skeleton variant="rounded" height={320} role="status" aria-label="Đang tải chi tiết" />
        ) : (
          user &&
          !query.error && (
            <>
              {/* Profile Header */}
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.25, mb: 2.5, flexWrap: 'wrap' }}>
                <Avatar
                  variant="rounded"
                  aria-hidden
                  sx={{
                    width: 64,
                    height: 64,
                    borderRadius: '16px',
                    bgcolor: '#E9E5FF',
                    color: '#492BC7',
                    fontSize: '1.35rem',
                    fontWeight: 800,
                  }}
                >
                  {getInitials(user.displayName)}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography id="user-name" component="h1" variant="h1" sx={{ color: '#111638', overflowWrap: 'anywhere' }}>
                    {user.displayName}
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
                    <RoleChip role={user.role} />
                    <StatusChip active={user.active} />
                  </Box>
                </Box>
              </Box>

              {/* Top Split: Info + Actions */}
              <Box
                sx={{
                  display: 'grid',
                  gap: 2.25,
                  gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.45fr) minmax(270px, 0.75fr)' },
                  mb: 2.25,
                }}
              >
                <Card component="section" aria-labelledby="user-info-heading">
                  <div className="mvk-card-banner" id="user-info-heading">
                    Thông tin tài khoản
                  </div>
                  <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                    <Box component="dl" sx={{ m: 0 }}>
                      {[
                        { label: 'Họ và tên', value: user.displayName },
                        { label: 'Email', value: user.email },
                        { label: 'Vai trò', value: <RoleChip role={user.role} /> },
                        { label: 'Ngày tạo', value: new Date(user.createdAt).toLocaleDateString('vi-VN') },
                        { label: 'Cập nhật gần nhất', value: new Date(user.updatedAt).toLocaleString('vi-VN') },
                        { label: 'Mã người dùng', value: user.userId },
                      ].map((row, idx) => (
                        <Box
                          key={row.label}
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: '180px minmax(0, 1fr)' },
                            gap: { xs: 0.25, sm: 2 },
                            alignItems: 'center',
                            py: 1.25,
                            borderTop: idx === 0 ? 0 : '1px solid #ECEBF7',
                          }}
                        >
                          <Typography component="dt" variant="body2" sx={{ fontWeight: 700, color: '#111638' }}>
                            {row.label}
                          </Typography>
                          <Typography
                            component="dd"
                            variant="body2"
                            sx={{ m: 0, color: '#334155', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {row.value}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  </CardContent>
                </Card>

                <Card component="section" aria-labelledby="user-actions" sx={{ alignSelf: 'start' }}>
                  <div className="mvk-card-banner" id="user-actions">
                    Thao tác tài khoản
                  </div>
                  <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                    <Box sx={{ display: 'grid', gap: 1.25 }}>
                      <Button
                        startIcon={<EditOutlined />}
                        variant="outlined"
                        fullWidth
                        onClick={() => setEditing(true)}
                        disabled={action.pending}
                      >
                        Chỉnh sửa hồ sơ
                      </Button>
                      <Button
                        startIcon={<VpnKeyOutlined />}
                        variant="outlined"
                        fullWidth
                        onClick={() => setResetting(true)}
                        disabled={action.pending}
                      >
                        Đặt lại mật khẩu
                      </Button>
                      <Button
                        startIcon={user.active ? <LockOutlined /> : <LockOpenOutlined />}
                        variant="outlined"
                        color={user.active ? 'error' : 'success'}
                        fullWidth
                        disabled={action.pending || isOwnAccount}
                        onClick={() => {
                          action.clear();
                          setConfirm(true);
                        }}
                        sx={{ mt: 0.5 }}
                      >
                        {user.active ? 'Khóa tài khoản' : 'Mở tài khoản'}
                      </Button>
                    </Box>
                    {isOwnAccount && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.25 }}>
                        Bạn không thể tự khóa tài khoản đang sử dụng.
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              </Box>

              {/* Student Grade Management (preserved with full revision/operationId/reason logic) */}
              {user.role === 'STUDENT' && <StudentGradeManagement key={userId} userId={userId} />}

              {/* Classes section */}
              <Card component="section" aria-labelledby="user-classes" sx={{ mt: 2.25 }}>
                <div className="mvk-card-banner" id="user-classes">
                  {classTitle}
                </div>
                <CardContent sx={{ p: { xs: 2, sm: 2.5 } }}>
                  {user.role === 'ADMIN' ? (
                    <Typography color="text.secondary" variant="body2">
                      Quản lý vận hành hệ thống theo quyền quản trị được cấp.
                    </Typography>
                  ) : user.classes?.length ? (
                    <Box sx={{ overflowX: 'auto' }}>
                      <Table size="small" aria-label={classTitle} sx={{ minWidth: 460 }}>
                        <TableHead>
                          <TableRow>
                            <TableCell>Lớp</TableCell>
                            <TableCell>Khối</TableCell>
                            <TableCell>Năm học</TableCell>
                            <TableCell align="right">Thao tác</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {user.classes.map((classroom) => (
                            <TableRow key={classroom.classId} hover>
                              <TableCell sx={{ fontWeight: 700, color: '#111638' }}>{classroom.name}</TableCell>
                              <TableCell>Khối {classroom.gradeLevel}</TableCell>
                              <TableCell>{classroom.academicYear || 'Chưa có năm học'}</TableCell>
                              <TableCell align="right">
                                <Link
                                  to={`/classes/${classroom.classId}`}
                                  style={{ fontWeight: 700, color: '#5834E8', textDecoration: 'underline' }}
                                >
                                  Xem lớp
                                </Link>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Box>
                  ) : (
                    <Typography color="text.secondary" variant="body2">
                      Chưa có lớp học liên quan.
                    </Typography>
                  )}
                </CardContent>
              </Card>

              {editing && <UserFormDialog user={user} onClose={() => setEditing(false)} />}
              {resetting && <PasswordResetDialog user={user} onClose={() => setResetting(false)} />}
              <ConfirmDialog
                open={confirm}
                title={user.active ? 'Khóa tài khoản' : 'Mở lại tài khoản'}
                message={`Xác nhận ${user.active ? 'khóa' : 'mở lại'} tài khoản ${user.email}?`}
                confirmText="Xác nhận"
                isDestructive={user.active}
                loading={action.pending}
                error={action.error}
                onCancel={() => setConfirm(false)}
                onConfirm={() => {
                  void action.run(
                    () => (user.active ? adminService.disableUser(userId) : adminService.enableUser(userId)),
                    () => setConfirm(false)
                  );
                }}
              />
            </>
          )
        )}
      </PageContent>
    </Box>
  );
}
