import React from 'react';
import { Box } from '@mui/material';

export interface FilterBarProps {
  children: React.ReactNode;
}

export const FilterBar: React.FC<FilterBarProps> = ({ children }) => {
  return (
    <Box
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 1.5,
        p: 1.5,
        mb: 2,
        borderRadius: '14px',
        border: '1px solid #E6E8F0',
        bgcolor: '#FFFFFF',
      }}
    >
      {children}
    </Box>
  );
};

export default FilterBar;
