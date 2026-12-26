import {
  Box,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
  Typography,
  Avatar,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import QuizOutlined from '@mui/icons-material/QuizOutlined';
import AddCircleOutlineOutlined from '@mui/icons-material/AddCircleOutlineOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import VerifiedUserOutlined from '@mui/icons-material/VerifiedUserOutlined';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { appConfig } from '../../config/runtime';

const items = [
  { path: '/dashboard', label: 'Trang chủ', icon: DashboardOutlined },
  { path: '/classes', label: 'Lớp học', icon: SchoolOutlined, group: 'GIẢNG DẠY' },
  { path: '/assignments', label: 'Thư viện bài', icon: AssignmentOutlined },
  { path: '/batches', label: 'Duyệt bài', icon: FactCheckOutlined, group: 'GIAO VÀ CHẤM' },
  { path: '/assessments', label: 'Kiểm tra & giao có giờ', icon: QuizOutlined },
  { path: '/batches/create', label: 'Tạo đợt chấm mới', icon: AddCircleOutlineOutlined },
  { path: '/settings', label: 'Cài đặt tài khoản', icon: SettingsOutlined, group: 'HỆ THỐNG' },
];

export interface SidebarProps {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ open, onClose, collapsed, onToggle }: SidebarProps) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const desktop = useMediaQuery(useTheme().breakpoints.up('md'));
  const compact = desktop && collapsed;
  const width = compact ? 74 : 242;

  const displayName = user?.firstName
    ? `${user.lastName || ''} ${user.firstName}`.trim()
    : (user?.displayName || user?.email || 'Tài khoản giáo viên');
  const initial = (displayName || 'G').charAt(0).toUpperCase();

  return (
    <Drawer
      id="workspace-navigation"
      variant={desktop ? 'permanent' : 'temporary'}
      open={desktop || open}
      onClose={onClose}
      slotProps={{ paper: { 'aria-label': 'Điều hướng giáo viên' } }}
      sx={{
        width: desktop ? width : 0,
        flexShrink: 0,
        '& .MuiDrawer-paper': {
          width,
          bgcolor: '#1D194D',
          color: '#E2E8F0',
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
          boxSizing: 'border-box',
          overflowX: 'hidden',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          transition: 'width 200ms cubic-bezier(0.16, 1, 0.3, 1)',
          '&::-webkit-scrollbar': { display: 'none', width: 0, height: 0 },
        },
      }}
    >
      {/* Brand Header */}
      <Box
        sx={{
          mx: 1.5,
          px: compact ? 0 : 1,
          height: 72,
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: compact ? 'center' : 'flex-start',
          gap: 1.25,
        }}
      >
        <Box
          sx={{
            width: 38,
            height: 38,
            borderRadius: '11px',
            bgcolor: '#4338CA',
            border: '1px solid rgba(255,255,255,0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            overflow: 'hidden',
          }}
        >
          <Box
            component="img"
            src="/ui/robot-mascot.webp"
            alt={compact ? 'MathVision Kids' : ''}
            width={30}
            height={30}
            sx={{ objectFit: 'contain' }}
          />
        </Box>
        {!compact && (
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 800, fontSize: 15, lineHeight: 1.25, color: '#FFFFFF' }}>
              MathVisionKid
            </Typography>
            <Typography variant="caption" sx={{ color: '#A5B4FC', fontSize: '0.73rem' }}>
              Cổng Giáo viên
            </Typography>
          </Box>
        )}
        {!desktop && (
          <IconButton aria-label="Đóng điều hướng" onClick={onClose} sx={{ color: '#C7D2FE', ml: 'auto' }}>
            <Close fontSize="small" />
          </IconButton>
        )}
      </Box>

      {/* Navigation List */}
      <Box component="nav" aria-label="Điều hướng giáo viên" sx={{ px: compact ? 1 : 1.5, pt: 1.5, flex: 1 }}>
        <List disablePadding>
          {items.map((item) => {
            const active =
              pathname === item.path
              || (item.path !== '/batches' && pathname.startsWith(`${item.path}/`))
              || (item.path === '/batches' && (pathname === '/batches' || (/^\/batches\/[^/]+$/.test(pathname) || pathname.endsWith('/review') || pathname.startsWith('/submissions/'))));
            const Icon = item.icon;
            return (
              <Box component="li" key={item.path} sx={{ listStyle: 'none' }}>
                {item.group && (
                  <Typography
                    sx={{
                      px: 1.5,
                      mt: 2.25,
                      mb: 0.75,
                      fontSize: '0.66rem',
                      fontWeight: 800,
                      letterSpacing: '0.07em',
                      color: '#818CF8',
                      height: compact ? 4 : 'auto',
                    }}
                  >
                    {!compact && item.group}
                  </Typography>
                )}
                <Tooltip title={compact ? item.label : ''} placement="right">
                  <ListItemButton
                    component={Link}
                    to={item.path}
                    onClick={(event) => {
                      const sameTab = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
                      if (!sameTab) return;
                      onClose();
                    }}
                    selected={active}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    sx={{
                      minHeight: 42,
                      px: 1.5,
                      gap: compact ? 0 : 0.75,
                      justifyContent: compact ? 'center' : 'flex-start',
                      mb: 0.5,
                      borderRadius: '10px',
                      '&.Mui-selected': {
                        bgcolor: 'rgba(129, 140, 248, 0.22)',
                        color: '#FFFFFF',
                        '&:hover': { bgcolor: 'rgba(129, 140, 248, 0.28)' },
                      },
                      '&:hover': {
                        bgcolor: active ? 'rgba(129, 140, 248, 0.28)' : 'rgba(255, 255, 255, 0.06)',
                      },
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: compact ? 0 : 30,
                        color: active ? '#FFFFFF' : '#A5B4FC',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon fontSize="small" />
                    </ListItemIcon>
                    {!compact && (
                      <>
                        <ListItemText
                          primary={item.label}
                          slotProps={{
                            primary: {
                              sx: {
                                fontWeight: active ? 700 : 600,
                                fontSize: '0.845rem',
                                color: active ? '#FFFFFF' : '#CBD5E1',
                              },
                            },
                          }}
                        />
                        {active && (
                          <Box
                            aria-hidden
                            sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#FACC15', flexShrink: 0 }}
                          />
                        )}
                      </>
                    )}
                  </ListItemButton>
                </Tooltip>
              </Box>
            );
          })}
        </List>
      </Box>

      {/* Bottom Trust Note & Teacher Profile */}
      <Box sx={{ p: compact ? 1 : 1.5, borderTop: '1px solid rgba(255, 255, 255, 0.08)', mt: 2 }}>
        {!compact && (
          <Box
            sx={{
              p: 1.5,
              mb: 1.25,
              borderRadius: '12px',
              bgcolor: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.5 }}>
              <VerifiedUserOutlined sx={{ fontSize: 16, color: '#FACC15' }} />
              <Typography sx={{ fontWeight: 700, fontSize: '0.76rem', color: '#F8FAFC' }}>
                Giáo viên chấm cuối
              </Typography>
            </Box>
            <Typography sx={{ fontSize: '0.7rem', lineHeight: 1.45, color: '#A5B4FC' }}>
              Kết quả của hệ thống là phản hồi học tập, thầy cô quyết định.
            </Typography>
          </Box>
        )}

        {!compact && (
          <Box
            sx={{
              p: 1,
              mb: 1,
              borderRadius: '12px',
              bgcolor: 'rgba(255, 255, 255, 0.04)',
              display: 'flex',
              alignItems: 'center',
              gap: 1.1,
            }}
          >
            <Avatar
              sx={{
                width: 34,
                height: 34,
                bgcolor: '#FACC15',
                color: '#1D194D',
                fontSize: '0.82rem',
                fontWeight: 900,
              }}
            >
              {initial}
            </Avatar>
            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
              <Typography noWrap sx={{ fontWeight: 700, color: '#FFFFFF', fontSize: '0.8rem' }}>
                {displayName}
              </Typography>
              <Typography variant="caption" sx={{ color: '#A5B4FC', display: 'block', fontSize: '0.7rem' }}>
                Tài khoản giáo viên
              </Typography>
            </Box>
            <Tooltip title="Cài đặt tài khoản">
              <IconButton
                component={Link}
                to="/settings"
                size="small"
                aria-label="Mở cài đặt tài khoản"
                sx={{ color: '#C7D2FE', '&:hover': { color: '#FFFFFF', bgcolor: 'rgba(255,255,255,0.1)' } }}
              >
                <SettingsOutlined fontSize="small" />
              </IconButton>
            </Tooltip>
          </Box>
        )}

        {!compact && (
          <ListItemButton
            component="a"
            href={appConfig.portalOrigin}
            sx={{
              minHeight: 34,
              borderRadius: '10px',
              px: 1.25,
              mb: 0.75,
              '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' },
            }}
          >
            <ListItemIcon sx={{ minWidth: 26, color: '#A5B4FC' }}>
              <HomeOutlined fontSize="small" />
            </ListItemIcon>
            <ListItemText
              primary="Về MathVision Kids"
              slotProps={{
                primary: { sx: { fontSize: '0.78rem', fontWeight: 700, color: '#C7D2FE' } },
              }}
            />
          </ListItemButton>
        )}

        {desktop && (
          <Tooltip title={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}>
            <IconButton
              onClick={onToggle}
              aria-label={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              sx={{
                color: '#C7D2FE',
                width: '100%',
                borderRadius: '10px',
                bgcolor: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.1)',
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
