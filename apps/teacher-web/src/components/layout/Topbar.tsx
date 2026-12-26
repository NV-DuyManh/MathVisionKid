import { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Avatar,
  Box,
  Breadcrumbs,
  Link,
  IconButton,
  Tooltip,
  InputBase,
  Button,
  Menu,
  MenuItem,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import SearchOutlined from '@mui/icons-material/SearchOutlined';
import KeyboardArrowDownOutlined from '@mui/icons-material/KeyboardArrowDownOutlined';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import HelpOutlineOutlined from '@mui/icons-material/HelpOutlineOutlined';
import Logout from '@mui/icons-material/Logout';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import { useLocation, Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { appConfig } from '../../config/runtime';
import { AppTeacherService } from '../../services/api/ServiceLocator';
import { useAuth } from './AuthContext';

const routes = [
  { pattern: /^\/classes\/[^/]+/, title: 'Chi tiết lớp học', parent: { name: 'Lớp học', path: '/classes' } },
  { pattern: /^\/classes/, title: 'Lớp học' },
  { pattern: /^\/assignments\/create/, title: 'Tạo bài tập', parent: { name: 'Bài tập', path: '/assignments' } },
  { pattern: /^\/assignments/, title: 'Thư viện bài' },
  { pattern: /^\/assessments\/create/, title: 'Tạo kỳ kiểm tra', parent: { name: 'Kiểm tra & giao có giờ', path: '/assessments' } },
  { pattern: /^\/assessments\/[^/]+\/submissions\/[^/]+/, title: 'Chấm & khoanh lỗi', parent: { name: 'Kiểm tra & giao có giờ', path: '/assessments' } },
  { pattern: /^\/assessments\/[^/]+/, title: 'Chi tiết kỳ kiểm tra', parent: { name: 'Kiểm tra & giao có giờ', path: '/assessments' } },
  { pattern: /^\/assessments/, title: 'Kiểm tra & giao có giờ' },
  { pattern: /^\/batches\/create/, title: 'Tải ảnh bài làm', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/batches\/[^/]+\/review/, title: 'Hàng đợi duyệt', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/batches\/[^/]+/, title: 'Chi tiết đợt chấm', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/batches/, title: 'Đợt chấm bài' },
  { pattern: /^\/submissions\/[^/]+/, title: 'Đánh giá bài làm', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/settings/, title: 'Cài đặt tài khoản' },
];

interface TopbarProps {
  onMenuClick: () => void;
  navigationOpen: boolean;
  confirmLogout: () => boolean;
}

export default function Topbar({ onMenuClick, navigationOpen, confirmLogout }: TopbarProps) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const route = routes.find((item) => item.pattern.test(pathname));
  const [searchText, setSearchText] = useState('');
  const [classAnchor, setClassAnchor] = useState<HTMLElement | null>(null);

  const { data: classes = [] } = useQuery({
    queryKey: ['teacher-classes'],
    queryFn: () => AppTeacherService.getClasses(),
    retry: false,
  });

  const displayName = user?.firstName
    ? `${user.lastName || ''} ${user.firstName}`.trim()
    : (user?.displayName || user?.email || 'Giáo viên');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    navigate(q ? `/batches?q=${encodeURIComponent(q)}` : '/batches');
  };

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: '#FFFFFF',
        color: '#17163B',
        borderBottom: '1px solid #E5E7EB',
        zIndex: (theme) => theme.zIndex.drawer + 1,
      }}
    >
      <Toolbar sx={{ gap: { xs: 0.75, sm: 1.5 }, px: { xs: 1.5, sm: 3, lg: 4 }, minHeight: '62px !important' }}>
        <IconButton
          aria-label="Mở điều hướng giáo viên"
          aria-controls={navigationOpen ? 'workspace-navigation' : undefined}
          aria-expanded={navigationOpen}
          onClick={onMenuClick}
          sx={{ display: { md: 'none' } }}
        >
          <MenuIcon />
        </IconButton>

        {/* Global search pill matching layout */}
        <Box
          component="form"
          onSubmit={handleSearchSubmit}
          sx={{
            flex: '0 1 320px',
            display: { xs: 'none', md: 'flex' },
            alignItems: 'center',
            gap: 1,
            bgcolor: '#F8FAFC',
            border: '1px solid #E5E7EB',
            borderRadius: '12px',
            px: 1.5,
            py: 0.45,
            '&:focus-within': { borderColor: 'primary.main', bgcolor: '#FFFFFF' },
          }}
        >
          <SearchOutlined sx={{ fontSize: 18, color: '#94A3B8' }} />
          <InputBase
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Tìm học sinh, lớp, bài làm..."
            inputProps={{ 'aria-label': 'Tìm học sinh, lớp, bài làm' }}
            sx={{ flex: 1, fontSize: '0.84rem', color: '#17163B' }}
          />
          <Typography
            variant="caption"
            sx={{
              display: { xs: 'none', md: 'inline-block' },
              px: 0.75,
              py: 0.15,
              borderRadius: '6px',
              bgcolor: '#FFFFFF',
              border: '1px solid #E5E7EB',
              color: '#64748B',
              fontWeight: 700,
              fontSize: '0.7rem',
            }}
          >
            Ctrl K
          </Typography>
        </Box>

        {/* Preserve semantic breadcrumbs for navigation tests at all breakpoints */}
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-start', pl: { xs: 0, md: 1 } }}>
          <Breadcrumbs
            aria-label="Đường dẫn trang"
            sx={{
              '& .MuiBreadcrumbs-li': { minWidth: 0, overflowWrap: 'anywhere' },
              '& .MuiBreadcrumbs-separator': { mx: { xs: 0.5, sm: 0.75 } },
              ...(route && {
                '& .MuiBreadcrumbs-ol > li:nth-of-type(-n+2)': { display: { xs: 'none', sm: 'list-item' } },
              }),
            }}
          >
            {route && (
              <Link component={RouterLink} to="/dashboard" underline="hover" color="text.secondary" variant="body2">
                Tổng quan
              </Link>
            )}
            {route?.parent && (
              <Link component={RouterLink} to={route.parent.path} underline="hover" color="text.secondary" variant="body2">
                {route.parent.name}
              </Link>
            )}
            <Typography variant="body2" aria-current="page" sx={{ color: 'text.primary', fontWeight: 700 }}>
              {route?.title ?? 'Tổng quan'}
            </Typography>
          </Breadcrumbs>
        </Box>

        {/* Quick Class Switcher Pill */}
        <Button
          size="small"
          variant="outlined"
          endIcon={<KeyboardArrowDownOutlined />}
          onClick={(e) => setClassAnchor(e.currentTarget)}
          sx={{
            display: { xs: 'none', sm: 'inline-flex' },
            borderRadius: '10px',
            borderColor: '#E5E7EB',
            color: '#17163B',
            fontWeight: 700,
            px: 1.5,
            minHeight: 36,
          }}
        >
          Chọn lớp
        </Button>
        <Menu anchorEl={classAnchor} open={Boolean(classAnchor)} onClose={() => setClassAnchor(null)}>
          <MenuItem onClick={() => { setClassAnchor(null); navigate('/classes'); }}>Tất cả lớp học</MenuItem>
          {classes.map((c) => (
            <MenuItem
              key={c.id || c.classId}
              onClick={() => {
                setClassAnchor(null);
                navigate(`/classes/${encodeURIComponent(c.id || c.classId || '')}`);
              }}
            >
              {c.name} ({c.studentCount || 0} HS)
            </MenuItem>
          ))}
        </Menu>

        <Tooltip title="Thông báo & hàng đợi">
          <IconButton aria-label="Hàng đợi duyệt bài" onClick={() => navigate('/batches')}>
            <NotificationsNoneOutlined fontSize="small" />
          </IconButton>
        </Tooltip>

        <Tooltip title="Kiểm tra & giao có giờ">
          <IconButton aria-label="Kiểm tra và giao bài" onClick={() => navigate('/assessments')}>
            <HelpOutlineOutlined fontSize="small" />
          </IconButton>
        </Tooltip>

        <Box sx={{ display: { xs: 'none', xl: 'flex' }, alignItems: 'center', gap: 1, minWidth: 0 }}>
          <Avatar aria-hidden sx={{ width: 30, height: 30, bgcolor: '#EDE9FE', color: '#432ED5', fontSize: 13, fontWeight: 800 }}>
            {displayName.charAt(0).toUpperCase()}
          </Avatar>
        </Box>

        <Tooltip title="Về trang chủ MathVision Kids">
          <IconButton component="a" href={appConfig.portalOrigin} aria-label="Về trang chủ">
            <HomeOutlined fontSize="small" />
          </IconButton>
        </Tooltip>

        <Tooltip title="Đăng xuất">
          <IconButton
            aria-label="Đăng xuất"
            onClick={() => { if (confirmLogout()) void logout(); }}
            sx={{ '&:hover': { color: 'error.dark', bgcolor: 'error.light' } }}
          >
            <Logout fontSize="small" />
          </IconButton>
        </Tooltip>
      </Toolbar>
    </AppBar>
  );
}
