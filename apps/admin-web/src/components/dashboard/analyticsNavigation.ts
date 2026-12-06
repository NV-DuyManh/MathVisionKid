import InsightsOutlined from '@mui/icons-material/InsightsOutlined';
import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import ShieldOutlined from '@mui/icons-material/ShieldOutlined';

export const analyticsNavigation = [
  { path: '/analytics/organization', label: 'Tài khoản và lớp', description: 'Cơ cấu, trạng thái và số bản ghi mới', icon: BarChartOutlined, tone: 'violet' },
  { path: '/analytics/learning', label: 'Phân tích luyện tập', description: 'Lượt nộp Quiz, quay lại luyện và kết quả theo khối', icon: FactCheckOutlined, tone: 'teal' },
  { path: '/usage/analytics', label: 'Giới hạn và sử dụng', description: 'Chế độ phụ huynh và thời gian dùng ứng dụng', icon: ShieldOutlined, tone: 'amber' },
  { path: '/recognition/analytics', label: 'Theo dõi nhận diện', description: 'Phạm vi và chất lượng dữ liệu nhận diện chữ viết', icon: InsightsOutlined, tone: 'blue' },
];
