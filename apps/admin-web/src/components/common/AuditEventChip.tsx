import { Chip } from '@mui/material';

export const EVENT_LABELS: Record<string, string> = {
  ADMIN_USER_CREATED: 'Tạo người dùng',
  ADMIN_USER_UPDATED: 'Cập nhật hồ sơ',
  ADMIN_USER_DISABLED: 'Khóa tài khoản',
  ADMIN_USER_ENABLED: 'Mở tài khoản',
  ADMIN_USER_PASSWORD_RESET: 'Đặt lại mật khẩu',
  ADMIN_CLASS_CREATED: 'Tạo lớp học',
  ADMIN_CLASS_UPDATED: 'Cập nhật lớp',
  ADMIN_CLASS_TEACHER_ASSIGNED: 'Phân công giáo viên',
  ADMIN_STUDENT_ADDED_TO_CLASS: 'Thêm học sinh vào lớp',
  ADMIN_STUDENT_REMOVED_FROM_CLASS: 'Xóa học sinh khỏi lớp',
  ADMIN_LESSON_CREATED: 'Tạo bài học',
  ADMIN_LESSON_UPDATED: 'Cập nhật nháp bài học',
  ADMIN_LESSON_PUBLISHED: 'Xuất bản bài học',
  ADMIN_LESSON_HIDDEN: 'Ẩn bài học',
};

const DESTRUCTIVE_EVENTS = new Set([
  'ADMIN_USER_DISABLED',
  'ADMIN_STUDENT_REMOVED_FROM_CLASS',
  'ADMIN_LESSON_HIDDEN',
]);

export function AuditEventChip({ type }: { type: string }) {
  const destructive = DESTRUCTIVE_EVENTS.has(type);
  return (
    <Chip
      size="small"
      label={EVENT_LABELS[type] || type}
      sx={{
        bgcolor: destructive ? '#FFE6EC' : '#EDF0F7',
        color: destructive ? '#8C1939' : '#35405B',
        fontWeight: 700,
        borderRadius: '8px',
        height: 'auto',
        minHeight: 26,
        '& .MuiChip-label': { whiteSpace: 'normal', py: 0.4, px: 1.25 },
      }}
    />
  );
}
