import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import InboxOutlinedIcon from '@mui/icons-material/InboxOutlined';

export interface EmptyStateProps {
  title: string;
  description?: string;
  actionText?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  dashed?: boolean;
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionText,
  onAction,
  icon = <InboxOutlinedIcon sx={{ fontSize: 28, color: '#4A2BD0' }} aria-hidden="true" />,
  dashed = true,
  compact = false,
}) => {
  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        py: compact ? { xs: 2.75, sm: 3.25 } : { xs: 3.5, sm: 4.5 },
        px: 2.5,
        textAlign: 'center',
        ...(dashed
          ? {
              border: '1.5px dashed #CFD5E4',
              borderRadius: '14px',
              bgcolor: '#FAFBFD',
            }
          : {}),
      }}
    >
      <Box
        sx={{
          width: compact ? 48 : 56,
          height: compact ? 48 : 56,
          borderRadius: '14px',
          bgcolor: '#EEEBFD',
          border: '1px solid #DFD9FA',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          mb: 1.5,
        }}
      >
        {icon}
      </Box>
      <Typography
        variant="subtitle1"
        sx={{
          color: '#171A2E',
          fontWeight: 700,
          mb: 0.5,
        }}
      >
        {title}
      </Typography>
      {description && (
        <Typography
          variant="body2"
          sx={{
            color: '#5B6078',
            maxWidth: 420,
            mb: actionText ? 2 : 0,
            lineHeight: 1.55,
          }}
        >
          {description}
        </Typography>
      )}
      {actionText && onAction && (
        <Button variant="outlined" color="primary" size="small" onClick={onAction} sx={{ minHeight: 40, px: 2 }}>
          {actionText}
        </Button>
      )}
    </Box>
  );
};

export default EmptyState;
