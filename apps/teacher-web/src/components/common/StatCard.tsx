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
  accentColor?: string;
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
  accentColor,
  path,
  linkText = 'Xem chi tiết',
  noData = false,
}) => {
  const showEmptyDash = noData || value === undefined || value === null;
  const displayDesc = showEmptyDash ? 'Chưa có dữ liệu' : description;
  const barColor = accentColor || color;

  const content = (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        borderRadius: '16px',
        border: '1px solid #E6E8F0',
        bgcolor: '#FFFFFF',
        overflow: 'hidden',
        position: 'relative',
        transition: 'border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
        '&:hover': path
          ? {
              borderColor: '#4A2BD0',
              boxShadow: '0 8px 24px -10px rgba(74, 43, 208, 0.22)',
              transform: 'translateY(-1px)',
            }
          : {
              boxShadow: '0 4px 16px -8px rgba(23, 26, 46, 0.12)',
            },
      }}
    >
      <CardContent sx={{ p: { xs: 2, sm: 2.25 }, pb: '16px !important', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
        <Box>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 1.25,
              mb: 1.25,
            }}
          >
            <Typography
              variant="caption"
              sx={{
                fontWeight: 600,
                color: '#5B6078',
                fontSize: '0.8125rem',
                lineHeight: 1.35,
              }}
            >
              {title}
            </Typography>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: '11px',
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
              fontSize: { xs: '1.625rem', sm: '1.875rem' },
              letterSpacing: '-0.025em',
              lineHeight: 1.15,
              my: 0.5,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {loading ? <Skeleton width={56} height={36} /> : showEmptyDash ? '–' : value}
          </Typography>

          <Typography
            variant="caption"
            sx={{
              display: 'block',
              color: '#5B6078',
              lineHeight: 1.45,
              mt: 0.5,
            }}
          >
            {displayDesc}
          </Typography>
        </Box>

        {path && (
          <Box
            sx={{
              mt: 1.5,
              pt: 1.25,
              borderTop: '1px solid #F0F2F7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: '#3B24B8',
              fontSize: '0.8125rem',
              fontWeight: 600,
            }}
          >
            <span>{linkText}</span>
            <ArrowForward sx={{ fontSize: 15 }} aria-hidden="true" />
          </Box>
        )}
      </CardContent>

      {/* Thin bottom accent bar */}
      <Box
        aria-hidden="true"
        sx={{
          height: 3.5,
          width: '100%',
          bgcolor: barColor,
          opacity: showEmptyDash ? 0.45 : 0.9,
        }}
      />
    </Card>
  );

  if (path) {
    return (
      <Link
        to={path}
        style={{
          textDecoration: 'none',
          display: 'block',
          height: '100%',
          borderRadius: '16px',
        }}
      >
        {content}
      </Link>
    );
  }

  return content;
};

export default StatCard;
