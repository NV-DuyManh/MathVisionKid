import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import CenterFocusWeakOutlined from '@mui/icons-material/CenterFocusWeakOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';

export const analyticsNavigation = [
  {
    path: '/analytics/organization',
    label: 'Tài khoản & lớp học',
    description: 'Cơ cấu, trạng thái và số bản ghi mới',
    icon: BarChartOutlined,
    tone: 'violet',
  },
  {
    path: '/analytics/learning',
    label: 'Hoạt động học tập',
    description: 'Tương tác và kết quả luyện Quiz theo khối',
    icon: SchoolOutlined,
    tone: 'teal',
  },
  {
    path: '/usage/analytics',
    label: 'Sử dụng & phụ huynh',
    description: 'Thời lượng ứng dụng, trò chơi và giới hạn phụ huynh',
    icon: ScheduleOutlined,
    tone: 'amber',
  },
];

export const monitoringNavigation = [
  {
    path: '/recognition/analytics',
    label: 'OCR & xử lý bài làm',
    description: 'Phạm vi và chất lượng dữ liệu nhận diện chữ viết',
    icon: CenterFocusWeakOutlined,
    tone: 'blue',
  },
  {
    path: '/audit',
    label: 'Nhật ký hệ thống',
    description: 'Tra cứu thao tác quản trị và chi tiết từng sự kiện',
    icon: AssignmentOutlined,
    tone: 'slate',
  },
];
