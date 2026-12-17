import { Box, Chip } from '@mui/material';
import type { LessonStatus } from '../../types';

export function LessonStatusChip({
  status,
  hasDraftChanges = false,
}: {
  status: LessonStatus;
  hasDraftChanges?: boolean;
}) {
  const config =
    status === 'PUBLISHED'
      ? { label: 'Đã xuất bản', bg: '#DFF7E9', fg: '#115739', dot: '#16A34A' }
      : status === 'HIDDEN'
        ? { label: 'Đã ẩn', bg: '#EDF0F7', fg: '#46516B', dot: '#64748B' }
        : { label: 'Bản nháp', bg: '#FEF3C7', fg: '#9A5B13', dot: '#D97706' };

  return (
    <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
      <Chip
        size="small"
        icon={<Box component="span" aria-hidden sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: config.dot, ml: '8px !important' }} />}
        label={config.label}
        sx={{
          height: 26,
          fontSize: '0.78rem',
          bgcolor: config.bg,
          color: config.fg,
          fontWeight: 700,
          borderRadius: '8px',
        }}
      />
      {status === 'PUBLISHED' && hasDraftChanges && (
        <Chip
          size="small"
          label="Có sửa nháp"
          sx={{
            height: 24,
            fontSize: '0.72rem',
            bgcolor: '#FEF3C7',
            color: '#9A5B13',
            fontWeight: 700,
            borderRadius: '7px',
          }}
        />
      )}
    </Box>
  );
}
