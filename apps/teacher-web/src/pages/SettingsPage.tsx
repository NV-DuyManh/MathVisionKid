import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useAuth } from '../components/layout/AuthContext';
import { AppTeacherService } from '../services/api/ServiceLocator';
import type { NotificationPreferences, TeacherSessionItem } from '../types';
import PageHeader from '../components/common/PageHeader';

export default function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const [tab, setTab] = useState<'profile' | 'notifications' | 'sessions'>('profile');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [sessions, setSessions] = useState<TeacherSessionItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDisplayName(user?.displayName || '');
  }, [user?.displayName]);

  const loadPreferences = useCallback(async () => {
    setError(null);
    try {
      const prefData = await AppTeacherService.getNotificationPreferences();
      setPrefs(prefData);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được tùy chọn thông báo.');
    }
  }, []);

  const loadSessions = useCallback(async () => {
    setError(null);
    try {
      const sessionData = await AppTeacherService.getSessions();
      setSessions(sessionData);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa tải được danh sách phiên đăng nhập.');
    }
  }, []);

  useEffect(() => {
    if (tab === 'notifications') void loadPreferences();
    else if (tab === 'sessions') void loadSessions();
  }, [loadPreferences, loadSessions, tab]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await AppTeacherService.updateMe(displayName.trim());
      await refreshUser();
      setMessage('Đã cập nhật tên hiển thị.');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa cập nhật được hồ sơ.');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    if (!currentPassword || newPassword.length < 6) {
      setError('Mật khẩu mới cần ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    setBusy(true);
    try {
      await AppTeacherService.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Đã cập nhật mật khẩu thành công.');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể đổi mật khẩu lúc này.');
    } finally {
      setBusy(false);
    }
  };

  const togglePref = async (key: keyof NotificationPreferences, value: boolean) => {
    if (!prefs) return;
    const optimistic = { ...prefs, [key]: value };
    setPrefs(optimistic);
    try {
      const saved = await AppTeacherService.updateNotificationPreferences({ [key]: value });
      setPrefs(saved);
    } catch {
      setPrefs(prefs);
    }
  };

  const handleRevokeSession = async (tokenId: string) => {
    setBusy(true);
    setError(null);
    try {
      await AppTeacherService.revokeSession(tokenId);
      setMessage('Đã thu hồi phiên đăng nhập.');
      await loadSessions();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể thu hồi phiên đăng nhập.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeOthers = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await AppTeacherService.revokeOtherSessions();
      setMessage(`Đã thu hồi ${res.revokedCount} phiên trên thiết bị khác.`);
      await loadSessions();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Không thể thu hồi các phiên khác.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box>
      <PageHeader title="Cài đặt tài khoản" description="Quản lý thông tin giáo viên, bảo mật mật khẩu, tùy chọn thông báo và phiên đăng nhập." />

      {message && <Alert severity="success" onClose={() => setMessage(null)} sx={{ mb: 2 }}>{message}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}

      <Box sx={{ borderBottom: 1, borderColor: '#E6E8F0', mb: 2.5 }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}>
          <Tab label="Hồ sơ & Bảo mật" value="profile" />
          <Tab label="Tùy chọn thông báo" value="notifications" />
          <Tab label="Phiên đăng nhập" value="sessions" />
        </Tabs>
      </Box>

      {tab === 'profile' && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.5, alignItems: 'start' }}>
          <Card component="section" aria-label="Hồ sơ giáo viên">
            <CardContent component="form" onSubmit={handleSaveProfile} sx={{ display: 'grid', gap: 1.5 }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Hồ sơ giáo viên</Typography>
              <Typography variant="body2">Tên hiển thị: <strong>{user?.displayName || '–'}</strong></Typography>
              <Typography variant="body2">Email đăng nhập: <strong>{user?.email || '–'}</strong></Typography>
              <Typography variant="body2">Số lớp đang phụ trách: <strong>{user?.assignedClassesCount ?? 0}</strong></Typography>
              <TextField
                size="small"
                label="Cập nhật họ và tên hiển thị"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
              <Box>
                <Button type="submit" variant="contained" disabled={busy || !displayName.trim()}>
                  Lưu hồ sơ
                </Button>
              </Box>
            </CardContent>
          </Card>

          <Card component="section" aria-label="Bảo vệ bài làm">
            <CardContent component="form" onSubmit={handleChangePassword} sx={{ display: 'grid', gap: 1.5 }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Bảo vệ bài làm & Đổi mật khẩu</Typography>
              <Typography variant="body2" color="text.secondary">
                Mọi ảnh bài làm và dữ liệu học sinh chỉ mở theo lớp bạn phụ trách; xuất báo cáo không kèm ảnh gốc hay thông tin phụ huynh.
              </Typography>
              <TextField label="Mật khẩu hiện tại" type="password" size="small" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              <TextField label="Mật khẩu mới (ít nhất 6 ký tự)" type="password" size="small" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              <TextField label="Xác nhận mật khẩu mới" type="password" size="small" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              <Box>
                <Button type="submit" variant="contained" disabled={busy}>
                  {busy ? 'Đang cập nhật…' : 'Cập nhật mật khẩu'}
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Box>
      )}

      {tab === 'notifications' && (
        <Card sx={{ maxWidth: 640 }}>
          <CardContent sx={{ display: 'grid', gap: 1 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>Tùy chọn nhận thông báo</Typography>
            <Divider sx={{ mb: 1 }} />
            <FormControlLabel
              control={<Switch checked={Boolean(prefs?.notifyPendingReview ?? true)} onChange={(e) => togglePref('notifyPendingReview', e.target.checked)} />}
              label="Bài mới vào hàng đợi cần duyệt"
            />
            <FormControlLabel
              control={<Switch checked={Boolean(prefs?.notifyRetakeOrComplaint ?? true)} onChange={(e) => togglePref('notifyRetakeOrComplaint', e.target.checked)} />}
              label="Yêu cầu chụp lại & khiếu nại từ học sinh"
            />
            <FormControlLabel
              control={<Switch checked={Boolean(prefs?.notifyLateSubmission ?? true)} onChange={(e) => togglePref('notifyLateSubmission', e.target.checked)} />}
              label="Học sinh nộp bài trễ hạn"
            />
            <FormControlLabel
              control={<Switch checked={Boolean(prefs?.notifyQuizEnded ?? true)} onChange={(e) => togglePref('notifyQuizEnded', e.target.checked)} />}
              label="Học sinh hoàn thành bài quiz"
            />
            <FormControlLabel
              control={<Switch checked={Boolean(prefs?.notifyEarlyWarning ?? true)} onChange={(e) => togglePref('notifyEarlyWarning', e.target.checked)} />}
              label="Cảnh báo sớm học sinh sa sút hoặc gián đoạn"
            />
          </CardContent>
        </Card>
      )}

      {tab === 'sessions' && (
        <Card sx={{ maxWidth: 680 }}>
          <CardContent sx={{ display: 'grid', gap: 1.5 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="h6" sx={{ fontWeight: 700 }}>Phiên đăng nhập web ({sessions.length})</Typography>
              {sessions.filter((s) => !s.current).length > 0 && (
                <Button size="small" color="warning" variant="outlined" disabled={busy} onClick={handleRevokeOthers}>
                  Thu hồi tất cả phiên khác
                </Button>
              )}
            </Box>
            <List disablePadding>
              {sessions.map((s) => (
                <ListItem
                  key={s.tokenId}
                  divider
                  secondaryAction={
                    s.current ? (
                      <Chip size="small" label="Phiên hiện tại" color="primary" />
                    ) : (
                      <Button size="small" color="error" disabled={busy} onClick={() => handleRevokeSession(s.tokenId)}>
                        Thu hồi
                      </Button>
                    )
                  }
                >
                  <ListItemText
                    primary={`Phiên #${s.tokenId.slice(0, 8)}`}
                    secondary={`Đăng nhập lúc ${new Date(s.createdAt).toLocaleString('vi-VN')}`}
                  />
                </ListItem>
              ))}
            </List>
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
