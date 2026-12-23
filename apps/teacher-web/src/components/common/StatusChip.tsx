import React from 'react';
import { Chip, type ChipProps } from '@mui/material';
import {
  CheckCircle,
  Warning,
  HourglassEmpty,
  ErrorOutlined,
  AutoAwesome,
  Edit,
  PendingActions,
  Crop,
  ImageNotSupported,
  Sync,
  HelpOutlined,
} from '@mui/icons-material';

interface StatusConfig {
  label: string;
  color: 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning';
  icon: React.ReactElement;
  bgColor?: string;
  textColor?: string;
  borderColor?: string;
}

const STATUS_MAP: Record<string, StatusConfig> = {
  // Submission Statuses
  CREATED: {
    label: 'Mới tạo',
    color: 'default',
    icon: <HourglassEmpty sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  },
  IMAGE_UPLOADED: {
    label: 'Đã tải ảnh',
    color: 'info',
    icon: <HourglassEmpty sx={{ fontSize: '14px !important' }} />,
    bgColor: '#EFF6FF',
    textColor: '#2563EB',
    borderColor: '#BFDBFE',
  },
  PROCESSING: {
    label: 'Đang xử lý',
    color: 'info',
    icon: <Sync sx={{ fontSize: '14px !important', animation: 'spin 2s linear infinite' }} />,
    bgColor: '#EFF6FF',
    textColor: '#2563EB',
    borderColor: '#BFDBFE',
  },
  PROPOSED_GRADE: {
    label: 'AI đề xuất',
    color: 'primary',
    icon: <AutoAwesome sx={{ fontSize: '14px !important' }} />,
    bgColor: '#EEEBFD',
    textColor: '#3B24B8',
    borderColor: '#D4CCF8',
  },
  REVIEW_REQUIRED: {
    label: 'Cần xem lại',
    color: 'error',
    icon: <Warning sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FDE7E4',
    textColor: '#B42318',
    borderColor: '#F3C4BF',
  },
  NEEDS_CONFIRMATION: {
    label: 'Cần xác nhận',
    color: 'warning',
    icon: <HelpOutlined sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FFF1C7',
    textColor: '#8A5A00',
    borderColor: '#F3D88B',
  },
  NEEDS_RETAKE: {
    label: 'Cần chụp lại',
    color: 'warning',
    icon: <ImageNotSupported sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FFF1C7',
    textColor: '#8A5A00',
    borderColor: '#F3D88B',
  },
  CROP_REQUIRED: {
    label: 'Cần cắt vùng bài',
    color: 'warning',
    icon: <Crop sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FFF1C7',
    textColor: '#8A5A00',
    borderColor: '#F3D88B',
  },
  FEEDBACK_READY: {
    label: 'Có phản hồi',
    color: 'info',
    icon: <PendingActions sx={{ fontSize: '14px !important' }} />,
    bgColor: '#E7F1FB',
    textColor: '#1971C2',
    borderColor: '#BFD8F5',
  },
  OUT_OF_SCOPE: {
    label: 'Ngoài phạm vi',
    color: 'default',
    icon: <HelpOutlined sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F6F7FB',
    textColor: '#5B6078',
    borderColor: '#E6E8F0',
  },
  TEACHER_APPROVED: {
    label: 'Giáo viên đã duyệt',
    color: 'success',
    icon: <CheckCircle sx={{ fontSize: '14px !important' }} />,
    bgColor: '#E7F6EF',
    textColor: '#0B7A55',
    borderColor: '#BDE5D4',
  },
  TEACHER_OVERRIDDEN: {
    label: 'Giáo viên đã điều chỉnh',
    color: 'info',
    icon: <Edit sx={{ fontSize: '14px !important' }} />,
    bgColor: '#E7F1FB',
    textColor: '#1971C2',
    borderColor: '#BFD8F5',
  },
  FAILED: {
    label: 'Lỗi xử lý',
    color: 'error',
    icon: <ErrorOutlined sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FDE7E4',
    textColor: '#B42318',
    borderColor: '#F3C4BF',
  },

  // Batch Statuses
  UPLOADING: {
    label: 'Đang tải lên',
    color: 'info',
    icon: <Sync sx={{ fontSize: '14px !important' }} />,
    bgColor: '#EFF6FF',
    textColor: '#2563EB',
    borderColor: '#BFDBFE',
  },
  QUEUED: {
    label: 'Chờ xử lý',
    color: 'default',
    icon: <HourglassEmpty sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  },
  COMPLETED: {
    label: 'Hoàn thành',
    color: 'success',
    icon: <CheckCircle sx={{ fontSize: '14px !important' }} />,
    bgColor: '#E7F6EF',
    textColor: '#0B7A55',
    borderColor: '#BDE5D4',
  },
  PARTIAL: {
    label: 'Hoàn thành một phần',
    color: 'warning',
    icon: <Warning sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FFF1C7',
    textColor: '#8A5A00',
    borderColor: '#F3D88B',
  },

  // Assignment Statuses
  ACTIVE: {
    label: 'Đang mở',
    color: 'success',
    icon: <CheckCircle sx={{ fontSize: '14px !important' }} />,
    bgColor: '#E7F6EF',
    textColor: '#0B7A55',
    borderColor: '#BDE5D4',
  },
  OPEN: {
    label: 'Đang mở',
    color: 'success',
    icon: <CheckCircle sx={{ fontSize: '14px !important' }} />,
    bgColor: '#E7F6EF',
    textColor: '#0B7A55',
    borderColor: '#BDE5D4',
  },
  DRAFT: {
    label: 'Bản nháp',
    color: 'default',
    icon: <Edit sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  },
  OVERDUE: {
    label: 'Quá hạn',
    color: 'error',
    icon: <Warning sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FDE7E4',
    textColor: '#B42318',
    borderColor: '#F3C4BF',
  },
  CLOSED: {
    label: 'Đã đóng',
    color: 'default',
    icon: <HourglassEmpty sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  },
  PENDING: {
    label: 'Chờ duyệt',
    color: 'warning',
    icon: <HourglassEmpty sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FFF1C7',
    textColor: '#8A5A00',
    borderColor: '#F3D88B',
  },
  APPROVED: {
    label: 'Đã duyệt',
    color: 'success',
    icon: <CheckCircle sx={{ fontSize: '14px !important' }} />,
    bgColor: '#E7F6EF',
    textColor: '#0B7A55',
    borderColor: '#BDE5D4',
  },
  REJECTED: {
    label: 'Đã từ chối',
    color: 'error',
    icon: <ErrorOutlined sx={{ fontSize: '14px !important' }} />,
    bgColor: '#FDE7E4',
    textColor: '#B42318',
    borderColor: '#F3C4BF',
  },
  NOT_SUBMITTED: {
    label: 'Chưa nộp',
    color: 'default',
    icon: <HourglassEmpty sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F6F7FB',
    textColor: '#5B6078',
    borderColor: '#E6E8F0',
  },
  ARCHIVED: {
    label: 'Đã lưu trữ',
    color: 'default',
    icon: <HourglassEmpty sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  },
};

interface StatusChipProps extends Omit<ChipProps, 'color'> {
  status: string;
}

export const StatusChip: React.FC<StatusChipProps> = ({ status, sx, ...props }) => {
  const config = STATUS_MAP[status] || {
    label: status,
    color: 'default' as const,
    icon: <HelpOutlined sx={{ fontSize: '14px !important' }} />,
    bgColor: '#F1F5F9',
    textColor: '#475569',
    borderColor: '#CBD5E1',
  };

  return (
    <Chip
      size="small"
      icon={config.icon}
      label={config.label}
      sx={{
        height: 24,
        fontSize: '0.72rem',
        fontWeight: 800,
        letterSpacing: '0.01em',
        borderRadius: 1.5,
        backgroundColor: config.bgColor,
        color: config.textColor,
        border: `1px solid ${config.borderColor}`,
        '& .MuiChip-icon': {
          color: 'inherit',
          marginLeft: '6px',
        },
        '& .MuiChip-label': {
          paddingLeft: '6px',
          paddingRight: '8px',
        },
        ...sx,
      }}
      {...props}
    />
  );
};

export default StatusChip;
