import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Divider,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Link,
  TextField,
  Typography,
} from '@mui/material';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import ArrowBack from '@mui/icons-material/ArrowBack';
import FactCheckOutlined from '@mui/icons-material/FactCheckOutlined';
import InsightsOutlined from '@mui/icons-material/InsightsOutlined';
import AssignmentOutlined from '@mui/icons-material/AssignmentOutlined';
import VerifiedUserOutlined from '@mui/icons-material/VerifiedUserOutlined';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthTokenStore, establishTeacherSession } from '../services/api/AuthTokenStore';
import { AppTeacherService } from '../services/api/ServiceLocator';
import { appConfig } from '../config/runtime';

const REMEMBER_EMAIL_KEY = 'mvk_teacher_remember_email';

function resolveSafeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw === '/login' || raw === '/auth/continue') {
    return '/dashboard';
  }
  return raw;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextPath = resolveSafeNext(searchParams.get('next'));
  const ssoStarted = useRef(false);
  const [ssoCode] = useState(
    () =>
      new window.URLSearchParams(window.location.hash.slice(1)).get('sso') ||
      (window as Window & { mathVisionSsoTicket?: string }).mathVisionSsoTicket ||
      searchParams.get('code'),
  );

  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberEmail, setRememberEmail] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [portalSuggestion, setPortalSuggestion] = useState<{ label: string; href: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Forgot password state
  const [view, setView] = useState<'login' | 'forgot-request' | 'forgot-confirm'>('login');
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // 1. Exchange SSO ticket if arriving from Unified Portal
  useEffect(() => {
    if (ssoStarted.current || !ssoCode) return;
    ssoStarted.current = true;
    delete (window as Window & { mathVisionSsoTicket?: string }).mathVisionSsoTicket;
    window.history.replaceState(window.history.state, document.title, window.location.pathname);

    const exchangeTicket = async () => {
      try {
        setError(null);
        await establishTeacherSession('/auth/sso/exchange', {
          code: ssoCode,
          targetApp: 'TEACHER',
        });
        navigate('/dashboard', { replace: true });
      } catch (err: any) {
        setError(
          err?.response?.data?.error?.message ||
            err?.response?.data?.message ||
            'Mã xác thực chuyển giao không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập trực tiếp bên dưới.',
        );
      }
    };

    void exchangeTicket();
  }, [ssoCode, navigate]);

  // 2. If teacher session is already active, go straight to Dashboard
  useEffect(() => {
    if (ssoCode) return;
    if (!AuthTokenStore?.hasSession?.()) return;
    let active = true;
    void AppTeacherService.getMe?.()
      .then((me) => {
        if (!active) return;
        const normalized = String(me?.role || '').toUpperCase().replace('ROLE_', '');
        if (normalized === 'TEACHER' && me?.active !== false) {
          navigate(nextPath, { replace: true });
        }
      })
      .catch(() => {
        AuthTokenStore?.clearTokens?.();
      });
    return () => {
      active = false;
    };
  }, [ssoCode, navigate, nextPath]);

  if (ssoCode && !error) {
    return (
      <main className="auth-page teacher-session-screen">
        <p role="status">Đang mở không gian giáo viên…</p>
      </main>
    );
  }

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setPortalSuggestion(null);
    const trimmedEmail = email.trim();

    let invalid = false;
    if (!trimmedEmail) {
      setEmailError('Vui lòng nhập email đăng nhập.');
      invalid = true;
    } else {
      setEmailError(null);
    }
    if (!password) {
      setPasswordError('Vui lòng nhập mật khẩu.');
      invalid = true;
    } else {
      setPasswordError(null);
    }
    if (invalid) return;

    setSubmitting(true);
    try {
      await establishTeacherSession('/auth/login', {
        email: trimmedEmail,
        password,
      });
      try {
        if (rememberEmail) localStorage.setItem(REMEMBER_EMAIL_KEY, trimmedEmail);
        else localStorage.removeItem(REMEMBER_EMAIL_KEY);
      } catch {
        // ignore storage restrictions
      }
      navigate(nextPath, { replace: true });
    } catch (err: any) {
      const status = err?.response?.status;
      const code = err?.response?.data?.error?.code;
      const actualRole = err?.response?.data?.error?.details?.actualRole;
      if (status === 403 && actualRole) {
        if (actualRole === 'STUDENT') {
          setError('Tài khoản này là tài khoản Học sinh, không thuộc Cổng Giáo viên.');
          setPortalSuggestion({ label: 'Đi tới Cổng Học sinh', href: `${appConfig.portalOrigin}/login?role=STUDENT` });
        } else if (actualRole === 'ADMIN') {
          setError('Tài khoản này là tài khoản Quản trị viên, không thuộc Cổng Giáo viên.');
          setPortalSuggestion({ label: 'Đi tới Cổng Quản trị', href: `${appConfig.portalOrigin}/admin` });
        } else {
          setError('Tài khoản không có quyền truy cập Cổng Giáo viên.');
        }
      } else if (status === 429 || code === 'ACCOUNT_LOCKED') {
        setError(
          err?.response?.data?.error?.message ||
            'Tài khoản tạm thời bị khóa do nhập sai nhiều lần. Vui lòng thử lại sau.',
        );
      } else if (status === 401 || status === 400) {
        setError('Email hoặc mật khẩu chưa đúng.');
      } else {
        setError('Chưa kết nối được máy chủ. Vui lòng thử lại sau.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setResetNotice(null);
    if (!resetEmail.trim()) {
      setError('Vui lòng nhập email tài khoản giáo viên.');
      return;
    }
    setSubmitting(true);
    try {
      await AppTeacherService.requestPasswordReset(resetEmail.trim());
      setResetNotice('Nếu tài khoản hợp lệ, mã xác nhận 6 chữ số đã được gửi tới email.');
      setView('forgot-confirm');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Chưa gửi được yêu cầu đặt lại mật khẩu.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setResetNotice(null);
    if (!resetCode.trim() || resetNewPassword.length < 6) {
      setError('Vui lòng nhập mã xác nhận và mật khẩu mới ít nhất 6 ký tự.');
      return;
    }
    setSubmitting(true);
    try {
      await AppTeacherService.confirmPasswordReset(resetEmail.trim(), resetCode.trim(), resetNewPassword);
      setResetNotice('Đã đặt lại mật khẩu. Vui lòng đăng nhập bằng mật khẩu mới.');
      setView('login');
      setEmail(resetEmail.trim());
      setPassword('');
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'Mã xác nhận không hợp lệ hoặc đã hết hạn.');
    } finally {
      setSubmitting(false);
    }
  };

  const valueHighlights = [
    {
      icon: <FactCheckOutlined sx={{ fontSize: 20, color: '#FFC94A' }} aria-hidden="true" />,
      title: 'Duyệt bài chữ viết tay',
      desc: 'Xem ảnh bài làm từng bước, đối chiếu kết quả và quyết định phản hồi cuối cùng.',
    },
    {
      icon: <InsightsOutlined sx={{ fontSize: 20, color: '#FFC94A' }} aria-hidden="true" />,
      title: 'Theo dõi tiến bộ từng em',
      desc: 'Nhận diện lỗi thường gặp theo lớp và kịp thời hỗ trợ học sinh cần kèm cặp.',
    },
    {
      icon: <AssignmentOutlined sx={{ fontSize: 20, color: '#FFC94A' }} aria-hidden="true" />,
      title: 'Giao bài và quiz',
      desc: 'Tổ chức lớp học, giao bài đặt dọc và tạo quiz luyện tập nhanh chóng.',
    },
  ];

  return (
    <Box
      component="main"
      className="auth-page teacher-session-screen"
      sx={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: 'minmax(420px, 1fr) minmax(440px, 1fr)' },
        placeItems: 'stretch',
        p: 0,
        bgcolor: '#F6F7FB',
      }}
    >
      {/* Left Brand & Value Panel */}
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',
          background: 'linear-gradient(155deg, #221A69 0%, #3B24B8 52%, #4A2BD0 100%)',
          color: '#FFFFFF',
          px: { xs: 2.5, sm: 4, lg: 6 },
          py: { xs: 3.5, md: 5 },
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 3,
        }}
      >
        {/* Subtle math grid + symbols pattern */}
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
            pointerEvents: 'none',
          }}
        />
        <Box
          aria-hidden="true"
          sx={{
            position: 'absolute',
            right: { xs: 16, md: 28 },
            bottom: { xs: 12, md: 28 },
            fontSize: { xs: '3.25rem', md: '5rem' },
            fontWeight: 700,
            letterSpacing: '0.2em',
            color: 'rgba(255,255,255,0.07)',
            userSelect: 'none',
            pointerEvents: 'none',
          }}
        >
          + − =
        </Box>

        <Box sx={{ position: 'relative', zIndex: 1, maxWidth: 480 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, mb: { xs: 2.5, md: 4 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
              <Box component="svg" viewBox="0 0 36 36" aria-hidden="true" sx={{ width: 38, height: 38, flexShrink: 0 }}>
                <rect width="36" height="36" rx="10" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.28)" />
                <path d="M10 12h16M10 18h11M10 24h7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="25" cy="23" r="3" fill="#FFC94A" />
              </Box>
              <Box>
                <Typography sx={{ fontWeight: 700, fontSize: '1.05rem', color: '#FFFFFF', lineHeight: 1.2 }}>
                  MathVisionKid
                </Typography>
                <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.82)', display: 'block' }}>
                  Cổng Giáo viên
                </Typography>
              </Box>
            </Box>

            <Link
              href={appConfig.portalOrigin}
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: '#FFFFFF',
                textDecoration: 'none',
                px: 1.25,
                py: 0.75,
                minHeight: 40,
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.24)',
                bgcolor: 'rgba(255,255,255,0.08)',
                transition: 'background-color 160ms ease',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.16)', textDecoration: 'none' },
              }}
            >
              <ArrowBack sx={{ fontSize: 16 }} aria-hidden="true" />
              Cổng chung
            </Link>
          </Box>

          <Typography
            component="h1"
            variant="h1"
            sx={{
              fontSize: { xs: '1.625rem', sm: '1.95rem', lg: '2.15rem' },
              fontWeight: 700,
              color: '#FFFFFF',
              lineHeight: 1.22,
              mb: 1.25,
            }}
          >
            Chào mừng thầy cô trở lại.
          </Typography>
          <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.88)', fontSize: '0.9375rem', mb: { xs: 2.5, md: 3.5 } }}>
            Không gian giảng dạy tập trung giúp thầy cô đồng hành cùng học sinh từ bài viết tay đến tiến bộ mỗi ngày.
          </Typography>

          <Box sx={{ display: 'grid', gap: 1.5 }}>
            {valueHighlights.map((item) => (
              <Box
                key={item.title}
                sx={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 1.5,
                  p: 1.75,
                  borderRadius: '14px',
                  bgcolor: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.16)',
                  backdropFilter: 'blur(6px)',
                }}
              >
                <Box
                  sx={{
                    width: 36,
                    height: 36,
                    borderRadius: '10px',
                    bgcolor: 'rgba(255,255,255,0.12)',
                    display: 'grid',
                    placeItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  {item.icon}
                </Box>
                <Box>
                  <Typography sx={{ fontWeight: 700, fontSize: '0.9375rem', color: '#FFFFFF', mb: 0.25 }}>
                    {item.title}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.86)', lineHeight: 1.45, display: 'block' }}>
                    {item.desc}
                  </Typography>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>

        <Box
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            pt: 1.5,
            borderTop: '1px solid rgba(255,255,255,0.16)',
            maxWidth: 480,
          }}
        >
          <VerifiedUserOutlined sx={{ fontSize: 18, color: '#FFC94A', flexShrink: 0 }} aria-hidden="true" />
          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.86)' }}>
            Dữ liệu lớp học và bài làm của học sinh được bảo vệ nghiêm ngặt theo đúng phân quyền vai trò giáo viên.
          </Typography>
        </Box>
      </Box>

      {/* Right Login Form Panel */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: { xs: 2, sm: 4 },
          bgcolor: '#F6F7FB',
        }}
      >
        <Box sx={{ width: '100%', maxWidth: 440 }}>
          <Card sx={{ borderRadius: '16px', border: '1px solid #E6E8F0', bgcolor: '#FFFFFF' }}>
            <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
              <Box sx={{ mb: 2.5 }}>
                <Typography component="h2" variant="h2" sx={{ fontSize: '1.375rem', color: '#171A2E', mb: 0.5 }}>
                  Đăng nhập Cổng Giáo viên
                </Typography>
                <Typography variant="caption" sx={{ color: '#5B6078', display: 'block' }}>
                  Sử dụng tài khoản giáo viên do nhà trường hoặc quản trị viên cấp.
                </Typography>
              </Box>

              {error && (
                <Alert severity="error" role="alert" sx={{ mb: 2 }}>
                  <Box>
                    <Typography variant="body2" sx={{ color: 'inherit', fontWeight: 600 }}>
                      {error}
                    </Typography>
                    {portalSuggestion && (
                      <Button
                        component="a"
                        href={portalSuggestion.href}
                        size="small"
                        variant="outlined"
                        sx={{ mt: 1, bgcolor: '#FFFFFF' }}
                      >
                        {portalSuggestion.label}
                      </Button>
                    )}
                  </Box>
                </Alert>
              )}

              {resetNotice && (
                <Alert severity="success" role="status" sx={{ mb: 2 }}>
                  {resetNotice}
                </Alert>
              )}

              {view === 'login' && (
                <Box component="form" noValidate onSubmit={handleLogin} sx={{ display: 'grid', gap: 2 }}>
                  <TextField
                    id="teacher-login-email"
                    label="Email giáo viên"
                    type="email"
                    required
                    fullWidth
                    autoComplete="username"
                    value={email}
                    disabled={submitting}
                    error={Boolean(emailError)}
                    helperText={emailError || undefined}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError(null);
                    }}
                  />
                  <TextField
                    id="teacher-login-password"
                    label="Mật khẩu"
                    type={showPassword ? 'text' : 'password'}
                    required
                    fullWidth
                    autoComplete="current-password"
                    value={password}
                    disabled={submitting}
                    error={Boolean(passwordError)}
                    helperText={passwordError || undefined}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError(null);
                    }}
                    slotProps={{
                      input: {
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                              onClick={() => setShowPassword((prev) => !prev)}
                              edge="end"
                              sx={{ minWidth: 40, minHeight: 40 }}
                            >
                              {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      },
                    }}
                  />

                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          size="small"
                          checked={rememberEmail}
                          disabled={submitting}
                          onChange={(e) => setRememberEmail(e.target.checked)}
                        />
                      }
                      label={<Typography variant="body2">Ghi nhớ đăng nhập</Typography>}
                    />
                    <Button
                      type="button"
                      variant="text"
                      size="small"
                      disabled={submitting}
                      sx={{ minHeight: 40 }}
                      onClick={() => {
                        setError(null);
                        setResetNotice(null);
                        setResetEmail(email);
                        setView('forgot-request');
                      }}
                    >
                      Quên mật khẩu?
                    </Button>
                  </Box>

                  <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    fullWidth
                    disabled={submitting}
                    sx={{ minHeight: 44 }}
                  >
                    {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
                  </Button>

                  <Divider sx={{ my: 0.25 }}>
                    <Typography variant="caption" sx={{ color: '#5B6078' }}>
                      hoặc
                    </Typography>
                  </Divider>

                  <Button
                    component="a"
                    href={`${appConfig.portalOrigin}/login?role=TEACHER`}
                    variant="outlined"
                    size="large"
                    fullWidth
                    sx={{ minHeight: 44, gap: 1, bgcolor: '#FFFFFF' }}
                    startIcon={
                      <Box component="svg" viewBox="0 0 24 24" aria-hidden="true" sx={{ width: 18, height: 18 }}>
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.21-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.85z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.76H1.4v3.09A12 12 0 0 0 12 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.4 14.34a7.2 7.2 0 0 1 0-4.68V6.57H1.4a12 12 0 0 0 0 10.86l4-3.09z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.4 6.57l4 3.09A7.17 7.17 0 0 1 12 4.77z"
                        />
                      </Box>
                    }
                  >
                    Tiếp tục với Google
                  </Button>
                </Box>
              )}

              {view === 'forgot-request' && (
                <Box component="form" noValidate onSubmit={handleRequestReset} sx={{ display: 'grid', gap: 2 }}>
                  <Typography variant="body2">
                    Nhập email tài khoản giáo viên để nhận mã xác nhận đặt lại mật khẩu.
                  </Typography>
                  <TextField
                    label="Email giáo viên"
                    type="email"
                    required
                    fullWidth
                    value={resetEmail}
                    disabled={submitting}
                    onChange={(e) => setResetEmail(e.target.value)}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
                    <Button type="button" variant="outlined" onClick={() => setView('login')} disabled={submitting} sx={{ minHeight: 40 }}>
                      Quay lại
                    </Button>
                    <Button type="submit" variant="contained" disabled={submitting} sx={{ minHeight: 40 }}>
                      {submitting ? 'Đang gửi…' : 'Gửi mã xác nhận'}
                    </Button>
                  </Box>
                </Box>
              )}

              {view === 'forgot-confirm' && (
                <Box component="form" noValidate onSubmit={handleConfirmReset} sx={{ display: 'grid', gap: 2 }}>
                  <TextField
                    label="Mã xác nhận (6 chữ số)"
                    required
                    fullWidth
                    value={resetCode}
                    disabled={submitting}
                    onChange={(e) => setResetCode(e.target.value)}
                  />
                  <TextField
                    label="Mật khẩu mới"
                    type="password"
                    required
                    fullWidth
                    value={resetNewPassword}
                    disabled={submitting}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                  />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1.5 }}>
                    <Button type="button" variant="outlined" onClick={() => setView('login')} disabled={submitting} sx={{ minHeight: 40 }}>
                      Hủy
                    </Button>
                    <Button type="submit" variant="contained" disabled={submitting} sx={{ minHeight: 40 }}>
                      {submitting ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}
                    </Button>
                  </Box>
                </Box>
              )}

              <Box sx={{ mt: 2.5, pt: 2, borderTop: '1px solid #E6E8F0', textAlign: 'center' }}>
                <Typography variant="caption" sx={{ display: 'block', color: '#5B6078', mb: 1.25 }}>
                  Chưa có tài khoản? Liên hệ quản trị viên để được cấp tài khoản Giáo viên.
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
                  <Link
                    href={`${appConfig.portalOrigin}/login`}
                    variant="caption"
                    sx={{ fontWeight: 600, color: '#3B24B8', minHeight: 40, display: 'inline-flex', alignItems: 'center' }}
                  >
                    Student Web
                  </Link>
                  <Box component="span" aria-hidden="true" sx={{ color: '#CFD5E4' }}>
                    ·
                  </Box>
                  <Link
                    href={`${appConfig.portalOrigin}/admin`}
                    variant="caption"
                    sx={{ fontWeight: 600, color: '#3B24B8', minHeight: 40, display: 'inline-flex', alignItems: 'center' }}
                  >
                    Admin
                  </Link>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Box>
      </Box>
    </Box>
  );
}
