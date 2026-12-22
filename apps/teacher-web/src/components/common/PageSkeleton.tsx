import React from 'react';
import { Box, Grid, Skeleton } from '@mui/material';

export const PageSkeleton: React.FC = () => (
  <Box role="status" aria-label="Đang tải dữ liệu trang" aria-busy="true">
    <Skeleton variant="text" width={240} height={32} sx={{ mb: 0.75, maxWidth: '100%' }} />
    <Skeleton variant="text" width={340} height={20} sx={{ mb: 3, maxWidth: '100%' }} />
    <Grid container spacing={2} sx={{ mb: 3 }}>
      {[1, 2, 3, 4].map((idx) => (
        <Grid size={{ xs: 12, sm: 6, lg: 3 }} key={idx}>
          <Skeleton variant="rectangular" height={124} sx={{ borderRadius: '14px' }} />
        </Grid>
      ))}
    </Grid>
    <Skeleton variant="rectangular" height={240} sx={{ borderRadius: '14px', mb: 2.5 }} />
    <Skeleton variant="rectangular" height={180} sx={{ borderRadius: '14px' }} />
  </Box>
);

export default PageSkeleton;
