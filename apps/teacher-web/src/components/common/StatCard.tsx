import React from 'react';
import { Card, CardContent, Box, Typography, Skeleton } from '@mui/material';
import ArrowForward from '@mui/icons-material/ArrowForward';
import { Link } from 'react-router-dom';

export interface StatCardProps {
  title: string;
  value: string | number | undefined | null;
  loading?: boolean;
  description: string;
  icon: React.ReactNode;
  tone?: string;
  color?: string;
  path?: string;
  linkText?: string;
  noData?: boolean;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  loading = false,
  description,
  icon,
  tone = '#EEEBFD',
  color = '#3B24B8',
  path,
  linkText = 'Xem chi tiết',
  noData = false,
}) => {
  const showEmptyDash = noData || value === undefined || value === null;
  const displayDesc = showEmptyDash ? 'Chưa có dữ liệu' : description;

  const content = (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        borderRadius: '14px',
        border: '1px solid #E6E8F0',
        bgcolor: '#FFFFFF',
        '&:hover': path
          ? {
              borderColor: '#4A2BD0',
            }
          : undefined,
      }}
    >
      <CardContent sx={{ p: { xs: 1.75, sm: 2.25 }, '&:last-child': { pb: 2 } }}>
        <Box
          sx={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
            mb: 1,
          }}
        >
          <Typography
            variant="caption"
            sx={{
              fontWeight: 600,
              color: '#5B6078',
              fontSize: '0.8125rem',
            }}
          >
            {title}
          </Typography>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '10px',
              bgcolor: tone,
              color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </Box>
        </Box>

        <Typography
          variant="h3"
          component="div"
          sx={{
            fontWeight: 700,
            color: showEmptyDash ? '#5B6078' : '#171A2E',
            fontSize: { xs: '1.5rem', sm: '1.75rem' },
            letterSpacing: '-0.02em',
            lineHeight: 1.2,
            my: 0.5,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {loading ? (
            <Skeleton width={64} />
          ) : !showEmptyDash ? (
            typeof value === 'number' ? value.toLocaleString('vi-VN') : value
          ) : (
            '–'
          )}
        </Typography>

        <Typography variant="caption" sx={{ color: '#5B6078', fontSize: '0.75rem', display: 'block', lineHeight: 1.4 }}>
          {displayDesc}
        </Typography>

        {path && !showEmptyDash && (
          <Box
            sx={{
              mt: 1.25,
              pt: 1,
              borderTop: '1px solid #E6E8F0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: '#3B24B8',
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 600, fontSize: '0.75rem', color: '#3B24B8' }}>
              {linkText}
            </Typography>
            <ArrowForward sx={{ fontSize: 15 }} aria-hidden="true" />
          </Box>
        )}
      </CardContent>
    </Card>
  );

  if (path && !showEmptyDash) {
    return (
      <Box
        component={Link}
        to={path}
        sx={{
          textDecoration: 'none',
          display: 'block',
          height: '100%',
          borderRadius: '14px',
          '&:hover': { textDecoration: 'none' },
        }}
      >
        {content}
      </Box>
    );
  }

  return content;
};

export default StatCard;
