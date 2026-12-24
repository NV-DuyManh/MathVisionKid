import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Breadcrumbs,
  Button,
  Card,
  CardContent,
  Link as MuiLink,
  TextField,
  Typography,
} from '@mui/material';
import { Link as RouterLink, Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { useAuth } from './AuthContext';
import { AppTeacherService } from '../../services/api/ServiceLocator';

const SELECTED_CLASS_KEY = 'mvk_teacher_selected_class';

const BREADCRUMB_ROUTES = [
  { pattern: /^\/classes\/[^/]+/, title: 'Chi tiết lớp học', parent: { name: 'Lớp học', path: '/classes' } },
  { pattern: /^\/classes/, title: 'Lớp học' },
  { pattern: /^\/students\/[^/]+/, title: 'Hồ sơ học sinh', parent: { name: 'Học sinh', path: '/students' } },
  { pattern: /^\/students/, title: 'Học sinh' },
  { pattern: /^\/library/, title: 'Thư viện bài học' },
  { pattern: /^\/assignments\/create/, title: 'Tạo bài tập', parent: { name: 'Bài tập', path: '/assignments' } },
  { pattern: /^\/assignments\/[^/]+/, title: 'Chi tiết bài giao', parent: { name: 'Bài tập', path: '/assignments' } },
  { pattern: /^\/assignments/, title: 'Bài tập' },
  { pattern: /^\/quizzes\/create/, title: 'Tạo quiz mới', parent: { name: 'Quiz', path: '/quizzes' } },
  { pattern: /^\/quizzes\/[^/]+/, title: 'Chi tiết quiz', parent: { name: 'Quiz', path: '/quizzes' } },
  { pattern: /^\/quizzes/, title: 'Quiz' },
  { pattern: /^\/review/, title: 'Hàng đợi duyệt bài', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/batches\/create/, title: 'Tải ảnh bài làm', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/batches\/[^/]+\/review/, title: 'Hàng đợi duyệt', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/batches\/[^/]+/, title: 'Chi tiết đợt chấm', parent: { name: 'Đợt chấm bài', path: '/batches' } },
  { pattern: /^\/batches/, title: 'Đợt chấm bài' },
  { pattern: /^\/submissions\/[^/]+/, title: 'Đánh giá bài làm', parent: { name: 'Hàng đợi duyệt', path: '/review' } },
  { pattern: /^\/reports/, title: 'Kết quả học tập' },
  { pattern: /^\/notifications/, title: 'Thông báo' },
  { pattern: /^\/settings/, title: 'Cài đặt tài khoản' },
];

function FirstLoginPasswordChangeGate() {
  const { user, refreshUser, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!currentPassword || newPassword.length < 6) {
      setError('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới ít nhất 6 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới xác nhận không khớp.');
      return;
    }
    if (currentPassword === newPassword) {
      setError('Mật khẩu mới phải khác mật khẩu khởi tạo.');
      return;
    }
    setBusy(true);
    try {
      await AppTeacherService.changePassword(currentPassword, newPassword);
      await refreshUser();
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa cập nhật được mật khẩu. Vui lòng kiểm tra lại.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box className="teacher-session-screen" sx={{ p: 2 }}>
      <Card sx={{ maxWidth: 460, width: '100%' }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="h1" sx={{ mb: 1 }}>
            Đổi mật khẩu lần đầu
          </Typography>
          <Typography variant="body2" sx={{ mb: 2.5 }}>
            Tài khoản {user?.email} sử dụng mật khẩu tạm thời do quản trị viên cấp. Vui lòng đặt mật khẩu mới để bắt đầu làm việc.
          </Typography>
          {error && (
            <Alert severity="error" role="alert" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}
          <Box component="form" onSubmit={handleSubmit} sx={{ display: 'grid', gap: 2 }}>
            <TextField
              label="Mật khẩu hiện tại"
              type="password"
              required
              fullWidth
              value={currentPassword}
              disabled={busy}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <TextField
              label="Mật khẩu mới (ít nhất 6 ký tự)"
              type="password"
              required
              fullWidth
              value={newPassword}
              disabled={busy}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <TextField
              label="Xác nhận mật khẩu mới"
              type="password"
              required
              fullWidth
              value={confirmPassword}
              disabled={busy}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5, pt: 0.5 }}>
              <Button variant="outlined" onClick={() => void logout()} disabled={busy}>
                Đăng xuất
              </Button>
              <Button type="submit" variant="contained" disabled={busy}>
                {busy ? 'Đang cập nhật…' : 'Lưu mật khẩu mới'}
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
}

export default function Layout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const route = BREADCRUMB_ROUTES.find((item) => item.pattern.test(pathname));
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [uploadDraftActive, setUploadDraftActive] = useState(false);
  const leavingForLogout = useRef(false);

  const [selectedClassId, setSelectedClassIdState] = useState<string>(() => {
    try {
      return localStorage.getItem(SELECTED_CLASS_KEY) || '';
    } catch {
      return '';
    }
  });

  const setSelectedClassId = (classId: string) => {
    setSelectedClassIdState(classId);
    try {
      if (classId) localStorage.setItem(SELECTED_CLASS_KEY, classId);
      else localStorage.removeItem(SELECTED_CLASS_KEY);
    } catch {
      // storage disabled
    }
  };

  useEffect(() => {
    if (!uploadDraftActive) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leavingForLogout.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [uploadDraftActive]);

  const confirmLogout = () => {
    if (uploadDraftActive && !window.confirm('Ảnh đang chuẩn bị sẽ bị mất khi đăng xuất. Bạn có muốn tiếp tục?')) {
      return false;
    }
    leavingForLogout.current = true;
    return true;
  };

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('mvk_teacher_sidebar') === 'collapsed';
    } catch {
      return false;
    }
  });

  const toggle = () => {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem('mvk_teacher_sidebar', next ? 'collapsed' : 'expanded');
      } catch {
        // storage disabled
      }
      return next;
    });
  };

  if (user?.mustChangePassword) {
    return <FirstLoginPasswordChangeGate />;
  }

  return (
    <Box className="teacher-workspace" sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#F6F7FB' }}>
      <a
        href="#workspace-main"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('workspace-main')?.focus();
        }}
      >
        Đến nội dung chính
      </a>
      <Sidebar
        open={navigationOpen}
        onClose={() => setNavigationOpen(false)}
        collapsed={collapsed}
        onToggle={toggle}
        confirmLogout={confirmLogout}
      />
      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <Topbar
          onMenuClick={() => setNavigationOpen(true)}
          navigationOpen={navigationOpen}
          confirmLogout={confirmLogout}
          selectedClassId={selectedClassId}
          onSelectClassId={setSelectedClassId}
        />
        <Box
          component="main"
          id="workspace-main"
          tabIndex={-1}
          className="workspace-content"
          sx={{ flexGrow: 1, p: { xs: 2, sm: 3, lg: 3.5 }, minWidth: 0, outline: 'none' }}
        >
          {route && (
            <Breadcrumbs aria-label="Đường dẫn trang" sx={{ mb: 1.5, fontSize: '0.8125rem' }}>
              <MuiLink component={RouterLink} to="/dashboard" underline="hover" color="#5B6078">
                Tổng quan
              </MuiLink>
              {route.parent && (
                <MuiLink component={RouterLink} to={route.parent.path} underline="hover" color="#5B6078">
                  {route.parent.name}
                </MuiLink>
              )}
              <Typography variant="caption" aria-current="page" sx={{ color: '#171A2E', fontWeight: 700, fontSize: '0.8125rem' }}>
                {route.title}
              </Typography>
            </Breadcrumbs>
          )}
          <Outlet context={{ setUploadDraftActive, selectedClassId, setSelectedClassId }} />
        </Box>
      </Box>
    </Box>
  );
}
