import { useState } from 'react';
import {
  AppBar,
  Badge,
  Box,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Menu,
  MenuItem,
  Popover,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import NotificationsNoneOutlined from '@mui/icons-material/NotificationsNoneOutlined';
import HomeOutlined from '@mui/icons-material/HomeOutlined';
import Logout from '@mui/icons-material/Logout';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { appConfig } from '../../config/runtime';
import { AppTeacherService } from '../../services/api/ServiceLocator';
import type { Batch, Class, NotificationsFeed } from '../../types';
import { useAuth } from './AuthContext';
import ClassSwitcher from '../common/ClassSwitcher';
import GlobalSearch from '../common/GlobalSearch';
import InitialsAvatar from '../common/InitialsAvatar';

interface TopbarProps {
  onMenuClick: () => void;
  navigationOpen: boolean;
  confirmLogout: () => boolean;
  selectedClassId: string;
  onSelectClassId: (classId: string) => void;
}

export default function Topbar({
  onMenuClick,
  navigationOpen,
  confirmLogout,
  selectedClassId,
  onSelectClassId,
}: TopbarProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const [accountAnchor, setAccountAnchor] = useState<HTMLElement | null>(null);

  const { data: classes = [] } = useQuery<Class[]>({
    queryKey: ['teacher-classes'],
    queryFn: () => AppTeacherService.getClasses(),
    enabled: Boolean(user && !user.mustChangePassword),
    staleTime: 60_000,
  });

  const { data: batches = [] } = useQuery<Batch[]>({
    queryKey: ['teacher-batches'],
    queryFn: () => AppTeacherService.getBatches(),
    enabled: Boolean(user && !user.mustChangePassword),
    staleTime: 45_000,
  });

  const { data: notifFeed } = useQuery<NotificationsFeed>({
    queryKey: ['teacher-notifications-badge'],
    queryFn: () => AppTeacherService.getNotifications(),
    enabled: Boolean(user && !user.mustChangePassword && notifAnchor),
    staleTime: 30_000,
  });

  const safeClasses = Array.isArray(classes) ? classes : [];
  const safeBatches = Array.isArray(batches) ? batches : [];
  const pendingBatches = safeBatches.filter((b) => (b.pendingReviewCount ?? b.reviewRequiredCount ?? 0) > 0);
  const totalPending =
    pendingBatches.reduce((sum, b) => sum + (b.pendingReviewCount ?? b.reviewRequiredCount ?? 0), 0) +
    (notifFeed?.unreadCount ?? 0);

  const displayName = user?.displayName || user?.email || 'Giáo viên';

  return (
    <AppBar
      position="sticky"
      elevation={0}
      sx={{
        bgcolor: '#FFFFFF',
        color: '#171A2E',
        borderBottom: '1px solid #E6E8F0',
        zIndex: (theme) => theme.zIndex.drawer + 1,
      }}
    >
      <Toolbar sx={{ gap: { xs: 1, sm: 1.5 }, px: { xs: 1.5, sm: 3 }, minHeight: '60px !important' }}>
        <IconButton
          aria-label="Mở điều hướng giáo viên"
          aria-controls={navigationOpen ? 'workspace-navigation' : undefined}
          aria-expanded={navigationOpen}
          onClick={onMenuClick}
          sx={{ display: { md: 'none' } }}
        >
          <MenuIcon />
        </IconButton>

        <GlobalSearch classes={safeClasses} batches={safeBatches} />

        <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
          <ClassSwitcher
            classes={safeClasses}
            value={selectedClassId}
            onChange={onSelectClassId}
            disabled={Boolean(user?.mustChangePassword)}
          />
        </Box>

        <Box sx={{ flex: 1 }} />

        <Tooltip title="Thông báo">
          <IconButton
            aria-label="Mở thông báo"
            onClick={(e) => setNotifAnchor(e.currentTarget)}
            sx={{ color: '#5B6078' }}
          >
            <Badge
              badgeContent={totalPending > 0 ? totalPending : 0}
              color="warning"
              invisible={totalPending === 0}
            >
              <NotificationsNoneOutlined fontSize="small" />
            </Badge>
          </IconButton>
        </Tooltip>

        <Popover
          open={Boolean(notifAnchor)}
          anchorEl={notifAnchor}
          onClose={() => setNotifAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { width: 320, borderRadius: '14px', border: '1px solid #E6E8F0', p: 1.5 } } }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700, px: 1, pb: 1 }}>
            Thông báo
          </Typography>
          <Divider />
          {(notifFeed?.items?.length ?? 0) > 0 || pendingBatches.length > 0 ? (
            <List disablePadding sx={{ pt: 0.5 }}>
              {(notifFeed?.items || []).slice(0, 4).map((n) => (
                <ListItemButton
                  key={n.notificationId}
                  onClick={() => {
                    setNotifAnchor(null);
                    navigate(n.linkPath || '/notifications');
                  }}
                >
                  <ListItemText
                    primary={n.title}
                    secondary={n.body}
                    slotProps={{ secondary: { noWrap: true } }}
                  />
                </ListItemButton>
              ))}
              {pendingBatches.slice(0, 3).map((batch) => {
                const bid = batch.batchId || batch.id || '';
                const count = batch.pendingReviewCount ?? batch.reviewRequiredCount ?? 0;
                return (
                  <ListItemButton
                    key={bid}
                    onClick={() => {
                      setNotifAnchor(null);
                      if (bid) navigate(`/batches/${encodeURIComponent(bid)}/review`);
                    }}
                  >
                    <ListItemText
                      primary={`${batch.assignmentTitle || 'Đợt bài'} (${count} bài chờ duyệt)`}
                      secondary={batch.className ? `Lớp ${batch.className}` : undefined}
                    />
                  </ListItemButton>
                );
              })}
              <Divider sx={{ my: 0.5 }} />
              <ListItemButton
                onClick={() => {
                  setNotifAnchor(null);
                  navigate('/notifications');
                }}
              >
                <ListItemText primary="Xem tất cả thông báo" slotProps={{ primary: { sx: { color: '#3B24B8', fontWeight: 700, textAlign: 'center' } } }} />
              </ListItemButton>
            </List>
          ) : (
            <Box sx={{ py: 2, px: 1, textAlign: 'center' }}>
              <Typography variant="body2" sx={{ color: '#5B6078', mb: 1 }}>
                Chưa có thông báo mới.
              </Typography>
              <ListItemButton
                onClick={() => {
                  setNotifAnchor(null);
                  navigate('/notifications');
                }}
              >
                <ListItemText primary="Mở trung tâm thông báo" slotProps={{ primary: { sx: { color: '#3B24B8', fontWeight: 700, textAlign: 'center' } } }} />
              </ListItemButton>
            </Box>
          )}
        </Popover>

        <Tooltip title="Tài khoản giáo viên">
          <Box
            component="button"
            type="button"
            aria-label="Mở menu tài khoản"
            aria-haspopup="menu"
            aria-expanded={Boolean(accountAnchor)}
            onClick={(e) => setAccountAnchor(e.currentTarget)}
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              minHeight: 40,
              px: 1,
              borderRadius: '10px',
              border: '1px solid #E6E8F0',
              bgcolor: '#FFFFFF',
              cursor: 'pointer',
              fontFamily: 'inherit',
              '&:hover': { bgcolor: '#F6F7FB' },
            }}
          >
            <InitialsAvatar name={displayName} size={28} />
            <Typography
              variant="body2"
              noWrap
              sx={{
                display: { xs: 'none', sm: 'block' },
                fontWeight: 600,
                color: '#171A2E',
                maxWidth: { sm: 130, lg: 180 },
              }}
            >
              {displayName}
            </Typography>
          </Box>
        </Tooltip>

        <Menu
          open={Boolean(accountAnchor)}
          anchorEl={accountAnchor}
          onClose={() => setAccountAnchor(null)}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          transformOrigin={{ vertical: 'top', horizontal: 'right' }}
          slotProps={{ paper: { sx: { minWidth: 220, borderRadius: '14px', border: '1px solid #E6E8F0', mt: 0.5 } } }}
        >
          <Box sx={{ px: 2, py: 1.25 }}>
            <Typography variant="subtitle2" noWrap sx={{ color: '#171A2E', fontWeight: 700 }}>
              {displayName}
            </Typography>
            <Typography variant="caption" noWrap sx={{ color: '#5B6078', display: 'block' }}>
              {user?.email || ''}
            </Typography>
          </Box>
          <Divider />
          <MenuItem
            component={RouterLink}
            to="/settings"
            onClick={() => setAccountAnchor(null)}
            sx={{ minHeight: 40, gap: 1.25, fontSize: '0.875rem' }}
          >
            <SettingsOutlined fontSize="small" />
            Cài đặt tài khoản
          </MenuItem>
          <MenuItem
            component="a"
            href={appConfig.portalOrigin}
            onClick={() => setAccountAnchor(null)}
            sx={{ minHeight: 40, gap: 1.25, fontSize: '0.875rem' }}
          >
            <HomeOutlined fontSize="small" />
            Về Cổng chung
          </MenuItem>
          <Divider />
          <MenuItem
            onClick={() => {
              setAccountAnchor(null);
              if (confirmLogout()) void logout();
            }}
            sx={{ minHeight: 40, gap: 1.25, fontSize: '0.875rem', color: '#B42318' }}
          >
            <Logout fontSize="small" />
            Đăng xuất
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
