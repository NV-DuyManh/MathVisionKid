import { useContext } from 'react';
import { AppBar, Avatar, Box, Breadcrumbs, IconButton, Link, Toolbar, Tooltip, Typography } from '@mui/material';
import Menu from '@mui/icons-material/Menu';
import Logout from '@mui/icons-material/Logout';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import NavigateNext from '@mui/icons-material/NavigateNext';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { AdminNavigation } from './NavigationContext';

function getInitials(name?: string | null): string {
  if (!name?.trim()) return 'AD';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AdminTopbar({ title }: { title: string }) {
  const { user, logout } = useAuth();
  const navigation = useContext(AdminNavigation);
  const { pathname } = useLocation();
  const parent = pathname.startsWith('/users/')
    ? { path: '/users', name: 'Người dùng' }
    : pathname.startsWith('/classes/')
      ? { path: '/classes', name: 'Lớp học' }
      : pathname.startsWith('/lessons/')
        ? { path: '/lessons', name: 'Bài học' }
        : null;

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: 'rgba(255, 255, 255, 0.88)',
        backdropFilter: 'blur(8px)',
        color: 'text.primary',
        borderBottom: '1px solid #E1E2F5',
      }}
    >
      <Toolbar sx={{ gap: { xs: 0.75, sm: 1.5 }, px: { xs: 1.5, sm: 3, lg: 3.5 }, minHeight: '62px !important', py: 0.75 }}>
        <IconButton
          aria-label="Mở điều hướng quản trị"
          aria-controls="workspace-navigation"
          aria-expanded={navigation.open}
          onClick={navigation.show}
          sx={{ display: { md: 'none' }, color: 'text.secondary' }}
        >
          <Menu />
        </IconButton>

        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
          <HomeOutlined sx={{ fontSize: 18, color: '#4A5273', display: { xs: 'none', sm: 'block' }, flexShrink: 0 }} aria-hidden />
          <Breadcrumbs
            aria-label="Đường dẫn trang"
            separator={<NavigateNext sx={{ fontSize: 16, color: '#8C93B0' }} />}
            sx={{
              '& .MuiTypography-root, & a': { fontSize: '0.875rem' },
              '& ol': { rowGap: 0.25 },
              '& .MuiBreadcrumbs-separator': { mx: 0.5 },
              '& li:nth-of-type(-n+2)': { display: { xs: 'none', sm: 'list-item' } },
            }}
          >
            <Link component={RouterLink} to="/dashboard" underline="hover" sx={{ color: '#4A5273', fontWeight: 500 }}>
              Quản trị
            </Link>
            {parent && (
              <Link component={RouterLink} to={parent.path} underline="hover" sx={{ color: '#4A5273', fontWeight: 500 }}>
                {parent.name}
              </Link>
            )}
            <Typography aria-current="page" sx={{ color: '#111638', fontWeight: 700, overflowWrap: 'anywhere' }}>
              {title}
            </Typography>
          </Breadcrumbs>
        </Box>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
          <Avatar
            aria-hidden
            sx={{
              width: 36,
              height: 36,
              bgcolor: '#E6DFFF',
              color: '#492BC7',
              fontWeight: 800,
              fontSize: '0.8125rem',
            }}
          >
            {getInitials(user?.displayName)}
          </Avatar>
          <Box sx={{ display: { xs: 'none', md: 'block' }, minWidth: 0, maxWidth: 180 }}>
            <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: '#111638', lineHeight: 1.25 }}>
              {user?.displayName || 'Quản trị viên'}
            </Typography>
            <Typography variant="caption" sx={{ color: '#5A6282', display: 'block', lineHeight: 1.2 }}>
              Quản trị viên
            </Typography>
          </Box>
        </Box>

        <Tooltip title="Đăng xuất">
          <IconButton
            aria-label="Đăng xuất"
            onClick={() => { void logout(); }}
            sx={{ color: '#4A5273', '&:hover': { color: 'error.main', bgcolor: 'error.light' } }}
          >
            <Logout fontSize="small" />
          </IconButton>
        </Tooltip>
      </Toolbar>
    </AppBar>
  );
}
