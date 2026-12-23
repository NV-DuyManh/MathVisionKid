import { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  FormControl,
  InputLabel,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Select,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import DoneAllOutlined from '@mui/icons-material/DoneAllOutlined';
import SendOutlined from '@mui/icons-material/SendOutlined';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { Class, NotificationsFeed, TeacherAnnouncementItem } from '../types';
import EmptyState from '../components/common/EmptyState';
import ErrorState from '../components/common/ErrorState';
import PageHeader from '../components/common/PageHeader';
import { PageSkeleton } from '../components/common/PageSkeleton';

export default function NotificationsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'inbox' | 'announcements'>('inbox');
  const [feed, setFeed] = useState<NotificationsFeed | null>(null);
  const [announcements, setAnnouncements] = useState<TeacherAnnouncementItem[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Announcement composer
  const [annClassId, setAnnClassId] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annContent, setAnnContent] = useState('');
  const [sending, setSending] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [notifData, annData, clsData] = await Promise.all([
        AppTeacherService.getNotifications(),
        AppTeacherService.getAnnouncements(),
        AppTeacherService.getClasses({ archived: 'active' }),
      ]);
      setFeed(notifData);
      setAnnouncements(annData);
      setClasses(clsData);
      if (!annClassId && clsData.length > 0) {
        setAnnClassId(clsData[0].id);
      }
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được dữ liệu thông báo.');
    } finally {
      setLoading(false);
    }
  }, [annClassId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleMarkAllRead = async () => {
    setError(null);
    try {
      await AppTeacherService.markAllNotificationsRead();
      void queryClient.invalidateQueries({ queryKey: ['teacher-notifications-badge'] });
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể đánh dấu tất cả là đã đọc.');
    }
  };

  const handleSendAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annClassId || !annTitle.trim() || !annContent.trim()) return;
    setSending(true);
    setNotice(null);
    try {
      await AppTeacherService.createAnnouncement(annClassId, annTitle.trim(), annContent.trim());
      setAnnTitle('');
      setAnnContent('');
      setNotice('Đã gửi thông báo một chiều tới học sinh trong lớp.');
      await loadData();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa gửi được thông báo.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Box>
      <PageHeader
        title="Thông báo & Nhắn tin lớp"
        description="Theo dõi các sự kiện cần xử lý và gửi thông báo học tập một chiều tới từng lớp học."
        actions={
          tab === 'inbox' && (feed?.unreadCount ?? 0) > 0 ? (
            <Button variant="outlined" startIcon={<DoneAllOutlined />} onClick={handleMarkAllRead}>
              Đánh dấu đã đọc hết ({feed?.unreadCount})
            </Button>
          ) : undefined
        }
      />

      {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
      {error && feed && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label={`Hộp thông báo (${feed?.unreadCount ?? 0} chưa đọc)`} value="inbox" />
          <Tab label={`Thông báo gửi lớp (${announcements.length})`} value="announcements" />
        </Tabs>
      </Box>

      {loading && <PageSkeleton />}
      {!loading && error && !feed && <ErrorState message={error} onRetry={loadData} />}

      {!loading && tab === 'inbox' && feed && (
        <Card>
          <CardContent>
            {feed.items.length === 0 ? (
              <EmptyState title="Chưa có thông báo mới" description="Khi học sinh nộp bài trễ, xin vào lớp hoặc hoàn thành quiz, thông báo sẽ hiện tại đây." />
            ) : (
              <List disablePadding>
                {feed.items.map((n) => (
                  <ListItem
                    key={n.notificationId}
                    divider
                    sx={{ bgcolor: n.read ? 'transparent' : '#F8FAFF', borderRadius: '8px', mb: 0.5 }}
                    secondaryAction={
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        {!n.read && (
                          <Button
                            size="small"
                            onClick={async () => {
                              setError(null);
                              try {
                                await AppTeacherService.markNotificationRead(n.notificationId);
                                void queryClient.invalidateQueries({ queryKey: ['teacher-notifications-badge'] });
                                await loadData();
                              } catch (err: any) {
                                setError(err?.response?.data?.error?.message || 'Không thể cập nhật trạng thái đã đọc.');
                              }
                            }}
                          >
                            Đã đọc
                          </Button>
                        )}
                        {n.linkPath && (
                          <Button component={RouterLink} to={n.linkPath} size="small" variant="outlined">
                            Mở
                          </Button>
                        )}
                      </Box>
                    }
                  >
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Typography variant="subtitle2" sx={{ fontWeight: n.read ? 600 : 800 }}>
                            {n.title}
                          </Typography>
                          {!n.read && <Chip size="small" label="Mới" color="primary" />}
                        </Box>
                      }
                      secondary={`${n.body} · ${new Date(n.createdAt).toLocaleString('vi-VN')}`}
                    />
                  </ListItem>
                ))}
              </List>
            )}
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'announcements' && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1.3fr' }, gap: 2.5, alignItems: 'start' }}>
          <Card>
            <CardContent component="form" onSubmit={handleSendAnnouncement} sx={{ display: 'grid', gap: 2 }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Gửi thông báo một chiều tới lớp</Typography>
              <FormControl fullWidth size="small">
                <InputLabel id="ann-class-select">Chọn lớp nhận</InputLabel>
                <Select
                  labelId="ann-class-select"
                  label="Chọn lớp nhận"
                  value={annClassId}
                  onChange={(e) => setAnnClassId(String(e.target.value))}
                >
                  {classes.map((c) => (
                    <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
              <TextField
                size="small"
                label="Tiêu đề"
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
              />
              <TextField
                size="small"
                label="Nội dung dặn dò"
                required
                multiline
                minRows={3}
                value={annContent}
                onChange={(e) => setAnnContent(e.target.value)}
              />
              <Button type="submit" variant="contained" startIcon={<SendOutlined />} disabled={sending || !annClassId || !annTitle.trim() || !annContent.trim()}>
                {sending ? 'Đang gửi…' : 'Gửi thông báo'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ fontWeight: 700, mb: 1.5 }}>Lịch sử thông báo đã gửi</Typography>
              {announcements.length === 0 ? (
                <EmptyState title="Chưa gửi thông báo nào" description="Học sinh xem các thông báo này ở mục Lớp học của tôi." />
              ) : (
                <List disablePadding>
                  {announcements.map((a) => (
                    <ListItem key={a.announcementId} divider alignItems="flex-start">
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{a.title}</Typography>
                            <Chip size="small" label={a.className} variant="outlined" />
                          </Box>
                        }
                        secondary={
                          <>
                            <Typography variant="body2" color="text.primary" sx={{ mt: 0.5 }}>{a.content}</Typography>
                            <Typography variant="caption" color="text.secondary">{new Date(a.createdAt).toLocaleString('vi-VN')}</Typography>
                          </>
                        }
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </CardContent>
          </Card>
        </Box>
      )}
    </Box>
  );
}
