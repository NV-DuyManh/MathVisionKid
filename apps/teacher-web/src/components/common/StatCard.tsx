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
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  loading = false,
  description,
  icon,
  tone = '#ECFDF5',
  color = '#047857',
  path,
  linkText = 'Xem chi tiết',
}) => {
  const content = (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        borderRadius: '14px',
        border: '1px solid #E5E7EB',
        borderBottom: `3px solid ${color}`,
        bgcolor: 'background.paper',
        transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), border-color 180ms ease, box-shadow 180ms ease',
        '& .stat-card-arrow': {
          transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        },
        '&:hover': path
          ? {
              transform: 'translateY(-2px)',
              borderColor: 'primary.main',
              borderBottomColor: color,
              boxShadow: '0 8px 20px -6px rgba(67, 46, 213, 0.14)',
              '& .stat-card-arrow': { transform: 'translateX(3px)' },
            }
          : undefined,
        '@media (prefers-reduced-motion: reduce)': {
          transition: 'none',
          '& .stat-card-arrow': { transition: 'none' },
          '&:hover': path ? { transform: 'none' } : undefined,
        },
      }}
    >
      <CardContent sx={{ p: { xs: 1.75, sm: 2.25 }, '&:last-child': { pb: 1.75 } }}>
        <Box sx={{ display: 'flex', flexDirection: 'row', gap: 1.25,
          justifyContent: 'flex-start', alignItems: 'center', mb: 1.25 }}>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '10px',
              bgcolor: tone,
              color: color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {icon}
          </Box>
          <Typography
            variant="caption"
            sx={{
              fontWeight: 700,
              color: 'text.secondary',
              fontSize: '0.82rem',
            }}
          >
            {title}
          </Typography>
        </Box>

        <Typography
          variant="h3"
          component="div"
          sx={{
            fontWeight: 900,
            color: 'text.primary',
            fontSize: { xs: '1.85rem', sm: '2.1rem' },
            letterSpacing: '-0.03em',
            lineHeight: 1.15,
            my: 0.75,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {loading ? (
            <Skeleton width={70} />
          ) : value !== undefined && value !== null ? (
            typeof value === 'number' ? value.toLocaleString('vi-VN') : value
          ) : (
            '—'
          )}
        </Typography>

        <Typography variant="caption" sx={{ color: '#64748B', fontSize: '0.78rem', display: 'block', lineHeight: 1.4 }}>
          {description}
        </Typography>

        {path && (
          <Box
            sx={{
              mt: 1,
              pt: 1,
              borderTop: 1,
              borderColor: 'divider',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              color: color,
            }}
          >
            <Typography variant="caption" sx={{ fontWeight: 800, fontSize: '0.78rem', color: 'primary.dark' }}>
              {linkText}
            </Typography>
            <ArrowForward className="stat-card-arrow" sx={{ fontSize: 16 }} />
          </Box>
        )}
      </CardContent>
    </Card>
  );

  if (path) {
    return (
      <Box
        component={Link}
        to={path}
        sx={{
          textDecoration: 'none',
          display: 'block',
          height: '100%',
          borderRadius: '12px',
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
