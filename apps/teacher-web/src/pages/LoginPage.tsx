import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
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

  return (
    <Box
      component="main"
      className="auth-page teacher-session-screen"
      sx={{ p: { xs: 2, sm: 3 }, bgcolor: '#F6F7FB' }}
    >
      <Box sx={{ width: '100%', maxWidth: 440 }}>
        <Box sx={{ mb: 2 }}>
          <Link
            href={appConfig.portalOrigin}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              fontSize: '0.8125rem',
              fontWeight: 600,
              color: '#5B6078',
              '&:hover': { color: '#3B24B8' },
            }}
          >
            <ArrowBack sx={{ fontSize: 16 }} aria-hidden="true" />
            Quay lại Cổng chung MathVision Kids
          </Link>
        </Box>

        <Card sx={{ borderRadius: '14px', border: '1px solid #E6E8F0', bgcolor: '#FFFFFF' }}>
          <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2.5 }}>
              <Box component="svg" viewBox="0 0 36 36" aria-hidden="true" sx={{ width: 38, height: 38, flexShrink: 0 }}>
                <rect width="36" height="36" rx="10" fill="#4A2BD0" />
                <path d="M10 12h16M10 18h11M10 24h7" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
                <circle cx="25" cy="23" r="3" fill="#FFC94A" />
              </Box>
              <Box>
                <Typography component="h1" variant="h1" sx={{ fontSize: '1.35rem', color: '#171A2E' }}>
                  Cổng Giáo viên
                </Typography>
                <Typography variant="caption" sx={{ color: '#5B6078' }}>
                  Tài khoản do quản trị viên cấp · Không gian quản lý dạy học
                </Typography>
              </Box>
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

                <Button type="submit" variant="contained" size="large" fullWidth disabled={submitting}>
                  {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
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
                  <Button type="button" variant="outlined" onClick={() => setView('login')} disabled={submitting}>
                    Quay lại
                  </Button>
                  <Button type="submit" variant="contained" disabled={submitting}>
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
                  <Button type="button" variant="outlined" onClick={() => setView('login')} disabled={submitting}>
                    Hủy
                  </Button>
                  <Button type="submit" variant="contained" disabled={submitting}>
                    {submitting ? 'Đang cập nhật…' : 'Đặt lại mật khẩu'}
                  </Button>
                </Box>
              </Box>
            )}

            <Typography
              variant="caption"
              sx={{
                display: 'block',
                mt: 2.5,
                pt: 2,
                borderTop: '1px solid #E6E8F0',
                color: '#5B6078',
                textAlign: 'center',
              }}
            >
              Chưa có tài khoản? Liên hệ quản trị viên nhà trường để được cấp tài khoản Giáo viên.
            </Typography>
          </CardContent>
        </Card>
      </Box>
    </Box>
  );
}
