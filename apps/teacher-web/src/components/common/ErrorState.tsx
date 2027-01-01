import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { ErrorOutlined } from '@mui/icons-material';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Chưa tải được dữ liệu',
  message,
  onRetry,
  retryLabel = 'Thử lại',
}) => {
  return (
    <Box
      role="alert"
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        p: { xs: 3, sm: 4 },
        textAlign: 'center',
        borderRadius: '16px',
        border: '1px solid #F3C4BF',
        bgcolor: '#FDE7E4',
        boxShadow: '0 1px 3px rgba(180, 35, 24, 0.06)',
      }}
    >
      <ErrorOutlined sx={{ fontSize: 32, color: '#B42318', mb: 1 }} aria-hidden="true" />
      <Typography variant="subtitle1" sx={{ color: '#171A2E', fontWeight: 700, mb: 0.5 }}>
        {title}
      </Typography>
      <Typography variant="body2" sx={{ color: '#5B6078', maxWidth: 440, mb: onRetry ? 2 : 0 }}>
        {message}
      </Typography>
      {onRetry && (
        <Button variant="outlined" color="error" onClick={onRetry} sx={{ bgcolor: '#FFFFFF' }}>
          {retryLabel}
        </Button>
      )}
    </Box>
  );
};

export default ErrorState;
