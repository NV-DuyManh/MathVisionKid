import { useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import { useQuery } from '@tanstack/react-query';
import { adminService } from '../../services/api/adminService';
import { useAdminAction } from '../../hooks/useAdminAction';
import { RequestError } from '../common/RequestError';
import type { StudentGradeStatus } from '../../types';

export function StudentGradeManagement({ userId }: { userId: string }) {
  const [editing, setEditing] = useState(false);
  const query = useQuery({ queryKey: ['admin-student-grade', userId], queryFn: () => adminService.getStudentGrade(userId) });
  const status = query.data;
  return <Card component="section" aria-labelledby="student-grade-title" sx={{ mt: 2 }}><CardContent>
    <Typography id="student-grade-title" component="h2" variant="h4">Lớp và lịch sử điều chỉnh</Typography>
    <RequestError error={query.error} retry={() => { void query.refetch(); }} />
    {status && !query.error && <>
      <Typography sx={{ my: 2 }}>Lớp hiện tại: {status.gradeLevel} · Năm học {status.academicYear}</Typography>
      <Button variant="outlined" onClick={() => setEditing(true)}>Sửa lớp khai báo nhầm</Button>
      <Box component="ul" sx={{ pl: 3 }}>
        {status.history.map(change => <Box component="li" key={change.id} sx={{ my: 1 }}>
          <Typography>Lớp {change.fromGrade} → {change.toGrade} · {change.kind === 'PARENT_PROMOTION' ? 'Phụ huynh xác nhận' : 'Quản trị viên sửa'} · {new Date(change.changedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</Typography>
          {change.reason && <Typography variant="body2">Lý do: {change.reason}</Typography>}
          {change.reversedBy && <Typography variant="body2">Đã hoàn tác; lần nâng lớp này không còn tính vào giới hạn.</Typography>}
        </Box>)}
      </Box>
      {!status.history.length && <Typography sx={{ mt: 2 }}>Chưa có thay đổi lớp.</Typography>}
    </>}
    {editing && <CorrectionLoader userId={userId} onClose={() => setEditing(false)} />}
  </CardContent></Card>;
}

function CorrectionLoader({ userId, onClose }: { userId: string; onClose: () => void }) {
  const [snapshot, setSnapshot] = useState<StudentGradeStatus>();
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    void adminService.getStudentGrade(userId, request.signal).then(value => {
      if (!request.signal.aborted) setSnapshot(value);
    }).catch(cause => { if (!request.signal.aborted) setError(cause); });
    return () => request.abort();
  }, [userId, attempt]);
  const reload = () => { setSnapshot(undefined); setError(undefined); setAttempt(value => value + 1); };
  return snapshot
    ? <CorrectionDialog key={snapshot.revision} userId={userId} snapshot={snapshot} onClose={onClose} onReload={reload} />
    : <Dialog open onClose={onClose} aria-labelledby="grade-loading-title"><DialogTitle id="grade-loading-title">Đọc lớp hiện tại</DialogTitle>
      <DialogContent><RequestError error={error} retry={reload} />{!error && 'Đang tải…'}</DialogContent>
      <DialogActions><Button onClick={onClose}>Hủy</Button></DialogActions></Dialog>;
}

function CorrectionDialog({ userId, snapshot, onClose, onReload }: {
  userId: string; snapshot: StudentGradeStatus; onClose: () => void; onReload: () => void;
}) {
  const [grade, setGrade] = useState(snapshot.gradeLevel);
  const [reason, setReason] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [operation] = useState(() => crypto.randomUUID());
  const action = useAdminAction();
  const validReason = reason.trim().length >= 5 && reason.trim().length <= 500;
  const latest = snapshot.history[0];
  const restoresQuota = latest?.kind === 'PARENT_PROMOTION' && latest.fromGrade === grade && !latest.reversedBy;
  return <Dialog open onClose={action.pending ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="grade-correction-title">
    <DialogTitle id="grade-correction-title">Sửa lớp khai báo nhầm</DialogTitle>
    <Box component="form" aria-busy={action.pending} onSubmit={event => {
      event.preventDefault(); setInvalid(true);
      if (!validReason || grade === snapshot.gradeLevel) return;
      void action.run(() => adminService.updateUser(userId, { gradeLevel: grade, gradeRevision: snapshot.revision,
        gradeOperationId: operation, gradeCorrectionReason: reason.trim() }), onClose);
    }}>
      <DialogContent sx={{ display: 'grid', gap: 2 }}>
        <RequestError error={action.error} />
        <Typography>Lớp đã kiểm tra: {snapshot.gradeLevel}. Bài làm, sao, tiến độ và lớp do giáo viên quản lý được giữ nguyên.</Typography>
        <TextField select autoFocus label="Lớp đúng" value={grade} disabled={action.pending} onChange={event => setGrade(Number(event.target.value))}>
          {[1, 2, 3, 4, 5].map(value => <MenuItem key={value} value={value}>Lớp {value}</MenuItem>)}
        </TextField>
        <TextField label="Lý do sửa lớp" required multiline minRows={2} value={reason} disabled={action.pending}
          error={invalid && !validReason} helperText="Nhập từ 5 đến 500 ký tự. Lý do được lưu vào lịch sử."
          slotProps={{ htmlInput: { maxLength: 500 } }} onChange={event => setReason(event.target.value)} />
        {restoresQuota && <Alert severity="info">Đây là hoàn tác lần lên lớp gần nhất. Hệ thống trả lại lượt nâng lớp đã dùng nhầm và giữ cả hai bản ghi lịch sử.</Alert>}
        {invalid && grade === snapshot.gradeLevel && <Alert severity="error">Chọn lớp khác lớp hiện tại.</Alert>}
        {action.error ? <Button disabled={action.pending} onClick={onReload}>Tải lại lớp để kiểm tra</Button> : null}
      </DialogContent>
      <DialogActions sx={{ p: 3 }}><Button disabled={action.pending} onClick={onClose}>Hủy</Button>
        <Button type="submit" variant="contained" disabled={action.pending}>{action.pending ? 'Đang lưu…' : 'Xác nhận sửa lớp'}</Button></DialogActions>
    </Box>
  </Dialog>;
}
