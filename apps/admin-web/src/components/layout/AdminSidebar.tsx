import {
  Box,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import PeopleOutline from '@mui/icons-material/PeopleAltOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
import { Link, useLocation } from 'react-router-dom';
import { analyticsNavigation, monitoringNavigation } from '../dashboard/analyticsNavigation';

const primaryItem = { path: '/dashboard', label: 'Tổng quan', icon: HomeOutlined };

const groups = [
  {
    label: 'QUẢN LÝ',
    items: [
      { path: '/users', label: 'Người dùng', icon: PeopleOutline },
      { path: '/classes', label: 'Lớp học', icon: SchoolOutlined },
      { path: '/lessons', label: 'Bài học', icon: MenuBookOutlined },
    ],
  },
  {
    label: 'PHÂN TÍCH',
    items: analyticsNavigation,
  },
  {
    label: 'GIÁM SÁT',
    items: monitoringNavigation,
  },
];

interface Props {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggle: () => void;
}

export function AdminSidebar({ open, onClose, collapsed, onToggle }: Props) {
  const { pathname } = useLocation();
  const desktop = useMediaQuery(useTheme().breakpoints.up('md'));
  const compact = desktop && collapsed;
  const width = compact ? 76 : 254;

  const renderNavItem = (path: string, label: string, Icon: typeof HomeOutlined) => {
    const active = pathname === path || pathname.startsWith(path + '/');
    return (
      <ListItem key={path} disablePadding sx={{ mb: 0.4 }}>
        <Tooltip title={compact ? label : ''} placement="right">
          <ListItemButton
            component={Link}
            to={path}
            onClick={onClose}
            selected={active}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            sx={{
              minHeight: 42,
              px: compact ? 1 : 1.5,
              gap: 1.5,
              borderRadius: '10px',
              justifyContent: compact ? 'center' : 'flex-start',
              color: active ? '#FFFFFF !important' : '#E8EBFB !important',
              background: active ? 'linear-gradient(100deg, #7158EF 0%, #5842E5 100%)' : 'transparent',
              boxShadow: active ? '0 4px 14px rgba(88, 66, 229, 0.35)' : 'none',
              '&:hover': {
                textDecoration: 'none',
                color: '#FFFFFF !important',
                background: active
                  ? 'linear-gradient(100deg, #7B63F5 0%, #614BEB 100%)'
                  : 'rgba(255, 255, 255, 0.1)',
              },
              '&.Mui-selected': {
                background: 'linear-gradient(100deg, #7158EF 0%, #5842E5 100%)',
                color: '#FFFFFF !important',
              },
              '&.Mui-selected:hover': {
                background: 'linear-gradient(100deg, #7B63F5 0%, #614BEB 100%)',
              },
              '&.Mui-focusVisible': { outline: '2px solid #A995FF', outlineOffset: 2 },
            }}
          >
            <ListItemIcon sx={{ minWidth: 0, color: 'inherit' }}>
              <Icon sx={{ fontSize: 20 }} aria-hidden />
            </ListItemIcon>
            {!compact && (
              <ListItemText
                primary={label}
                slotProps={{
                  primary: {
                    sx: {
                      fontSize: '0.875rem',
                      fontWeight: active ? 700 : 500,
                      color: active ? '#FFFFFF' : '#E8EBFB',
                      letterSpacing: 0,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    },
                  },
                }}
              />
            )}
          </ListItemButton>
        </Tooltip>
      </ListItem>
    );
  };

  return (
    <Drawer
      variant={desktop ? 'permanent' : 'temporary'}
      open={desktop || open}
      onClose={onClose}
      slotProps={{ paper: { id: 'workspace-navigation', 'aria-label': 'Điều hướng quản trị' } }}
      sx={{
        width: desktop ? width : 0,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width,
          background:
            'radial-gradient(ellipse at 100% 108%, rgba(92, 74, 179, 0.55) 0%, transparent 50%), linear-gradient(155deg, #171D3C 0%, #1F254E 76%)',
          color: '#F9F9FF',
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
          overflowX: 'hidden',
          display: 'flex',
          flexDirection: 'column',
        },
      }}
    >
      <Box
        sx={{
          px: compact ? 1.25 : 2,
          minHeight: 74,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
        }}
      >
        <Box
          component={Link}
          to="/dashboard"
          onClick={onClose}
          aria-label="MathVision Kids, Tổng quan quản trị"
          sx={{
            display: 'flex',
            flex: 1,
            minWidth: 0,
            gap: 1.5,
            py: 0.75,
            borderRadius: 1.5,
            alignItems: 'center',
            justifyContent: compact ? 'center' : 'flex-start',
            color: '#FFFFFF',
            textDecoration: 'none',
            '&:hover': { textDecoration: 'none' },
          }}
        >
          <Box
            aria-hidden
            sx={{
              width: 38,
              height: 38,
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #917AF9 0%, #492BC7 100%)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
              fontSize: '1.35rem',
              fontWeight: 800,
              color: '#FFFFFF',
              boxShadow: '0 4px 12px rgba(73, 43, 199, 0.4)',
            }}
          >
            Σ
          </Box>
          {!compact && (
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontSize: '1rem', fontWeight: 800, lineHeight: 1.2, whiteSpace: 'nowrap', color: '#FFFFFF' }}>
                MathVision Kids
              </Typography>
              <Typography sx={{ fontSize: '0.75rem', color: '#C5C9E8', lineHeight: 1.3 }}>
                Admin Console
              </Typography>
            </Box>
          )}
        </Box>
        {!desktop && (
          <IconButton aria-label="Đóng điều hướng" onClick={onClose} sx={{ color: '#E2E5F8', '&:hover': { bgcolor: 'rgba(255,255,255,0.12)' } }}>
            <Close fontSize="small" />
          </IconButton>
        )}
      </Box>

      <Box component="nav" aria-label="Điều hướng quản trị" sx={{ px: 1.5, pt: 1.75, pb: 1, flex: 1, overflowY: 'auto' }}>
        <List disablePadding aria-label="Tổng quan">
          {renderNavItem(primaryItem.path, primaryItem.label, primaryItem.icon)}
        </List>

        {groups.map((group) => (
          <Box key={group.label} sx={{ mt: 2 }}>
            {!compact ? (
              <Typography
                sx={{
                  display: 'block',
                  px: 1.5,
                  pb: 0.75,
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  color: '#AEB4DA',
                  letterSpacing: '0.06em',
                }}
              >
                {group.label}
              </Typography>
            ) : (
              <Box sx={{ my: 1, borderTop: '1px solid rgba(255,255,255,0.12)' }} />
            )}
            <List disablePadding aria-label={group.label}>
              {group.items.map(({ path, label, icon }) => renderNavItem(path, label, icon))}
            </List>
          </Box>
        ))}
      </Box>

      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderTop: '1px solid rgba(255, 255, 255, 0.1)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: compact ? 'center' : 'space-between',
          gap: 1,
        }}
      >
        {!compact && (
          <Typography sx={{ fontSize: '0.75rem', color: '#AEB4DA', fontWeight: 500 }}>
            MVK Admin
          </Typography>
        )}
        {desktop && (
          <Tooltip title={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}>
            <IconButton
              size="small"
              onClick={onToggle}
              aria-label={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              aria-expanded={!compact}
              aria-controls="workspace-navigation"
              sx={{
                color: '#C5C9E8',
                minWidth: 32,
                minHeight: 32,
                '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.12)', color: '#FFFFFF' },
              }}
            >
              {compact ? <ChevronRight fontSize="small" /> : <ChevronLeft fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}
      </Box>
    </Drawer>
  );
}
