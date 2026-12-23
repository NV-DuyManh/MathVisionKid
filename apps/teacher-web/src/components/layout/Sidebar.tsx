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
import BarChartOutlined from '@mui/icons-material/BarChartOutlined';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import Close from '@mui/icons-material/Close';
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
}

export default function Sidebar({ open, onClose, collapsed, onToggle }: SidebarProps) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const desktop = useMediaQuery(useTheme().breakpoints.up('md'));
  const compact = desktop && collapsed;
  const width = compact ? 72 : 248;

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
      label: 'Giảng dạy',
      items: [
        { path: '/classes', label: 'Lớp học', icon: SchoolOutlined },
        { path: '/students', label: 'Học sinh', icon: GroupsOutlined },
        { path: '/library', label: 'Thư viện bài', icon: MenuBookOutlined },
      ],
    },
    {
      label: 'Giao và chấm',
      items: [
        { path: '/batches', label: 'Duyệt bài', icon: FactCheckOutlined, badgeCount: pendingReview },
        { path: '/assignments', label: 'Giao bài', icon: AssignmentOutlined },
        { path: '/quizzes', label: 'Quiz', icon: QuizOutlined },
      ],
    },
    {
      label: 'Phân tích',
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
    (path === '/batches' && pathname.startsWith('/submissions/'));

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
          bgcolor: '#FFFFFF',
          color: '#171A2E',
          borderRight: '1px solid #E6E8F0',
          boxSizing: 'border-box',
          overflowX: 'hidden',
          transition: 'width 180ms ease',
        },
      }}
    >
      {/* Brand Header (no mascot) */}
      <Box
        sx={{
          mx: 1.5,
          px: compact ? 0 : 1,
          height: 68,
          borderBottom: '1px solid #E6E8F0',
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
          sx={{ width: 34, height: 34, flexShrink: 0 }}
        >
          <rect width="36" height="36" rx="10" fill="#4A2BD0" />
          <path d="M10 12h16M10 18h11M10 24h7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="25" cy="23" r="3" fill="#FFC94A" />
        </Box>
        {!compact && (
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', lineHeight: 1.25, color: '#171A2E' }}>
              MathVision Kids
            </Typography>
            <Typography variant="caption" sx={{ color: '#3B24B8', fontWeight: 600 }}>
              Cổng Giáo viên
            </Typography>
          </Box>
        )}
        {!desktop && (
          <IconButton aria-label="Đóng điều hướng" onClick={onClose} sx={{ color: '#5B6078', ml: 'auto' }}>
            <Close fontSize="small" />
          </IconButton>
        )}
      </Box>

      {/* Navigation Groups */}
      <Box component="nav" aria-label="Điều hướng giáo viên" sx={{ px: compact ? 1 : 1.5, py: 1.25, flex: 1, overflowY: 'auto' }}>
        {groups.map((group, gIdx) => (
          <Box key={group.label ?? `g-${gIdx}`} sx={{ mb: 1.25 }}>
            {group.label && !compact && (
              <Typography
                sx={{
                  px: 1.5,
                  mt: 1,
                  mb: 0.5,
                  color: '#5B6078',
                  fontWeight: 700,
                  fontSize: '0.6875rem',
                  letterSpacing: '0.06em',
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
                      py: 0.85,
                      mb: 0.25,
                      minHeight: 40,
                      justifyContent: compact ? 'center' : 'flex-start',
                      borderRadius: '10px',
                      bgcolor: active ? '#EEEBFD' : 'transparent',
                      color: active ? '#3B24B8' : '#171A2E',
                      '&:hover': {
                        bgcolor: active ? '#EEEBFD' : '#F6F7FB',
                      },
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: compact ? 0 : 32,
                        color: active ? '#3B24B8' : '#5B6078',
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
                                color: active ? '#3B24B8' : '#171A2E',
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
                              bgcolor: '#FFC94A',
                              color: '#171A2E',
                              fontWeight: 700,
                              fontSize: '0.75rem',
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

      {/* Bottom Settings, Reminder & Collapse */}
      <Box sx={{ borderTop: '1px solid #E6E8F0', px: compact ? 1 : 1.5, py: 1.25 }}>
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
                borderRadius: '10px',
                bgcolor: isActive('/settings') ? '#EEEBFD' : 'transparent',
                color: isActive('/settings') ? '#3B24B8' : '#171A2E',
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: compact ? 0 : 32,
                  color: isActive('/settings') ? '#3B24B8' : '#5B6078',
                  justifyContent: 'center',
                }}
              >
                <SettingsOutlined fontSize="small" />
              </ListItemIcon>
              {!compact && (
                <ListItemText
                  primary="Cài đặt tài khoản"
                  slotProps={{
                    primary: {
                      sx: {
                        fontSize: '0.875rem',
                        fontWeight: isActive('/settings') ? 700 : 500,
                        color: isActive('/settings') ? '#3B24B8' : '#171A2E',
                      },
                    },
                  }}
                />
              )}
            </ListItemButton>
          </Box>
        </List>

        {!compact && (
          <Box
            sx={{
              mt: 1,
              p: 1.25,
              borderRadius: '10px',
              bgcolor: '#F6F7FB',
              border: '1px solid #E6E8F0',
            }}
          >
            <Typography variant="caption" sx={{ color: '#5B6078', display: 'block', lineHeight: 1.45 }}>
              Kết quả của hệ thống là phản hồi học tập. Giáo viên chấm cuối cùng.
            </Typography>
          </Box>
        )}

        <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', justifyContent: compact ? 'center' : 'space-between', gap: 1 }}>
          {!compact && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
              <InitialsAvatar name={displayName} size={30} />
              <Typography variant="caption" noWrap sx={{ color: '#171A2E', fontWeight: 600 }}>
                {displayName}
              </Typography>
            </Box>
          )}
          {desktop && (
            <IconButton
              aria-label={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
              onClick={onToggle}
              size="small"
              sx={{ color: '#5B6078' }}
            >
              {compact ? <ChevronRight fontSize="small" /> : <ChevronLeft fontSize="small" />}
            </IconButton>
          )}
        </Box>
      </Box>
    </Drawer>
  );
}
