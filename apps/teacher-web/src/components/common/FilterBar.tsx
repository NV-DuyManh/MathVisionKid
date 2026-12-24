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
        p: 1.75,
        mb: 2,
        borderRadius: '16px',
        border: '1px solid #E6E8F0',
        bgcolor: '#FFFFFF',
        boxShadow: '0 1px 3px rgba(23, 26, 46, 0.04)',
      }}
    >
      {children}
    </Box>
  );
};

export default FilterBar;
