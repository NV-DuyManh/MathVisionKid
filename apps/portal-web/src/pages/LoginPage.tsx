import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Typography,
  TextField,
  Button,
  Alert,
  CircularProgress,
  IconButton,
  InputAdornment,
  Chip,
  Divider,
  Accordion,
  AccordionSummary,
  AccordionDetails,
} from '@mui/material';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DeveloperModeIcon from '@mui/icons-material/DeveloperMode';
import { authService } from '../services/authService';
import type { GoogleCredential } from '../services/socialAuth';
import { tokenStore } from '../services/apiClient';
import { appConfig, googleConfigured, showDevTools } from '../config/runtime';
import { hasAndroidGoogleAuthBridge, requestAndroidGoogleHandoff } from '../services/androidGoogleAuth';

import './studentAuth.css';

const studyIcons = {
  planet: 62659,
  'shapes-outline': 62831,
  'person-outline': 62636,
  'lock-closed-outline': 62408,
  'eye-outline': 62186,
  'eye-off-outline': 62184,
  'arrow-forward': 61747,
  'shield-checkmark-outline': 62841,
} as const;

const authIntro = {
  login: {
    title: 'Mỗi bài toán,',
    highlight: 'một khám phá.',
    description: 'Cùng MathVisionKid học Toán qua luyện tập, trò chơi và khám phá AI.',
  },
  register: {
    title: 'Học Toán vui,',
    highlight: 'giỏi từng ngày.',
    description: 'Tạo tài khoản để luyện tập theo lớp và lưu kết quả của em.',
  },
  'request-reset': {
    title: 'Quên mật khẩu?',
    highlight: 'Lấy lại nhé!',
    description: 'Nhập email đã đăng ký để nhận mã xác nhận.',
  },
  'confirm-reset': {
    title: 'Mật khẩu mới,',
    highlight: 'học tiếp thôi!',
    description: 'Dùng mã 6 chữ số trong email để đặt lại mật khẩu.',
  },
  'social-student-setup': {
    title: 'Em học lớp mấy?',
    highlight: 'Chọn lớp nhé!',
    description: 'Chọn lớp hiện tại để xem các bài Toán phù hợp.',
  },
};

function StudyIcon({ name, size, color }: { name: keyof typeof studyIcons; size: number; color?: string }) {
  return <span className="student-auth-icon" style={{ fontSize: size, color }} aria-hidden="true">{String.fromCodePoint(studyIcons[name])}</span>;
}

// Keep the three aliases supported by the backend login contract.
const LOGIN_EMAIL_ALIASES = new Set(['student', 'teacher', 'admin']);

function hasInvalidLoginEmail(input: HTMLInputElement | HTMLTextAreaElement) {
  return input.validity.typeMismatch && !LOGIN_EMAIL_ALIASES.has(input.value.trim().toLowerCase());
}

