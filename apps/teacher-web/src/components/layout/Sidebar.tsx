import {
  Box,
  Chip,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import SchoolOutlined from '@mui/icons-material/SchoolOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import MenuBookOutlined from '@mui/icons-material/MenuBookOutlined';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import QuizOutlined from '@mui/icons-material/QuizOutlined';
import FactCheckRounded from '@mui/icons-material/FactCheckRounded';
import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
import LogoutOutlined from '@mui/icons-material/LogoutOutlined';
import { Link, useLocation } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AppTeacherService } from '../../services/api/ServiceLocator';
import { useAuth } from './AuthContext';
import InitialsAvatar from '../common/InitialsAvatar';

interface NavItem {
  path: string;
  label: string;
  icon: typeof DashboardOutlined;
  badgeCount?: number;
}

interface NavGroup {
  label?: string;
  items: NavItem[];
}

export interface SidebarProps {
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
  onToggle: () => void;
  confirmLogout?: () => boolean;
}

export default function Sidebar({ open, onClose, collapsed, onToggle, confirmLogout }: SidebarProps) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const desktop = useMediaQuery(useTheme().breakpoints.up('md'));
  const compact = desktop && collapsed;
  const width = compact ? 76 : 260;

  const { data: dashboard } = useQuery({
    queryKey: ['teacher-sidebar-counts'],
    queryFn: () => AppTeacherService.getDashboard({ range: 'today' }),
    enabled: Boolean(user && !user.mustChangePassword),
    staleTime: 30_000,
    refetchInterval: 45_000,
  });

  const pendingReview = dashboard?.pendingReview ?? dashboard?.reviewRequired ?? 0;

  const groups: NavGroup[] = [
    {
      items: [{ path: '/dashboard', label: 'Tổng quan', icon: DashboardOutlined }],
    },
    {
      label: 'GIẢNG DẠY',
      items: [
        { path: '/classes', label: 'Lớp học', icon: SchoolOutlined },
        { path: '/students', label: 'Học sinh', icon: GroupsOutlined },
        { path: '/library', label: 'Thư viện bài', icon: MenuBookOutlined },
      ],
    },
    {
      label: 'GIAO VÀ CHẤM',
      items: [
        { path: '/batches', label: 'Duyệt bài', icon: FactCheckOutlined, badgeCount: pendingReview },
        { path: '/assignments', label: 'Giao bài', icon: AssignmentOutlined },
        { path: '/quizzes', label: 'Quiz', icon: QuizOutlined },
        { path: '/assessments', label: 'Kỳ kiểm tra', icon: FactCheckRounded },
      ],
    },
    {
      label: 'PHÂN TÍCH',
      items: [
        { path: '/reports', label: 'Kết quả học tập', icon: BarChartOutlined },
        { path: '/notifications', label: 'Thông báo', icon: NotificationsNoneOutlined },
      ],
    },
  ];

  const displayName = user?.displayName || user?.email || 'Giáo viên';

  const isActive = (path: string) =>
    pathname === path ||
    pathname.startsWith(`${path}/`) ||
    (path === '/batches' && (pathname.startsWith('/submissions/') || pathname === '/review'));

  const handleSidebarLogout = () => {
    if (!confirmLogout || confirmLogout()) {
      void logout();
    }
  };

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
          background: 'linear-gradient(180deg, #221A69 0%, #1A1352 100%)',
          color: '#FFFFFF',
          borderRight: '1px solid rgba(255, 255, 255, 0.08)',
          boxSizing: 'border-box',
          overflowX: 'hidden',
          transition: 'width 180ms ease',
        },
      }}
    >
      {/* Brand Header */}
      <Box
        sx={{
          mx: 1.5,
          px: compact ? 0 : 1,
          height: 68,
          borderBottom: '1px solid rgba(255, 255, 255, 0.12)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: compact ? 'center' : 'flex-start',
          gap: 1.25,
        }}
      >
        <Box
          component="svg"
          viewBox="0 0 36 36"
          aria-hidden="true"
          sx={{ width: 36, height: 36, flexShrink: 0 }}
        >
          <rect width="36" height="36" rx="10" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.22)" />
          <path d="M10 12h16M10 18h11M10 24h7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="25.5" cy="23.5" r="3" fill="#FFC94A" />
        </Box>
        {!compact && (
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.95rem', lineHeight: 1.25, color: '#FFFFFF' }}>
              MathVisionKid
            </Typography>
            <Typography variant="caption" sx={{ color: 'rgba(255, 255, 255, 0.78)', fontWeight: 500 }}>
              Cổng Giáo viên
            </Typography>
          </Box>
        )}
        {!desktop && (
          <IconButton
            aria-label="Đóng điều hướng"
            onClick={onClose}
            sx={{ color: 'rgba(255,255,255,0.85)', ml: 'auto', '&:hover': { bgcolor: 'rgba(255,255,255,0.14)', color: '#FFFFFF' } }}
          >
            <Close fontSize="small" />
          </IconButton>
        )}
        {desktop && !compact && (
          <IconButton
            aria-label="Thu gọn thanh bên"
            onClick={onToggle}
            size="small"
            sx={{ color: 'rgba(255,255,255,0.72)', '&:hover': { bgcolor: 'rgba(255,255,255,0.14)', color: '#FFFFFF' } }}
          >
            <ChevronLeft fontSize="small" />
          </IconButton>
        )}
      </Box>

      {desktop && compact && (
        <Box sx={{ display: 'flex', justifyContent: 'center', pt: 1 }}>
          <IconButton
            aria-label="Mở rộng thanh bên"
            onClick={onToggle}
            size="small"
            sx={{ color: 'rgba(255,255,255,0.8)', '&:hover': { bgcolor: 'rgba(255,255,255,0.14)', color: '#FFFFFF' } }}
          >
            <ChevronRight fontSize="small" />
          </IconButton>
        </Box>
      )}

      {/* Navigation Groups */}
      <Box component="nav" aria-label="Điều hướng giáo viên" sx={{ px: compact ? 1 : 1.5, py: 1.5, flex: 1, overflowY: 'auto' }}>
        {groups.map((group, gIdx) => (
          <Box key={group.label ?? `g-${gIdx}`} sx={{ mb: 1.5 }}>
            {group.label && !compact && (
              <Typography
                sx={{
                  px: 1.5,
                  mt: 0.75,
                  mb: 0.6,
                  color: 'rgba(255, 255, 255, 0.54)',
                  fontWeight: 700,
                  fontSize: '0.6875rem',
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                }}
              >
                {group.label}
              </Typography>
            )}
            <List disablePadding>
              {group.items.map((item) => {
                const active = isActive(item.path);
                const Icon = item.icon;
                const button = (
                  <ListItemButton
                    component={Link}
                    to={item.path}
                    selected={active}
                    aria-label={item.label}
                    onClick={(event) => {
                      const sameTab =
                        event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
                      if (!sameTab) return;
                      onClose();
                    }}
                    aria-current={active ? 'page' : undefined}
                    sx={{
                      px: compact ? 1.25 : 1.5,
                      py: 0.9,
                      mb: 0.35,
                      minHeight: 42,
                      justifyContent: compact ? 'center' : 'flex-start',
                      borderRadius: '11px',
                      color: active ? '#FFFFFF' : 'rgba(255, 255, 255, 0.82)',
                      bgcolor: active ? 'rgba(255, 255, 255, 0.14)' : 'transparent',
                      transition: 'background-color 160ms ease, color 160ms ease',
                      '&.Mui-selected': {
                        bgcolor: 'rgba(255, 255, 255, 0.15)',
                        color: '#FFFFFF',
                      },
                      '&.Mui-selected:hover': {
                        bgcolor: 'rgba(255, 255, 255, 0.2)',
                      },
                      '&:hover': {
                        bgcolor: active ? 'rgba(255, 255, 255, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                        color: '#FFFFFF',
                      },
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: compact ? 0 : 32,
                        color: active ? '#FFC94A' : 'rgba(255, 255, 255, 0.72)',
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
                                fontSize: '0.875rem',
                                fontWeight: active ? 700 : 500,
                                color: active ? '#FFFFFF' : 'rgba(255, 255, 255, 0.86)',
                              },
                            },
                          }}
                        />
                        {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                          <Chip
                            size="small"
                            label={item.badgeCount > 99 ? '99+' : item.badgeCount}
                            aria-label={`${item.badgeCount} bài chờ duyệt`}
                            sx={{
                              height: 22,
                              minWidth: 26,
                              mr: active ? 1 : 0,
                              bgcolor: '#FFC94A',
                              color: '#171A2E',
                              fontWeight: 700,
                              fontSize: '0.75rem',
                            }}
                          />
                        )}
                        {active && (
                          <Box
                            aria-hidden="true"
                            sx={{
                              width: 7,
                              height: 7,
                              borderRadius: '50%',
                              bgcolor: '#FFC94A',
                              flexShrink: 0,
                              ml: 0.75,
                              boxShadow: '0 0 0 3px rgba(255, 201, 74, 0.22)',
                            }}
                          />
                        )}
                      </>
                    )}
                  </ListItemButton>
                );

                return (
                  <Box component="li" key={item.path} sx={{ listStyle: 'none' }}>
                    {compact ? (
                      <Tooltip title={item.label} placement="right">
                        {button}
                      </Tooltip>
                    ) : (
                      button
                    )}
                  </Box>
                );
              })}
            </List>
          </Box>
        ))}
      </Box>

      {/* Bottom Settings, Reminder Card & Account Row */}
      <Box sx={{ borderTop: '1px solid rgba(255, 255, 255, 0.12)', px: compact ? 1 : 1.5, py: 1.5 }}>
        <List disablePadding>
          <Box component="li" sx={{ listStyle: 'none' }}>
            <ListItemButton
              component={Link}
              to="/settings"
              selected={isActive('/settings')}
              onClick={onClose}
              aria-current={isActive('/settings') ? 'page' : undefined}
              sx={{
                px: compact ? 1.25 : 1.5,
                py: 0.85,
                minHeight: 40,
                justifyContent: compact ? 'center' : 'flex-start',
                borderRadius: '11px',
                color: isActive('/settings') ? '#FFFFFF' : 'rgba(255, 255, 255, 0.82)',
                bgcolor: isActive('/settings') ? 'rgba(255, 255, 255, 0.15)' : 'transparent',
                '&.Mui-selected': { bgcolor: 'rgba(255, 255, 255, 0.15)', color: '#FFFFFF' },
                '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.1)', color: '#FFFFFF' },
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: compact ? 0 : 32,
                  color: isActive('/settings') ? '#FFC94A' : 'rgba(255, 255, 255, 0.72)',
                  justifyContent: 'center',
                }}
              >
                <SettingsOutlined fontSize="small" />
              </ListItemIcon>
              {!compact && (
                <>
                  <ListItemText
                    primary="Cài đặt tài khoản"
                    slotProps={{
                      primary: {
                        sx: {
                          fontSize: '0.875rem',
                          fontWeight: isActive('/settings') ? 700 : 500,
                          color: isActive('/settings') ? '#FFFFFF' : 'rgba(255, 255, 255, 0.86)',
                        },
                      },
                    }}
                  />
                  {isActive('/settings') && (
                    <Box
                      aria-hidden="true"
                      sx={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        bgcolor: '#FFC94A',
                        flexShrink: 0,
                        ml: 0.75,
                      }}
                    />
                  )}
                </>
              )}
            </ListItemButton>
          </Box>
        </List>

        {!compact && (
          <Box
            sx={{
              mt: 1.25,
              p: 1.35,
              borderRadius: '12px',
              bgcolor: 'rgba(255, 255, 255, 0.08)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
            }}
          >
            <Typography variant="caption" sx={{ color: 'rgba(255, 255, 255, 0.88)', display: 'block', lineHeight: 1.45 }}>
              Giáo viên chấm cuối: kết quả của hệ thống là phản hồi học tập, thầy cô quyết định.
            </Typography>
          </Box>
        )}

        <Box
          sx={{
            mt: 1.25,
            pt: 1.1,
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: compact ? 'center' : 'space-between',
            gap: 1,
          }}
        >
          {!compact && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
              <InitialsAvatar name={displayName} size={32} />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" noWrap sx={{ color: '#FFFFFF', fontWeight: 700, display: 'block' }}>
                  {displayName}
                </Typography>
                <Typography variant="caption" noWrap sx={{ color: 'rgba(255,255,255,0.68)', fontSize: '0.6875rem', display: 'block' }}>
                  Giáo viên
                </Typography>
              </Box>
            </Box>
          )}
          <Tooltip title="Đăng xuất">
            <IconButton
              aria-label="Đăng xuất tài khoản"
              onClick={handleSidebarLogout}
              size="small"
              sx={{
                color: 'rgba(255, 255, 255, 0.82)',
                '&:hover': { bgcolor: 'rgba(255, 255, 255, 0.14)', color: '#FFC94A' },
              }}
            >
              <LogoutOutlined fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Drawer>
  );
}
