import React from 'react';
import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import type { DashboardRange } from '../../types';

export interface DateRangeSegmentProps {
  value: DashboardRange;
  onChange: (range: DashboardRange) => void;
}

const OPTIONS: { value: DashboardRange; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: '7d', label: '7 ngày' },
  { value: '30d', label: '30 ngày' },
];

export const DateRangeSegment: React.FC<DateRangeSegmentProps> = ({ value, onChange }) => {
  return (
    <ToggleButtonGroup
      exclusive
      value={value}
      onChange={(_e, next) => {
        if (next) onChange(next as DashboardRange);
      }}
      aria-label="Khoảng thời gian thống kê"
      size="small"
      sx={{
        bgcolor: '#FFFFFF',
        border: '1px solid #E6E8F0',
        borderRadius: '10px',
        p: '3px',
        gap: '3px',
        '& .MuiToggleButtonGroup-grouped': {
          border: 0,
          borderRadius: '8px !important',
          minHeight: 34,
          px: 1.5,
          fontSize: '0.8125rem',
          fontWeight: 600,
          color: '#5B6078',
          textTransform: 'none',
          whiteSpace: 'nowrap',
          '&.Mui-selected': {
            bgcolor: '#EEEBFD',
            color: '#3B24B8',
            fontWeight: 700,
            '&:hover': { bgcolor: '#E3DEFC' },
          },
        },
      }}
    >
      {OPTIONS.map((opt) => (
        <ToggleButton key={opt.value} value={opt.value}>
          {opt.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
};

export default DateRangeSegment;