export const LoginPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const resetFromAccount = searchParams.get('reset') === 'password';
  const [email, setEmail] = useState('');
  const [hasLoginEmailError, setHasLoginEmailError] = useState(false);
  const loginEmailInput = useRef<HTMLInputElement>(null);
  const [accountResetEmail, setAccountResetEmail] = useState('');
  const [checkingResetAccount, setCheckingResetAccount] = useState(() => resetFromAccount && tokenStore.hasTokens());
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [registerPassword, setRegisterPassword] = useState('');
  const [confirmRegisterPassword, setConfirmRegisterPassword] = useState('');
  const [gender, setGender] = useState<'' | 'MALE' | 'FEMALE' | 'OTHER'>('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [gradeLevel, setGradeLevel] = useState('1');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [waitingForGoogle, setWaitingForGoogle] = useState(false);
  const googlePopup = useRef<AbortController | null>(null);
  useEffect(() => () => {
    const request = googlePopup.current;
    googlePopup.current = null;
    request?.abort();
  }, []);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [authView, setAuthView] = useState<keyof typeof authIntro>(() => resetFromAccount ? 'request-reset' : 'login');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [socialSetup, setSocialSetup] = useState<
    { credential: GoogleCredential } | { setupCode: string; nonce: string }
  >();
  const androidGoogleAvailable = hasAndroidGoogleAuthBridge();
  const [socialSetupGrade, setSocialSetupGrade] = useState('1');
  const sessionCheck = useRef<AbortController | null>(null);
  const submitLock = useRef(false);
  const beginSubmission = () => {
    if (submitLock.current) return false;
    submitLock.current = true;
    googlePopup.current?.abort();
    sessionCheck.current?.abort();
    return true;
  };

  const navigate = useNavigate();
  const requestedRole = searchParams.get('role') === 'TEACHER' ? 'TEACHER' : undefined;

  // Display session expired notice if redirected after expiry
  useEffect(() => {
    const controller = new AbortController();
    sessionCheck.current = controller;
    if (resetFromAccount) {
      if (tokenStore.hasTokens()) {
        authService.getMe(controller.signal).then(user => {
          if (controller.signal.aborted || !user.active || user.role !== 'STUDENT') return;
          setAccountResetEmail(user.email);
          setEmail(user.email);
        }).catch(() => {}).finally(() => {
          if (!controller.signal.aborted) setCheckingResetAccount(false);
        });
      }
      return () => controller.abort();
    }
    if (searchParams.get('connection') === 'failed') {
      setError('Chưa kết nối được máy chủ. Vui lòng kiểm tra kết nối và đăng nhập lại.');
      return () => controller.abort();
    }
    if (searchParams.get('expired') === 'true' || searchParams.get('session') === 'expired') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
      return () => controller.abort();
    }

    if (tokenStore.hasTokens()) {
      authService.getMe(controller.signal).then(async (user) => {
        if (controller.signal.aborted) return;
        const role = user.role ? user.role.toUpperCase().replace('ROLE_', '') : '';
        if (role === 'STUDENT') {
          window.location.replace('/study/');
        } else if (role === 'TEACHER') {
          const ticket = await authService.requestSsoTicket('TEACHER', controller.signal);
          if (!controller.signal.aborted) {
            window.location.href = `${appConfig.teacherOrigin}/login#sso=${encodeURIComponent(ticket.code)}`;
          }
        } else if (role === 'ADMIN') {
          const ticket = await authService.requestSsoTicket('ADMIN', controller.signal);
          if (!controller.signal.aborted) {
            window.location.href = `${appConfig.adminOrigin}/login#sso=${encodeURIComponent(ticket.code)}`;
          }
        }
      }).catch(() => {
        if (!controller.signal.aborted) tokenStore.clearTokens();
      });
    }
    return () => controller.abort();
  }, [searchParams, navigate, resetFromAccount]);

  const handleGoogleLogin = async () => {
    if (submitLock.current) return;
    // Closing the popup may not settle Firebase's promise immediately. A new
    // click replaces the pending attempt; only the latest one may log in.
    googlePopup.current?.abort();
    sessionCheck.current?.abort();
    const request = new AbortController();
    googlePopup.current = request;
    const name = 'Google';
    setWaitingForGoogle(true);
    setError(null);
    setSuccess(null);
    let submittingCredential = false;
    const timeout = window.setTimeout(() => request.abort(), 120_000);
    try {
      const cancelled = new Promise<never>((_, reject) => {
        request.signal.addEventListener('abort', () => reject(request.signal.reason), { once: true });
      });
      const result = await Promise.race([
        cancelled,
        androidGoogleAvailable
          ? requestAndroidGoogleHandoff(requestedRole, request.signal)
          : import('../services/socialAuth').then(async ({ getGoogleCredential }) => {
            request.signal.throwIfAborted();
            return { credential: await getGoogleCredential() };
          }),
      ]);
      if (request.signal.aborted || googlePopup.current !== request) return;
      googlePopup.current = null;
      setWaitingForGoogle(false);
      if (!beginSubmission()) return;
      submittingCredential = true;
      setLoading(true);
      if ('status' in result && result.status === 'grade_required') {
        setSocialSetup({ setupCode: result.setupCode, nonce: result.nonce });
        setAuthView('social-student-setup');
        setSuccess(name + ' đã được xác minh. Chọn lớp để hoàn tất tạo tài khoản học sinh.');
        return;
      }
      try {
        const user = 'credential' in result
          ? await authService.loginWithGoogle(result.credential, requestedRole)
          : await authService.exchangeGoogleHandoff(result.code, result.nonce);
        if (user.role === 'STUDENT') window.location.replace('/study/');
        else if (user.role === 'TEACHER' || user.role === 'ADMIN') {
          const origin = user.role === 'TEACHER' ? appConfig.teacherOrigin : appConfig.adminOrigin;
          const ticket = await authService.requestSsoTicket(user.role);
          window.location.href = origin + '/login#sso=' + encodeURIComponent(ticket.code);
        } else {
          tokenStore.clearTokens();
          setError('Tài khoản không có quyền truy cập hệ thống.');
        }
      } catch (err: any) {
        const code = err.response?.data?.error?.code;
        if ('credential' in result && code === 'GOOGLE_STUDENT_GRADE_REQUIRED') {
          setSocialSetup(result);
          setAuthView('social-student-setup');
          setSuccess(name + ' đã được xác minh. Chọn lớp để hoàn tất tạo tài khoản học sinh.');
        } else if (code === 'GOOGLE_ACCOUNT_CONFLICT') {
          setError('Email này đã có tài khoản. Hãy đăng nhập bằng phương thức đã đăng ký.');
        } else if (err.response?.status === 403) {
          setError('Tài khoản này đang bị khóa hoặc không có quyền truy cập.');
        } else {
          setError('Chưa đăng nhập được bằng ' + name + '. Vui lòng thử lại.');
        }
      }
    } catch (err: any) {
      if (request.signal.aborted || googlePopup.current !== request) return;
      if (err.code === 'mvk/forbidden') {
        setError('Tài khoản này đang bị khóa hoặc không có quyền truy cập.');
      } else if (err.code === 'mvk/conflict') {
        setError('Email này đã có tài khoản. Hãy đăng nhập bằng phương thức đã đăng ký.');
      } else if (err.code === 'auth/account-exists-with-different-credential') {
        setError('Email này đã liên kết với phương thức đăng nhập khác. Hãy dùng phương thức đó.');
      } else if (err.code === 'auth/popup-blocked') {
        setError('Trình duyệt đã chặn cửa sổ ' + name + '. Hãy cho phép cửa sổ bật lên rồi thử lại.');
      } else if (err.code === 'auth/network-request-failed' || err.code === 'mvk/network-error') {
        setError('Chưa kết nối được dịch vụ đăng nhập. Hãy kiểm tra mạng rồi thử lại.');
      } else if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'mvk/cancelled'].includes(err.code)) {
        setError('Chưa mở được ' + name + '. Hãy dùng email hoặc thử lại sau.');
      }
    } finally {
      window.clearTimeout(timeout);
      if (googlePopup.current === request) {
        googlePopup.current = null;
        setWaitingForGoogle(false);
      }
      if (submittingCredential) {
        submitLock.current = false;
        setLoading(false);
      }
    }
  };

  const handleSocialStudentSetup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!socialSetup) {
      setError('Phiên xác minh đã hết. Hãy đăng nhập lại.');
      setAuthView('login');
      return;
    }
    if (!beginSubmission()) return;
    setLoading(true);
    setError(null);
    try {
      const grade = Number(socialSetupGrade);
      const user = 'credential' in socialSetup
        ? await authService.loginWithGoogle(socialSetup.credential, 'STUDENT', grade)
        : await authService.completeGoogleHandoffSetup(socialSetup.setupCode, socialSetup.nonce, grade);
      setSocialSetup(undefined);
      if (user.role.toUpperCase().replace('ROLE_', '') === 'STUDENT') window.location.replace('/study/');
      else {
        tokenStore.clearTokens();
        setError('Tài khoản này không thuộc cổng học sinh.');
      }
    } catch {
      setError('Chưa tạo được tài khoản học sinh. Hãy thử đăng nhập lại.');
    } finally {
      submitLock.current = false;
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    const emailInput = loginEmailInput.current;
    if (emailInput && hasInvalidLoginEmail(emailInput)) {
      setError(null);
      setHasLoginEmailError(true);
      emailInput.focus();
      return;
    }

    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    if (!beginSubmission()) return;
    setLoading(true);
    setError(null);

    try {
      const user = await authService.login(email.trim(), password);
      const role = user.role ? user.role.toUpperCase().replace('ROLE_', '') : '';

      switch (role) {
        case 'STUDENT':
          window.location.replace('/study/');
          break;
        case 'TEACHER': {
          const ticket = await authService.requestSsoTicket('TEACHER');
          window.location.href = `${appConfig.teacherOrigin}/login#sso=${encodeURIComponent(ticket.code)}`;
          break;
        }
        case 'ADMIN': {
          const ticket = await authService.requestSsoTicket('ADMIN');
          window.location.href = `${appConfig.adminOrigin}/login#sso=${encodeURIComponent(ticket.code)}`;
          break;
        }
        default:
          submitLock.current = false;
          tokenStore.clearTokens();
          setError('Tài khoản không có quyền truy cập hệ thống.');
          setLoading(false);
          break;
      }
    } catch (err: any) {
      submitLock.current = false;
      setPassword('');
      setLoading(false);
      if (err.response?.status === 401 || err.response?.status === 400) {
        setError('Tài khoản hoặc mật khẩu chưa đúng.');
      } else if (err.response?.status === 403) {
        setError('Tài khoản chưa được phép truy cập. Vui lòng liên hệ người quản lý tài khoản.');
      } else if (err.response?.status === 429) {
        setError('Bạn đã thử nhiều lần liên tiếp. Vui lòng chờ một chút rồi thử lại.');
      } else if (!err.response) {
        setError('Chưa kết nối được máy chủ. Vui lòng kiểm tra mạng rồi thử lại.');
      } else {
        setError('Máy chủ đang gặp sự cố. Vui lòng thử lại sau.');
      }
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim();
    if (!displayName.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Vui lòng nhập họ tên và email hợp lệ.');
      return;
    }
    if (!gender) {
      setError('Vui lòng chọn giới tính.');
      return;
    }
    if (registerPassword.length < 8 || registerPassword.length > 72) {
      setError('Mật khẩu phải có từ 8 đến 72 ký tự.');
      return;
    }
    if (registerPassword !== confirmRegisterPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!/^[+0-9() .-]{7,32}$/.test(phoneNumber.trim())) {
      setError('Vui lòng nhập số điện thoại hợp lệ.');
      return;
    }

    if (!beginSubmission()) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await authService.register({
        email: normalizedEmail,
        displayName: displayName.trim(),
        password: registerPassword,
        role: requestedRole ?? 'STUDENT',
        gender,
        phoneNumber: phoneNumber.trim(),
        ...(!requestedRole ? { gradeLevel: Number(gradeLevel) } : {}),
      });
      setAuthView('login');
      setPassword('');
      setRegisterPassword('');
      setConfirmRegisterPassword('');
      setSuccess('Đăng ký thành công. Hãy đăng nhập bằng email và mật khẩu vừa tạo.');
    } catch (err: any) {
      setError(err.response?.status === 409
        ? 'Email này đã được đăng ký. Hãy đăng nhập hoặc dùng chức năng quên mật khẩu.'
        : err.response?.status === 400
          ? 'Thông tin đăng ký chưa hợp lệ. Hãy kiểm tra lại các mục đã nhập.'
          : 'Chưa tạo được tài khoản. Hãy kiểm tra kết nối rồi thử lại.');
    } finally {
      submitLock.current = false;
      setLoading(false);
    }
  };

  const handleRequestPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkingResetAccount) return;
    if (!email.trim()) {
      setError('Nhập email đã đăng ký để nhận mã xác nhận.');
      return;
    }
    if (!beginSubmission()) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await authService.requestPasswordReset(email.trim());
      setAuthView('confirm-reset');
      setSuccess('Nếu email đã đăng ký, mã xác nhận sẽ được gửi đến hộp thư đó.');
    } catch (err: any) {
      const errorCode = err.response?.data?.error?.code;
      setError(errorCode === 'EMAIL_DELIVERY_FAILED'
        ? 'Chưa gửi được email xác nhận. Hãy thử lại sau hoặc liên hệ người hỗ trợ.'
        : err.response?.status === 503
          ? 'Dịch vụ gửi email tạm thời chưa sẵn sàng. Hãy thử lại sau.'
          : 'Chưa gửi được mã xác nhận. Hãy kiểm tra kết nối rồi thử lại.');
    } finally {
      submitLock.current = false;
      setLoading(false);
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(resetCode)) {
      setError('Mã xác nhận phải gồm 6 chữ số.');
      return;
    }
    if (newPassword.length < 8 || newPassword.length > 72) {
      setError('Mật khẩu mới phải có từ 8 đến 72 ký tự.');
      return;
    }
    if (!beginSubmission()) return;
    setLoading(true);
    setError(null);
    setSuccess(null);
    try {
      await authService.confirmPasswordReset(email.trim(), resetCode, newPassword);
      if (accountResetEmail) tokenStore.clearTokens();
      if (resetFromAccount) {
        setAccountResetEmail('');
        navigate('/login', { replace: true });
      }
      setAuthView('login');
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setSuccess('Đổi mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.');
    } catch (err: any) {
      setError(err.response?.status === 400
        ? 'Mã không đúng hoặc đã hết hạn. Kiểm tra email rồi thử lại.'
        : 'Chưa đổi được mật khẩu. Hãy thử lại sau.');
    } finally {
      submitLock.current = false;
      setLoading(false);
    }
  };

  const fillCredentials = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setHasLoginEmailError(false);
    setPassword(demoPass);
    setError(null);
  };

  const intro = authIntro[authView];

  if (requestedRole === 'TEACHER' && authView === 'login') {
    return (
      <main className="teacher-login-shell">
        <div className="teacher-login-grid">
          <section className="teacher-login-hero" aria-label="Cổng giáo viên MathVisionKid">
            <div className="teacher-login-plus" aria-hidden="true">+</div>
            <div className="teacher-login-brand">
              <span className="teacher-login-brand-badge">
                <img src="/ui/robot-mascot.webp" alt="" width={28} height={28} />
              </span>
              <div>
                <strong>MathVisionKid</strong>
                <span>Cùng thầy cô dạy Toán</span>
              </div>
            </div>

            <div className="teacher-login-hero-copy">
              <h2>Chào mừng thầy cô{' '}<br />trở lại.</h2>
              <p>Xem bài cần duyệt, theo dõi tiến bộ của từng em và giao bài luyện phù hợp, tất cả trong một nơi.</p>

              <div className="teacher-login-features">
                <div className="teacher-login-feature">
                  <span className="teacher-login-feat-icon is-amber" aria-hidden="true">🖼</span>
                  <div>
                    <strong>Duyệt bài chữ viết tay</strong>
                    <span>Xem lại những bài hệ thống chưa chắc chắn và chốt điểm cuối cùng.</span>
                  </div>
                </div>
                <div className="teacher-login-feature">
                  <span className="teacher-login-feat-icon is-mint" aria-hidden="true">📊</span>
                  <div>
                    <strong>Theo dõi tiến bộ từng em</strong>
                    <span>Kết quả và lỗi thường gặp cập nhật từ bài học thật của học sinh.</span>
                  </div>
                </div>
                <div className="teacher-login-feature">
                  <span className="teacher-login-feat-icon is-violet" aria-hidden="true">✉</span>
                  <div>
                    <strong>Giao bài và quiz</strong>
                    <span>Chọn bài từ thư viện hoặc soạn quiz riêng cho từng lớp.</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="teacher-login-hero-footer">
              <StudyIcon name="shield-checkmark-outline" size={18} color="#FACC15" />
              <span>Dữ liệu học sinh được bảo vệ theo vai trò. Giáo viên chỉ xem được lớp và học sinh được phân công.</span>
            </div>
          </section>

          <section className="teacher-login-panel">
            <div className="teacher-login-card">
              <Button type="button" onClick={() => navigate('/')} sx={{ alignSelf: 'flex-start', textTransform: 'none', color: '#432ED5', fontWeight: 700, px: 0, mb: 1.5 }}>
                ← Về trang chủ
              </Button>
              <h1 className="teacher-login-title">Đăng nhập Giáo viên</h1>
              <p className="teacher-login-subtitle">Dùng email và mật khẩu do quản trị viên cấp.</p>

              {error && (
                <Alert id="auth-error" severity="error" role="alert" sx={{ mb: 2, borderRadius: 2 }}>
                  {error}
                </Alert>
              )}
              {success && <Alert severity="success" role="status" sx={{ mb: 2, borderRadius: 2 }}>{success}</Alert>}

              <Box component="form" onSubmit={handleLogin} noValidate aria-busy={loading} aria-describedby={error ? 'auth-error' : undefined}>
                <label className="student-auth-control-label" htmlFor="email">Email</label>
                <TextField
                  required
                  fullWidth
                  id="email"
                  placeholder="ten@truong.edu.vn"
                  name="email"
                  type="email"
                  autoComplete="username"
                  inputRef={loginEmailInput}
                  error={hasLoginEmailError}
                  helperText={hasLoginEmailError ? 'Email không đúng định dạng' : undefined}
                  sx={{ mb: 2, '& .MuiOutlinedInput-root': { bgcolor: '#F5F4FB', borderRadius: '14px' }, '& .MuiOutlinedInput-notchedOutline': { borderColor: '#E5E7EB' } }}
                  slotProps={{
                    htmlInput: { autoCapitalize: 'none', spellCheck: false },
                    input: { startAdornment: <InputAdornment position="start"><StudyIcon name="person-outline" size={18} color="#64748B" /></InputAdornment> },
                  }}
                  value={email}
                  disabled={loading}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (!hasInvalidLoginEmail(e.target)) setHasLoginEmailError(false);
                  }}
                />
                <label className="student-auth-control-label" htmlFor="password">Mật khẩu</label>
                <TextField
                  required
                  fullWidth
                  name="password"
                  placeholder="Nhập mật khẩu"
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  autoComplete="current-password"
                  value={password}
                  disabled={loading}
                  onChange={(e) => setPassword(e.target.value)}
                  sx={{ '& .MuiOutlinedInput-root': { bgcolor: '#F5F4FB', borderRadius: '14px' }, '& .MuiOutlinedInput-notchedOutline': { borderColor: '#E5E7EB' } }}
                  slotProps={{
                    input: {
                      startAdornment: <InputAdornment position="start"><StudyIcon name="lock-closed-outline" size={18} color="#64748B" /></InputAdornment>,
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                            type="button"
                            disabled={loading}
                            onClick={() => setShowPassword(!showPassword)}
                            edge="end"
                            sx={{ width: 44, height: 44 }}
                          >
                            <StudyIcon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#64748B" />
                          </IconButton>
                        </InputAdornment>
                      ),
                    },
                  }}
                />

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1, mb: 2 }}>
                  <Typography variant="caption" sx={{ color: '#475569', fontWeight: 600 }}>Phiên đăng nhập bảo mật</Typography>
                  <Button data-cy="forgot-password" type="button" disabled={loading} onClick={() => { googlePopup.current?.abort(); setAuthView('request-reset'); setHasLoginEmailError(false); setError(null); setSuccess(null); }} sx={{ textTransform: 'none', color: '#432ED5', fontWeight: 700, minHeight: 40 }}>
                    Quên mật khẩu?
                  </Button>
                </Box>

                <Button
                  type="submit"
                  fullWidth
                  variant="contained"
                  size="large"
                  disabled={loading}
                  aria-busy={loading}
                  endIcon={loading ? <CircularProgress size={18} color="inherit" aria-hidden /> : <StudyIcon name="arrow-forward" size={18} />}
                  sx={{
                    height: 48,
                    borderRadius: '24px',
                    textTransform: 'none',
                    fontWeight: 800,
                    fontSize: '1rem',
                    background: 'linear-gradient(105deg, #3D2BCE, #563EE7)',
                    boxShadow: 'none',
                  }}
                >
                  {loading ? 'Đang xác thực...' : 'Đăng nhập'}
                </Button>
              </Box>

              {(googleConfigured || androidGoogleAvailable) && (
                <Box sx={{ mt: 2 }}>
                  <Divider sx={{ mb: 2, color: '#64748B', fontSize: '0.8125rem' }}>Hoặc</Divider>
                  <Button
                    type="button"
                    variant="outlined"
                    fullWidth
                    disabled={loading}
                    onClick={() => void handleGoogleLogin()}
                    startIcon={<img src="/ui/google-g.png" alt="" width={18} height={18} style={{ objectFit: 'contain' }} />}
                    sx={{ borderRadius: '24px', minHeight: 46, textTransform: 'none', borderColor: '#E2E8F0', color: '#1E1B4B', fontWeight: 700 }}
                  >
                    Tiếp tục với Google
                  </Button>
                </Box>
              )}

              <div className="teacher-login-amber-note">
                <StudyIcon name="shield-checkmark-outline" size={18} color="#854D0E" />
                <span>Chưa có tài khoản hoặc quên mật khẩu? Liên hệ quản trị viên hệ thống để được cấp hoặc đặt lại.</span>
              </div>

              <div className="teacher-login-role-links">
                <span>Bạn là học sinh? <button type="button" onClick={() => navigate('/login')}>Vào Student Web</button></span>
                <span>Bạn là quản trị viên? <button type="button" onClick={() => navigate('/admin')}>Vào cổng Admin</button></span>
              </div>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="student-auth">
      <div className="student-auth-layout">
        <section className="student-auth-hero" aria-label="Cùng em khám phá Toán học">
          <div className="student-auth-brand">
            <StudyIcon name="planet" size={25} color="#FFE07C" />
            <span>MathVisionKid</span>
          </div>
          <div className="student-auth-hero-content">
            <div className="student-auth-intro">
              <p className="student-auth-slogan">{intro.title}<br /><span>{intro.highlight}</span></p>
              <p className="student-auth-description">{intro.description}</p>
            </div>
            <div className="student-auth-illustration" aria-hidden="true">
              <span className="student-auth-math"><b>8 + 5 = 13</b><StudyIcon name="shapes-outline" size={30} color="#D7F6FF" /></span>
              <div className="student-auth-art">
                <img src="/ui/robot-mascot.webp" alt="" />
              </div>
            </div>
          </div>
        </section>
        <div className="student-auth-main">
          <Box className="student-auth-card" sx={{
          '& .MuiOutlinedInput-root': { backgroundColor: '#F2EDF9', borderRadius: '17px', minHeight: 46 },
          '& .MuiOutlinedInput-input': { paddingBlock: '11px', fontSize: 15, color: '#211759' },
          '& .MuiOutlinedInput-input::placeholder': { color: '#64748B', opacity: 1 },
          '& .MuiOutlinedInput-root:focus-within': { boxShadow: '0 0 0 3px #7449df33' },
          '& .MuiOutlinedInput-notchedOutline': { borderColor: '#E4DCFF' },
          '& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: '#713CF7' },
          '& .MuiOutlinedInput-root.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: 'error.main' },
          '& .MuiFormLabel-root.Mui-focused': { color: '#4D33D1' },
          '& .MuiFormLabel-asterisk': { display: 'none' },
          '& .MuiButton-text': { color: '#4D33D1' },
          '& .MuiButton-contained': {
            background: 'linear-gradient(105deg, #6034DF, #883EE9)', color: '#fff',
            borderRadius: '24px', minHeight: 48, fontWeight: 800, boxShadow: 'none', textTransform: 'none',
          },
          '& .MuiButton-contained.Mui-disabled': { background: '#E4DCFF', color: '#625A86' },
          }}>
        <div className="student-auth-heading">
          <h1>{authView === 'login' ? 'Đăng nhập' : authView === 'register' ? 'Tạo tài khoản' : authView === 'social-student-setup' ? 'Chọn lớp của em' : resetFromAccount ? 'Đổi mật khẩu MathVisionKid' : 'Khôi phục mật khẩu'}</h1>
          {authView === 'login' && <p>Đăng nhập để tiếp tục khám phá kiến thức cùng MathVisionKid.</p>}
          {authView === 'social-student-setup' && <p>Chọn khối lớp hiện tại để hoàn tất tài khoản học sinh.</p>}
        </div>

        {error && (
          <Alert id="auth-error" severity="error" role="alert" sx={{ mb: 2, borderRadius: 2 }}>
            {error}
          </Alert>
        )}
        {success && <Alert severity="success" role="status" sx={{ mb: 3, borderRadius: 2 }}>{success}</Alert>}

        {authView === 'login' && <Box component="form" onSubmit={handleLogin} noValidate aria-busy={loading} aria-describedby={error ? 'auth-error' : undefined}>
          <label className="student-auth-control-label" htmlFor="email">Email</label>
          <TextField
            required
            fullWidth
            id="email"
            placeholder="Nhập email của em"
            name="email"
            type="email"
            autoComplete="username"
            inputRef={loginEmailInput}
            error={hasLoginEmailError}
            helperText={hasLoginEmailError ? 'Email không đúng định dạng' : undefined}
            slotProps={{
              htmlInput: { autoCapitalize: 'none', spellCheck: false },
              input: { startAdornment: <InputAdornment position="start"><StudyIcon name="person-outline" size={18} color="#66568C" /></InputAdornment> },
            }}
            value={email}
            disabled={loading}
            onChange={(e) => {
              setEmail(e.target.value);
              if (!hasInvalidLoginEmail(e.target)) setHasLoginEmailError(false);
            }}
          />
          <Box component="label" className="student-auth-control-label" htmlFor="password" sx={{ mt: 1.25 }}>Mật khẩu</Box>
          <TextField
            required
            fullWidth
            name="password"
            placeholder="Nhập mật khẩu của em"
            type={showPassword ? 'text' : 'password'}
            id="password"
            autoComplete="current-password"
            value={password}
            disabled={loading}
            onChange={(e) => setPassword(e.target.value)}
            slotProps={{
              input: {
                startAdornment: <InputAdornment position="start"><StudyIcon name="lock-closed-outline" size={18} color="#66568C" /></InputAdornment>,
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiển thị mật khẩu'}
                      type="button"
                      disabled={loading}
                      onClick={() => setShowPassword(!showPassword)}
                      edge="end"
                      sx={{ width: 44, height: 44 }}
                    >
                      <StudyIcon name={showPassword ? "eye-off-outline" : "eye-outline"} size={22} color="#66568C" />
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />

          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1, mb: 1.25 }}>
            <Button data-cy="forgot-password" type="button" disabled={loading} onClick={() => { googlePopup.current?.abort(); setAuthView('request-reset'); setHasLoginEmailError(false); setError(null); setSuccess(null); }} sx={{ textTransform: 'none', minHeight: 44 }}>
              Quên mật khẩu?
            </Button>
          </Box>
          <Button
            type="submit"
            fullWidth
            variant="contained"
            color="primary"
            size="large"
            disabled={loading}
            aria-busy={loading}
            endIcon={loading ? <CircularProgress size={20} color="inherit" aria-hidden /> : <StudyIcon name="arrow-forward" size={18} />}
            sx={{ height: 48, minHeight: 48, px: 2, py: 0, fontSize: '1rem', fontWeight: 800 }}
          >
            {loading ? 'Đang xác thực...' : 'Đăng nhập'}
          </Button>
          <Typography variant="body2" sx={{ mt: 0.75, mb: 1, textAlign: 'center', color: '#475569' }}>
            Chưa có tài khoản?{' '}
            <Button
              data-cy="open-register"
              type="button"
              disabled={loading}
              onClick={() => { googlePopup.current?.abort(); setAuthView('register'); setHasLoginEmailError(false); setError(null); setSuccess(null); }}
              sx={{ textTransform: 'none', minWidth: 44, minHeight: 44, fontWeight: 800 }}
            >
              Đăng ký ngay
            </Button>
          </Typography>
        </Box>}

        {authView === 'register' && <Box component="form" onSubmit={handleRegister} noValidate>
          <TextField
            data-cy="register-name"
            margin="normal" required fullWidth autoFocus
            id="register-name" label="Họ và tên" name="name" autoComplete="name"
            value={displayName} disabled={loading} onChange={(event) => setDisplayName(event.target.value)}
          />
          <TextField
            data-cy="register-email"
            margin="normal" required fullWidth
            id="register-email" label="Email đăng nhập" name="email" type="email" autoComplete="email"
            value={email} disabled={loading} onChange={(event) => setEmail(event.target.value)}
          />
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: requestedRole ? "1fr" : "repeat(2, minmax(0, 1fr))" }, gap: { xs: 0, sm: 1.5 } }}>
          <TextField
            data-cy="register-phone"
            margin="normal" required fullWidth
            id="register-phone" label="Số điện thoại" name="tel" type="tel" autoComplete="tel"
            value={phoneNumber} disabled={loading} onChange={(event) => setPhoneNumber(event.target.value)}
          />
          {!requestedRole && <TextField
            data-cy="register-grade"
            margin="normal" required fullWidth select
            id="register-grade" label="Khối lớp" name="gradeLevel"
            slotProps={{ select: { native: true } }}
            value={gradeLevel} disabled={loading} onChange={(event) => setGradeLevel(event.target.value)}
          >
            {[1, 2, 3, 4, 5].map((grade) => <option key={grade} value={String(grade)}>Lớp {grade}</option>)}
          </TextField>}
          </Box>
          <TextField
            data-cy="register-gender"
            margin="normal" required fullWidth select
            id="register-gender" label="Giới tính" name="gender"
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
            value={gender} disabled={loading} onChange={(event) => setGender(event.target.value as typeof gender)}
          >
            <option value="" disabled hidden>Chọn giới tính</option>
            <option value="MALE">Nam</option>
            <option value="FEMALE">Nữ</option>
            <option value="OTHER">Khác</option>
          </TextField>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" }, gap: { xs: 0, sm: 1.5 } }}>
          <TextField
            data-cy="register-password"
            margin="normal" required fullWidth
            id="register-password" label="Mật khẩu" name="new-password" type="password" autoComplete="new-password"
            slotProps={{ htmlInput: { minLength: 8, maxLength: 72 } }}
            helperText="Từ 8 đến 72 ký tự"
            value={registerPassword} disabled={loading} onChange={(event) => setRegisterPassword(event.target.value)}
          />
          <TextField
            data-cy="register-confirm-password"
            margin="normal" required fullWidth
            id="register-confirm-password" label="Nhập lại mật khẩu" name="confirm-password" type="password" autoComplete="new-password"
            value={confirmRegisterPassword} disabled={loading} onChange={(event) => setConfirmRegisterPassword(event.target.value)}
          />
          </Box>
          <Button data-cy="submit-register" type="submit" fullWidth variant="contained" size="large" disabled={loading} aria-busy={loading} startIcon={loading ? <CircularProgress size={20} color="inherit" aria-hidden /> : undefined} sx={{ mt: 2, py: 1.4 }}>
            {loading ? 'Đang tạo tài khoản…' : 'Tạo tài khoản'}
          </Button>
          <Button data-cy="back-to-login-from-register" type="button" fullWidth disabled={loading} onClick={() => { setAuthView('login'); setError(null); setSuccess(null); }} sx={{ mt: 1, textTransform: 'none' }}>
            Đã có tài khoản? Đăng nhập
          </Button>
        </Box>}

        {authView === 'request-reset' && <Box component="form" onSubmit={handleRequestPasswordReset} noValidate>
          <TextField
            data-cy="reset-email"
            margin="normal" required fullWidth autoFocus
            id="reset-email" label="Email đã đăng ký" name="email" type="email" autoComplete="email"
            value={email} disabled={loading || checkingResetAccount} onChange={(event) => setEmail(event.target.value)}
            slotProps={{ htmlInput: { readOnly: Boolean(accountResetEmail) } }}
          />
          <Button data-cy="send-reset-code" type="submit" fullWidth variant="contained" size="large" disabled={loading || checkingResetAccount} aria-busy={loading} startIcon={loading ? <CircularProgress size={20} color="inherit" aria-hidden /> : undefined} sx={{ mt: 2, py: 1.4 }}>
            {loading ? 'Đang gửi mã…' : 'Gửi mã xác nhận'}
          </Button>
          <Button data-cy="back-to-login" type="button" fullWidth disabled={loading} onClick={() => {
            if (resetFromAccount && tokenStore.hasTokens()) window.location.assign('/study/account');
            else {
              if (resetFromAccount) navigate('/login', { replace: true });
              setAuthView('login'); setError(null); setSuccess(null);
            }
          }} sx={{ mt: 1, textTransform: 'none' }}>
            {resetFromAccount && tokenStore.hasTokens() ? 'Quay lại hồ sơ' : 'Quay lại đăng nhập'}
          </Button>
        </Box>}

        {authView === 'confirm-reset' && <Box component="form" onSubmit={handleConfirmPasswordReset} noValidate>
          <Typography variant="body2" sx={{ mt: 1, color: '#475569' }}>Nhập mã 6 chữ số đã gửi đến {email} và chọn mật khẩu mới.</Typography>
          <TextField
            data-cy="reset-code"
            margin="normal" required fullWidth autoFocus
            id="reset-code" label="Mã xác nhận 6 chữ số" name="code" type="text"
            autoComplete="one-time-code" slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6 } }}
            value={resetCode} disabled={loading} onChange={(event) => setResetCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
          />
          <TextField
            data-cy="new-password"
            margin="normal" required fullWidth
            id="new-password" label="Mật khẩu mới" name="newPassword" type="password" autoComplete="new-password"
            slotProps={{ htmlInput: { minLength: 8 } }} value={newPassword} disabled={loading}
            onChange={(event) => setNewPassword(event.target.value)} helperText="Ít nhất 8 ký tự"
          />
          <Button data-cy="confirm-password-reset" type="submit" fullWidth variant="contained" size="large" disabled={loading} aria-busy={loading} startIcon={loading ? <CircularProgress size={20} color="inherit" aria-hidden /> : undefined} sx={{ mt: 2, py: 1.4 }}>
            {loading ? 'Đang đổi mật khẩu…' : 'Xác nhận và đổi mật khẩu'}
          </Button>
          <Button type="button" fullWidth disabled={loading} onClick={() => { setAuthView('request-reset'); setError(null); setSuccess(null); }} sx={{ mt: 1, textTransform: 'none' }}>
            {accountResetEmail ? 'Gửi lại mã' : 'Gửi mã đến email khác'}
          </Button>
        </Box>}

        {authView === 'social-student-setup' && <Box component="form" onSubmit={handleSocialStudentSetup} noValidate>
          <TextField
            margin="normal" required fullWidth select id="google-student-grade" label="Khối lớp"
            slotProps={{ select: { native: true } }}
            value={socialSetupGrade} disabled={loading}
            onChange={(event) => setSocialSetupGrade(event.target.value)}
          >
            {[1, 2, 3, 4, 5].map((grade) => <option key={grade} value={String(grade)}>Lớp {grade}</option>)}
          </TextField>
          <Button type="submit" fullWidth variant="contained" size="large" disabled={loading} aria-busy={loading} startIcon={loading ? <CircularProgress size={20} color="inherit" aria-hidden /> : undefined} sx={{ mt: 2, py: 1.4 }}>
            {loading ? 'Đang mở trang học sinh…' : 'Tiếp tục vào trang học sinh'}
          </Button>
          <Button type="button" fullWidth disabled={loading} onClick={() => { setSocialSetup(undefined); setAuthView('login'); setError(null); setSuccess(null); }} sx={{ mt: 1, textTransform: 'none' }}>
            Quay lại đăng nhập
          </Button>
        </Box>}

        {authView === 'login' && (googleConfigured || androidGoogleAvailable) && <Box sx={{ mb: 1.5 }}>
          <Divider sx={{ mb: 2.5, color: 'text.secondary', fontSize: '0.875rem' }}>Hoặc</Divider>
          <Box sx={{ display: 'grid', justifyItems: 'center', gap: 1.25, minWidth: 0 }}>
            <Button type="button" variant="outlined" fullWidth disabled={loading} onClick={() => void handleGoogleLogin()}
              startIcon={<img src="/ui/google-g.png" alt="" width={18} height={18} style={{ objectFit: 'contain' }} />}
              sx={{ maxWidth: 400, minHeight: 44, textTransform: 'none', bgcolor: '#fff' }}>
              Tiếp tục với Google
            </Button>
            {waitingForGoogle && <Button type="button" onClick={() => googlePopup.current?.abort()}>
              Hủy đăng nhập Google
            </Button>}

          </Box>
        </Box>}

        {/* Developer Demo Tools — Rendered ONLY when VITE_SHOW_DEV_TOOLS=true */}
        {showDevTools && (
          <Box sx={{ mt: 3 }}>
            <Accordion sx={{ bgcolor: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '12px !important', '&:before': { display: 'none' } }}>
              <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <DeveloperModeIcon sx={{ fontSize: 18, color: '#D97706' }} />
                  <Typography variant="caption" sx={{ fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                    Kiểm thử nhanh (Dev Demo)
                  </Typography>
                </Box>
              </AccordionSummary>
              <AccordionDetails>
                <Typography variant="caption" sx={{ color: '#64748B', display: 'block', mb: 1.5 }}>
                  Chọn vai trò để điền nhanh thông tin thử nghiệm:
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  <Chip
                    label="Tài khoản Học sinh mẫu"
                    onClick={() => fillCredentials('minh.student@mathvision.local', '123')}
                    size="small"
                    color="primary"
                    variant="outlined"
                    sx={{ cursor: 'pointer', fontWeight: 700 }}
                  />
                  <Chip
                    label="Tài khoản Giáo viên mẫu"
                    onClick={() => fillCredentials('lan.teacher@mathvision.local', '123')}
                    size="small"
                    color="success"
                    variant="outlined"
                    sx={{ cursor: 'pointer', fontWeight: 700 }}
                  />
                  <Chip
                    label="Tài khoản Quản trị mẫu"
                    onClick={() => fillCredentials('admin.demo@mathvision.local', '123')}
                    size="small"
                    color="secondary"
                    variant="outlined"
                    sx={{ cursor: 'pointer', fontWeight: 700 }}
                  />
                </Box>
              </AccordionDetails>
            </Accordion>
          </Box>
        )}
        <div className="student-auth-note">
          <StudyIcon name="shield-checkmark-outline" size={20} />
          <span>Thông tin của em được bảo vệ tại MathVisionKid.</span>
        </div>
        {authView === 'login' && (
          <Typography variant="caption" sx={{ mt: 1.25, textAlign: 'center', color: '#64748B', display: 'block' }}>
            Bạn là giáo viên?{' '}
            <Button type="button" size="small" onClick={() => navigate('/login?role=TEACHER')} sx={{ textTransform: 'none', fontWeight: 700, p: 0, minWidth: 'auto' }}>
              Đăng nhập Giáo viên
            </Button>
          </Typography>
        )}
          </Box>
        </div>
      </div>
    </main>
  );
};

export default LoginPage;
