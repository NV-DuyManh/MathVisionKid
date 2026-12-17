import React from 'react';
import { Box, Chip } from '@mui/material';

interface StatusChipProps {
  active: boolean;
  size?: 'small' | 'medium';
}

export const StatusChip: React.FC<StatusChipProps> = ({ active, size = 'small' }) => {
  if (active) {
    return (
      <Chip
        icon={<Box component="span" aria-hidden sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: '#16A34A', ml: '8px !important' }} />}
        label="Hoạt động"
        size={size}
        sx={{
          height: 26,
          fontSize: '0.78rem',
          bgcolor: '#DFF7E9',
          color: '#115739',
          fontWeight: 700,
          borderRadius: '8px',
        }}
      />
    );
  }

  return (
    <Chip
      icon={<Box component="span" aria-hidden sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: '#E11D48', ml: '8px !important' }} />}
      label="Đã khóa"
      size={size}
      sx={{
        height: 26,
        fontSize: '0.78rem',
        bgcolor: '#FFE6EC',
        color: '#8C1939',
        fontWeight: 700,
        borderRadius: '8px',
      }}
    />
  );
};
