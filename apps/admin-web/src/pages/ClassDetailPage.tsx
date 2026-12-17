import { useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputAdornment,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import ArrowBack from '@mui/icons-material/ArrowBack';
import Add from '@mui/icons-material/Add';
import EditOutlined from '@mui/icons-material/EditOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import PeopleOutline from '@mui/icons-material/PeopleAltOutlined';
import PersonOutline from '@mui/icons-material/PersonOutlined';
import Search from '@mui/icons-material/Search';
import { adminService } from '../services/api/adminService';
import { useAdminAction } from '../hooks/useAdminAction';
import { AdminTopbar } from '../components/layout/AdminTopbar';
import { PageContent } from '../components/common/PageContent';
import { LedgerTable } from '../components/common/LedgerTable';
import { EmptyState } from '../components/common/EmptyState';
import { RequestError } from '../components/common/RequestError';
import { StatusChip } from '../components/common/StatusChip';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { UserPicker } from '../components/classes/UserPicker';
import { ClassFormDialog } from '../components/classes/ClassFormDialog';
import type { AdminUserSummary } from '../types';

export function ClassDetailPage() {
  const { classId = '' } = useParams();
  return <ClassDetail key={classId} classId={classId} />;
}

function ClassDetail({ classId }: { classId: string }) {
  const query = useQuery({ queryKey: ['admin-class', classId], queryFn: () => adminService.getClass(classId) });
  const classroom = query.data;
  const action = useAdminAction();
  const [editing, setEditing] = useState(false);
  const [picker, setPicker] = useState<'TEACHER' | 'STUDENT' | null>(null);
  const [selected, setSelected] = useState('');
  const [removing, setRemoving] = useState<AdminUserSummary | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);

  const searchTerm = search.trim().toLocaleLowerCase('vi');
  const students = (classroom?.students || []).filter((student) =>
    (student.displayName + ' ' + student.email).toLocaleLowerCase('vi').includes(searchTerm)
  );

  const openPicker = (role: 'TEACHER' | 'STUDENT') => {
    action.clear();
    setSelected('');
    setPicker(role);
  };

  return (
    <Box>
      <AdminTopbar title={classroom?.name || 'Chi tiết lớp'} />
      <PageContent>
        <Button
          component={Link}
          to="/classes"
          startIcon={<ArrowBack fontSize="small" />}
          sx={{ mb: 1.5, px: 0.75, color: '#5834E8', fontWeight: 700 }}
        >
          Danh sách lớp học
        </Button>

        <RequestError error={query.error} retry={() => { void query.refetch(); }} />
        {!picker && !removing && <RequestError error={action.error} />}
        {action.notice && <Alert severity="success" sx={{ mb: 2 }}>{action.notice}</Alert>}

        {query.isLoading ? (
          <Skeleton variant="rounded" height={320} role="status" aria-label="Đang tải chi tiết" />
        ) : (
          classroom &&
          !query.error && (
            <>
              {/* Header row with inline metadata */}
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: { xs: 'flex-start', sm: 'center' },
                  flexDirection: { xs: 'column', sm: 'row' },
                  gap: 2,
                  mb: 2.5,
                }}
              >
                <Box>
                  <Typography component="h1" variant="h1" sx={{ color: '#111638' }}>
                    {classroom.name}
                  </Typography>
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 2,
                      mt: 1,
                      color: '#4A5273',
                      fontSize: '0.9rem',
                    }}
                  >
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                      <SchoolOutlined sx={{ fontSize: 18, color: '#5834E8' }} aria-hidden />
                      <span>Khối {classroom.gradeLevel}</span>
                    </Box>
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                      <CalendarTodayOutlined sx={{ fontSize: 16, color: '#5834E8' }} aria-hidden />
                      <span>Năm học {classroom.academicYear || 'Chưa xác định'}</span>
                    </Box>
                    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                      <PeopleOutline sx={{ fontSize: 18, color: '#5834E8' }} aria-hidden />
                      <span>{classroom.studentCount.toLocaleString('vi-VN')} học sinh</span>
                    </Box>
                  </Box>
                </Box>
                <Button
                  variant="outlined"
                  startIcon={<EditOutlined fontSize="small" />}
                  disabled={action.pending}
                  onClick={() => setEditing(true)}
                >
                  Chỉnh sửa lớp
                </Button>
              </Box>

              {/* Teacher card */}
              <Card component="section" aria-labelledby="class-teacher" sx={{ mb: 2.25 }}>
                <CardContent
                  sx={{
                    p: { xs: 2, sm: 2.5 },
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 2,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5, flexWrap: 'wrap', minWidth: 0 }}>
                    <Typography
                      id="class-teacher"
                      component="h2"
                      variant="subtitle1"
                      sx={{ fontWeight: 800, color: '#111638', pr: { sm: 2 }, borderRight: { sm: '1px solid #E1E2F5' } }}
                    >
                      Giáo viên phụ trách
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                      <Avatar sx={{ width: 42, height: 42, bgcolor: '#EEEBFF', color: '#5834E8' }} aria-hidden>
                        <PersonOutline />
                      </Avatar>
                      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                        <Typography sx={{ fontWeight: 700, color: '#111638' }}>
                          {classroom.teacher?.displayName || 'Chưa phân công'}
                        </Typography>
                        {classroom.teacher?.email && (
                          <Typography variant="body2" sx={{ color: '#5A6282' }}>
                            {classroom.teacher.email}
                          </Typography>
                        )}
                      </Box>
                    </Box>
                  </Box>
                  <Button variant="outlined" disabled={action.pending} onClick={() => openPicker('TEACHER')}>
                    Thay đổi giáo viên
                  </Button>
                </CardContent>
              </Card>

              {/* Student roster card */}
              <Card component="section" aria-labelledby="class-students" aria-busy={query.isFetching}>
                <Box
                  sx={{
                    p: { xs: 2, sm: 2.5 },
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    borderBottom: '1px solid #ECEBF7',
                  }}
                >
                  <Typography id="class-students" variant="h4" component="h2" sx={{ color: '#111638' }}>
                    Danh sách học sinh
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                    <TextField
                      size="small"
                      placeholder="Tìm theo tên hoặc email"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(0);
                      }}
                      sx={{ width: { xs: '100%', sm: 240 } }}
                      slotProps={{
                        htmlInput: { 'aria-label': 'Tìm học sinh theo tên hoặc email' },
                        input: {
                          startAdornment: (
                            <InputAdornment position="start">
                              <Search fontSize="small" sx={{ color: '#64748B' }} />
                            </InputAdornment>
                          ),
                        },
                      }}
                    />
                    <Button variant="contained" startIcon={<Add />} disabled={action.pending} onClick={() => openPicker('STUDENT')}>
                      Thêm học sinh
                    </Button>
                  </Box>
                </Box>

                <LedgerTable label="Vùng cuộn danh sách học sinh">
                  <Table aria-label="Danh sách học sinh trong lớp" sx={{ minWidth: 680 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Học sinh</TableCell>
                        <TableCell>Email</TableCell>
                        <TableCell>Khối</TableCell>
                        <TableCell>Trạng thái</TableCell>
                        <TableCell align="right">Thao tác</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {students.length ? (
                        students.slice(page * size, page * size + size).map((student) => (
                          <TableRow hover key={student.userId}>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                                <Avatar
                                  variant="rounded"
                                  aria-hidden
                                  sx={{ width: 32, height: 32, borderRadius: '8px', bgcolor: '#EEEBFF', color: '#5834E8' }}
                                >
                                  <PersonOutline sx={{ fontSize: 18 }} />
                                </Avatar>
                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#111638' }}>
                                  {student.displayName}
                                </Typography>
                              </Box>
                            </TableCell>
                            <TableCell sx={{ maxWidth: 220, overflowWrap: 'anywhere', color: '#4A5273' }}>
                              {student.email}
                            </TableCell>
                            <TableCell>{student.gradeLevel ? `Khối ${student.gradeLevel}` : '—'}</TableCell>
                            <TableCell>
                              <StatusChip active={student.active} />
                            </TableCell>
                            <TableCell align="right">
                              <Box sx={{ display: 'inline-flex', gap: 1, flexWrap: 'nowrap' }}>
                                <Button
                                  component={Link}
                                  to={`/users/${student.userId}`}
                                  variant="outlined"
                                  size="small"
                                  sx={{ whiteSpace: 'nowrap' }}
                                >
                                  Xem hồ sơ
                                </Button>
                                <Button
                                  variant="outlined"
                                  color="error"
                                  size="small"
                                  disabled={action.pending}
                                  aria-label={`Xóa ${student.displayName} khỏi lớp`}
                                  onClick={() => {
                                    action.clear();
                                    setRemoving(student);
                                  }}
                                  sx={{ whiteSpace: 'nowrap' }}
                                >
                                  Xóa khỏi lớp
                                </Button>
                              </Box>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={5}>
                            <EmptyState
                              title={searchTerm ? 'Không tìm thấy học sinh' : 'Lớp chưa có học sinh'}
                              description={
                                searchTerm
                                  ? 'Thử tìm theo tên hoặc email khác.'
                                  : 'Chọn Thêm học sinh để cập nhật danh sách lớp.'
                              }
                            />
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </LedgerTable>

                <TablePagination
                  component="div"
                  count={students.length}
                  page={page}
                  rowsPerPage={size}
                  rowsPerPageOptions={[5, 10, 20, 50]}
                  onPageChange={(_, value) => setPage(value)}
                  onRowsPerPageChange={(event) => {
                    setSize(Number(event.target.value));
                    setPage(0);
                  }}
                />
              </Card>

              {editing && <ClassFormDialog classroom={classroom} onClose={() => setEditing(false)} />}
              {picker && (
                <Dialog
                  open
                  onClose={action.pending ? undefined : () => setPicker(null)}
                  fullWidth
                  maxWidth="sm"
                  aria-labelledby="roster-picker-title"
                >
                  <DialogTitle id="roster-picker-title">
                    {picker === 'TEACHER' ? 'Phân công giáo viên' : 'Thêm học sinh vào lớp'}
                  </DialogTitle>
                  <Box
                    component="form"
                    aria-busy={action.pending}
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!selected) return;
                      void action.run(
                        () =>
                          picker === 'TEACHER'
                            ? adminService.assignTeacher(classId, { teacherId: selected })
                            : adminService.addStudentToClass(classId, selected),
                        () => {
                          setPicker(null);
                          setSelected('');
                        }
                      );
                    }}
                  >
                    <DialogContent>
                      <RequestError error={action.error} />
                      <UserPicker
                        key={picker}
                        role={picker}
                        value={selected}
                        onChange={setSelected}
                        disabled={action.pending}
                        exclude={picker === 'STUDENT' ? classroom.students?.map((student) => student.userId) : []}
                      />
                    </DialogContent>
                    <DialogActions sx={{ p: { xs: 2, sm: 3 }, flexWrap: 'wrap', gap: 1 }}>
                      <Button disabled={action.pending} onClick={() => setPicker(null)}>
                        Hủy
                      </Button>
                      <Button variant="contained" type="submit" disabled={action.pending || !selected}>
                        {action.pending
                          ? 'Đang lưu…'
                          : picker === 'TEACHER'
                            ? 'Xác nhận phân công'
                            : 'Thêm vào lớp'}
                      </Button>
                    </DialogActions>
                  </Box>
                </Dialog>
              )}

              <ConfirmDialog
                open={!!removing}
                title="Xóa học sinh khỏi lớp"
                message={`Xóa ${removing?.displayName || ''} khỏi danh sách lớp ${classroom.name}? Tài khoản học sinh vẫn được giữ lại.`}
                isDestructive
                confirmText="Xóa khỏi lớp"
                loading={action.pending}
                error={action.error}
                onCancel={() => setRemoving(null)}
                onConfirm={() => {
                  if (removing) {
                    void action.run(
                      () => adminService.removeStudentFromClass(classId, removing.userId),
                      () => {
                        setRemoving(null);
                        setPage(0);
                      }
                    );
                  }
                }}
              />
            </>
          )
        )}
      </PageContent>
    </Box>
  );
}
