import React, { useEffect, useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import {
  AppBar,
  Toolbar,
  Typography,
  Button,
  Box,
  Container,
  Avatar,
  IconButton,
  Tooltip,
  Chip,
  Divider,
} from '@mui/material';
import { Outlet, Link as RouterLink, useNavigate, useLocation } from 'react-router-dom';
import LogoutIcon from '@mui/icons-material/Logout';
import SchoolIcon from '@mui/icons-material/School';
import DeveloperModeIcon from '@mui/icons-material/DeveloperMode';
import { RoleBadge } from '../common/RoleBadge';
import { authService, type UserProfile } from '../../services/authService';
import { tokenStore } from '../../services/apiClient';
import { appConfig, showDevTools } from '../../config/runtime';

const LANDING_SECTIONS = [
  { id: 'phuong-phap', label: 'Cách bé học' },
  { id: 'so-sanh', label: 'Điểm khác biệt' },
  { id: 'an-toan', label: 'An toàn và riêng tư' },
] as const;

export const PortalLayout: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [checkingSession, setCheckingSession] = useState(tokenStore.hasTokens);
  const [activeLandingSection, setActiveLandingSection] = useState('');
  const landingHeaderRef = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const location = typeof useLocation === 'function' ? useLocation() : null;
  const isLandingPage = location ? location.pathname === '/' : (typeof window !== 'undefined' ? window.location.pathname === '/' : true);

  useEffect(() => {
    let active = true;
    let version = 0;
    const updateSession = () => {
      const request = ++version;
      setUser(null);
      const session = tokenStore.getSessionId();
      setCheckingSession(Boolean(session));
      if (session) {
        authService
          .getMe()
          .then((profile) => {
            if (active && request === version && session === tokenStore.getSessionId()) setUser(profile);
          })
          .catch((error) => {
            if (
              active &&
              request === version &&
              session === tokenStore.getSessionId() &&
              isAxiosError(error) &&
              error.response?.status === 401
            ) {
              tokenStore.clearTokens();
            }
          })
          .finally(() => {
            if (active && request === version && session === tokenStore.getSessionId()) setCheckingSession(false);
          });
      }
    };
    window.addEventListener('portal_auth_changed', updateSession);
    updateSession();
    return () => {
      active = false;
      window.removeEventListener('portal_auth_changed', updateSession);
    };
  }, []);

  const handleLogout = () => {
    navigate('/logout');
  };

  const isStudent = user && (user.role || '').toUpperCase().replace('ROLE_', '') === 'STUDENT';
  const isTeacher = user && (user.role || '').toUpperCase().replace('ROLE_', '') === 'TEACHER';
  const isAdmin = user && (user.role || '').toUpperCase().replace('ROLE_', '') === 'ADMIN';

  useEffect(() => {
    if (isLandingPage && isStudent) window.location.replace('/study/');
  }, [isLandingPage, isStudent]);

  useEffect(() => {
    if (!isLandingPage) return;
    const restore = (event: PageTransitionEvent) => {
      // A cached Portal document can predate the current Student session.
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, [isLandingPage]);

  const showLanding = isLandingPage && !checkingSession && !isStudent && !isAdmin;
  useEffect(() => {
    if (!showLanding) return;

    let scrollTimer: number | undefined;
    const sectionElements = LANDING_SECTIONS.map(({ id }) => document.getElementById(id));
    const syncFromHash = () => {
      window.clearTimeout(scrollTimer);
      setActiveLandingSection(window.location.hash.slice(1));
    };

    const syncFromScroll = () => {
      const headerBottom = landingHeaderRef.current?.getBoundingClientRect().bottom;
      if (headerBottom === undefined || window.location.pathname !== '/') return;

      const readingLine = headerBottom + 12;
      const activeSection = sectionElements.find((section) => {
        if (!section) return false;
        const { top, bottom } = section.getBoundingClientRect();
        return top <= readingLine && bottom > readingLine;
      });
      const url = new URL(window.location.href);
      const currentId = url.hash.slice(1);
      const nextId = activeSection?.id ?? '';

      setActiveLandingSection(nextId);
      // Keep non-menu links (such as the math demo) until a menu section is reached.
      if (nextId === currentId || (!nextId && !LANDING_SECTIONS.some(({ id }) => id === currentId))) return;
      url.hash = nextId;
      window.history.replaceState(window.history.state, '', url);
    };

    const queueScrollSync = () => {
      window.clearTimeout(scrollTimer);
      // Wait for scrolling to settle so link clicks can pass intermediate sections.
      scrollTimer = window.setTimeout(syncFromScroll, 150);
    };

    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('scroll', queueScrollSync, { passive: true });
    window.addEventListener('resize', queueScrollSync);
    return () => {
      window.clearTimeout(scrollTimer);
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('scroll', queueScrollSync);
      window.removeEventListener('resize', queueScrollSync);
    };
  }, [showLanding]);

  if (isLandingPage && (checkingSession || isStudent)) {
    return (
      <Box role="status" sx={{ textAlign: 'center', py: 8, px: 2 }}>
        <Typography>Đang xác minh tài khoản…</Typography>
      </Box>
    );
  }

  if (isLandingPage && isAdmin) return <Outlet context={{ user }} />;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', bgcolor: 'background.default' }}>
      <a href="#main-content" className="skip-link">
        Đến nội dung chính
      </a>

      {/* Role Portal Entry Switcher */}
      <Box
        component="nav"
        aria-label="Chọn cổng vai trò"
        sx={{
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid #E6E8F0',
          position: 'sticky',
          top: 0,
          zIndex: 1150,
          width: '100%',
        }}
      >
        <Container
          maxWidth="xl"
          sx={{
            px: { xs: 1.5, sm: 3, md: 4 },
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
            minHeight: 44,
            overflowX: 'auto',
            scrollbarWidth: 'none',
            '&::-webkit-scrollbar': { display: 'none' },
          }}
        >
          <Typography
            variant="caption"
            sx={{
              color: '#5B6078',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              display: { xs: 'none', sm: 'inline' },
            }}
          >
            Cổng hệ thống:
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
            <Button
              component={RouterLink}
              to={isStudent ? '/student' : '/login?role=STUDENT'}
              size="small"
              aria-current={!location?.pathname.startsWith('/teacher') && !location?.pathname.startsWith('/admin') ? 'page' : undefined}
              sx={{
                minHeight: 40,
                px: 1.5,
                borderRadius: '10px',
                fontWeight: 700,
                fontSize: '0.8125rem',
                whiteSpace: 'nowrap',
                textTransform: 'none',
                color: !location?.pathname.startsWith('/teacher') && !location?.pathname.startsWith('/admin') ? '#3B24B8' : '#171A2E',
                bgcolor: !location?.pathname.startsWith('/teacher') && !location?.pathname.startsWith('/admin') ? '#EEEBFD' : 'transparent',
                '&:hover': { bgcolor: '#EEEBFD', color: '#3B24B8' },
                '&:focus-visible': { outline: '2px solid #4A2BD0', outlineOffset: '2px' },
              }}
            >
              Học sinh
            </Button>
            {isTeacher ? (
              <Button
                component={RouterLink}
                to="/teacher-entry"
                size="small"
                aria-current={location?.pathname.startsWith('/teacher') ? 'page' : undefined}
                sx={{
                  minHeight: 40,
                  px: 1.5,
                  borderRadius: '10px',
                  fontWeight: 700,
                  fontSize: '0.8125rem',
                  whiteSpace: 'nowrap',
                  textTransform: 'none',
                  color: location?.pathname.startsWith('/teacher') ? '#3B24B8' : '#171A2E',
                  bgcolor: location?.pathname.startsWith('/teacher') ? '#EEEBFD' : 'transparent',
                  '&:hover': { bgcolor: '#EEEBFD', color: '#3B24B8' },
                  '&:focus-visible': { outline: '2px solid #4A2BD0', outlineOffset: '2px' },
                }}
              >
                Giáo viên
              </Button>
            ) : (
              <Button
                component="a"
                href={appConfig?.teacherOrigin ? `${appConfig.teacherOrigin}/login` : '/teacher-entry'}
                size="small"
                sx={{
                  minHeight: 40,
                  px: 1.5,
                  borderRadius: '10px',
                  fontWeight: 700,
                  fontSize: '0.8125rem',
                  whiteSpace: 'nowrap',
                  textTransform: 'none',
                  color: '#171A2E',
                  '&:hover': { bgcolor: '#EEEBFD', color: '#3B24B8' },
                  '&:focus-visible': { outline: '2px solid #4A2BD0', outlineOffset: '2px' },
                }}
              >
                Giáo viên
              </Button>
            )}
            {isAdmin ? (
              <Button
                component={RouterLink}
                to="/admin-entry"
                size="small"
                aria-current={location?.pathname.startsWith('/admin') ? 'page' : undefined}
                sx={{
                  minHeight: 40,
                  px: 1.5,
                  borderRadius: '10px',
                  fontWeight: 700,
                  fontSize: '0.8125rem',
                  whiteSpace: 'nowrap',
                  textTransform: 'none',
                  color: location?.pathname.startsWith('/admin') ? '#3B24B8' : '#171A2E',
                  bgcolor: location?.pathname.startsWith('/admin') ? '#EEEBFD' : 'transparent',
                  '&:hover': { bgcolor: '#EEEBFD', color: '#3B24B8' },
                  '&:focus-visible': { outline: '2px solid #4A2BD0', outlineOffset: '2px' },
                }}
              >
                Quản trị
              </Button>
            ) : (
              <Button
                component="a"
                href={appConfig?.adminOrigin ? `${appConfig.adminOrigin}/login` : '/admin-entry'}
                size="small"
                sx={{
                  minHeight: 40,
                  px: 1.5,
                  borderRadius: '10px',
                  fontWeight: 700,
                  fontSize: '0.8125rem',
                  whiteSpace: 'nowrap',
                  textTransform: 'none',
                  color: '#171A2E',
                  '&:hover': { bgcolor: '#EEEBFD', color: '#3B24B8' },
                  '&:focus-visible': { outline: '2px solid #4A2BD0', outlineOffset: '2px' },
                }}
              >
                Quản trị
              </Button>
            )}
          </Box>
        </Container>
      </Box>

      {/* Top Banner / Announcement — Kid Safety & Pedagogical Standard (hidden to match video 100%) */}
      <Box
        sx={{
          display: 'none',
          bgcolor: '#0F172A',
          color: '#F8FAFC',
          py: 0.85,
          px: 2,
          fontSize: '0.8125rem',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          position: 'relative',
          zIndex: 1101,
        }}
      >
        <Container maxWidth="xl" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5 }}>
          <Chip
            size="small"
            icon={
              <Box
                component="span"
                aria-hidden="true"
                sx={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ml: 0.5, color: '#FBBF24' }}
              >
                ★
              </Box>
            }
            label="TIÊU CHUẨN SƯ PHẠM TIỂU HỌC"
            sx={{
              height: 22,
              bgcolor: 'rgba(255, 255, 255, 0.09)',
              color: '#F1F5F9',
              fontWeight: 800,
              fontSize: '0.68rem',
              letterSpacing: '0.04em',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: 1,
              '& .MuiChip-icon': { ml: 0.8 },
              '& .MuiChip-label': { px: 0.8 },
            }}
          />
          <Typography
            variant="caption"
            sx={{
              color: '#E2E8F0',
              fontWeight: 600,
              fontSize: '0.8125rem',
              display: { xs: 'none', sm: 'inline' },
            }}
          >
            Bảo vệ quyền riêng tư học sinh & ứng dụng AI gợi mở tư duy cho giáo dục tiểu học Việt Nam
          </Typography>
        </Container>
      </Box>

      {/* Main Navbar */}
      {isLandingPage ? (
        <Box
          component="header"
          ref={landingHeaderRef}
          sx={{
            position: 'fixed',
            top: 'calc(48px + env(safe-area-inset-top, 0px))',
            left: 0,
            right: 0,
            zIndex: 1100,
            pointerEvents: 'none',
          }}
        >
          <Box
            sx={{
              pointerEvents: 'auto',
              width: 'var(--mvk-page-width)',
              mx: 'auto',
              minHeight: { xs: 56, sm: 68 },
              borderRadius: '999px',
              background: 'rgba(255, 255, 255, 0.78)',
              backdropFilter: 'blur(20px) saturate(1.8)',
              boxShadow: '0 10px 40px rgba(15, 27, 61, 0.1), inset 0 0 0 1px #FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              pl: { xs: '10px', sm: '20px' },
              pr: { xs: '8px', sm: '14px' },
              py: '8px',
            }}
          >
            <Box
              component={RouterLink}
              to="/"
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: { xs: '7px', sm: '13px' },
                textDecoration: 'none',
                color: '#0F1B3D',
                minWidth: 0,
              }}
            >
              <Box
                component="svg"
                viewBox="0 0 40 40"
                aria-hidden="true"
                sx={{
                  width: { xs: 34, sm: 44 },
                  height: { xs: 34, sm: 44 },
                  flexShrink: 0,
                  filter: 'drop-shadow(0 6px 10px rgba(37, 99, 235, 0.35))',
                }}
              >
                <defs>
                  <linearGradient id="mvkNavLogoGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#4F46E5" />
                    <stop offset="0.6" stopColor="#2563EB" />
                    <stop offset="1" stopColor="#0EA5E9" />
                  </linearGradient>
                </defs>
                <rect width="40" height="40" rx="13" fill="url(#mvkNavLogoGrad)" />
                <rect x="8" y="8" width="10.5" height="10.5" rx="3.2" fill="#FFFFFF" />
                <rect x="21.5" y="8" width="10.5" height="10.5" rx="3.2" fill="#FFC857" />
                <rect x="8" y="21.5" width="10.5" height="10.5" rx="3.2" fill="#FFFFFF" opacity="0.55" />
                <path d="M26.7 21.5l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" fill="#FFFFFF" />
              </Box>
              <Typography
                component="span"
                sx={{
                  fontSize: { xs: 'clamp(14px, 4.5vw, 20px)', sm: '22px' },
                  fontWeight: 800,
                  letterSpacing: '-0.03em',
                  color: '#0F1B3D',
                  whiteSpace: 'nowrap',
                }}
              >
                MathVisionKids
              </Typography>
            </Box>

            <Box
              component="nav"
              aria-label="Điều hướng chính"
              sx={{
                display: { xs: 'none', md: 'flex' },
                alignItems: 'center',
                gap: 'clamp(12px, 2.2vw, 34px)',
              }}
            >
              {LANDING_SECTIONS.map(({ id, label }) => (
                <Box
                  key={id}
                  component="a"
                  href={`#${id}`}
                  aria-current={activeLandingSection === id ? 'location' : undefined}
                  sx={{
                    textDecoration: 'none',
                    color: '#5B6785',
                    fontWeight: 700,
                    fontSize: '17px',
                    whiteSpace: 'nowrap',
                    transition: 'color 160ms ease',
                    '&:hover': { color: '#0F1B3D' },
                    '&[aria-current="location"]': {
                      color: '#3730A3',
                      textDecoration: 'underline',
                      textDecorationThickness: '2px',
                      textUnderlineOffset: '6px',
                    },
                  }}
                >
                  {label}
                </Box>
              ))}
            </Box>

            <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0.25, sm: 1 }, flexShrink: 0 }}>
              {user && (
                <Tooltip title="Đăng xuất">
                  <IconButton onClick={handleLogout} aria-label="Đăng xuất" sx={{ color: '#64748B' }}>
                    <LogoutIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              {user ? (
                <Button
                  component={RouterLink}
                  to={isStudent ? '/student' : isTeacher ? '/teacher-entry' : isAdmin ? '/admin' : '/login'}
                  sx={{
                    px: { xs: '10px', sm: '24px' },
                    py: '11px',
                    borderRadius: '999px',
                    bgcolor: '#0F1B3D',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: { xs: '13px', sm: '16px' },
                    textTransform: 'none',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 12px 30px rgba(15, 27, 61, 0.28)',
                    '&:hover': {
                      background: 'linear-gradient(100deg, #4F46E5, #2563EB)',
                    },
                  }}
                >
                  Vào lớp học
                </Button>
              ) : (
                <Button
                  component={RouterLink}
                  to="/login"
                  sx={{
                    px: { xs: '10px', sm: '24px' },
                    py: '11px',
                    borderRadius: '999px',
                    bgcolor: '#0F1B3D',
                    color: '#FFFFFF',
                    fontWeight: 700,
                    fontSize: { xs: '13px', sm: '16px' },
                    textTransform: 'none',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 12px 30px rgba(15, 27, 61, 0.28)',
                    transition: 'transform 250ms ease, box-shadow 250ms ease, background 250ms ease',
                    '&:hover': {
                      transform: 'translateY(-2px)',
                      boxShadow: '0 18px 40px rgba(37, 99, 235, 0.4)',
                      background: 'linear-gradient(100deg, #4F46E5, #2563EB)',
                    },
                  }}
                >
                  Đăng nhập
                </Button>
              )}
            </Box>
          </Box>
        </Box>
      ) : (
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'divider',
          zIndex: 1100,
        }}
      >
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, md: 4 } }}>
          <Toolbar disableGutters sx={{ justifyContent: 'space-between', height: { xs: 64, sm: 74 }, gap: 1 }}>
            {/* Brand Logo & Name */}
            <Box
              component={RouterLink}
              to="/"
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: { xs: 0.75, sm: 1.5 },
                minWidth: 0,
                textDecoration: 'none',
                transition: 'transform 160ms ease, opacity 160ms ease',
                '&:hover': { transform: 'scale(1.02)' },
                '&:active': { transform: 'scale(0.98)' },
                '@media (prefers-reduced-motion: reduce)': { transition: 'none', '&:hover, &:active': { transform: 'none' } },
              }}
            >
              <Box
                component="img"
                src="/ui/robot-mascot.webp"
                alt="Robot MathVisionKid"
                sx={{
                  width: { xs: 32, sm: 42 },
                  height: { xs: 32, sm: 42 },
                  objectFit: 'contain',
                }}
              />
              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography
                    variant="h6"
                    sx={{
                      color: '#0F172A',
                      fontWeight: 900,
                      lineHeight: 1.15,
                      fontSize: { xs: '1.15rem', sm: '1.45rem' },
                      letterSpacing: '-0.025em',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.5,
                    }}
                  >
                    <Box component="span" sx={{ color: '#2563EB', fontWeight: 900, fontStyle: 'italic' }}>∑</Box> MathVisionKids
                  </Typography>
                  <Chip
                    label="Tiểu học"
                    size="small"
                    sx={{
                      display: { xs: 'none', sm: 'inline-flex' },
                      height: 24,
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      bgcolor: '#EFF6FF',
                      color: '#2563EB',
                      borderRadius: 1.5,
                      border: '1px solid #BFDBFE',
                    }}
                  />
                </Box>
                <Typography
                  variant="caption"
                  sx={{ color: '#64748B', display: { xs: 'none', sm: 'block' }, fontWeight: 700, fontSize: '0.82rem', letterSpacing: '-0.01em' }}
                >
                  Trợ lý số học viết tay & gia sư thông minh
                </Typography>
              </Box>
            </Box>

            {/* In-page navigation (only visible on landing page on desktop) */}
            {isLandingPage && (
              <Box
                sx={{
                  display: { xs: 'none', md: user ? 'none' : 'flex', lg: 'flex' },
                  alignItems: 'center',
                  gap: 0.75,
                }}
              >
                <Button
                  component="a"
                  href="#phuong-phap"
                  size="small"
                  sx={{
                    color: '#475569',
                    fontWeight: 700,
                    fontSize: '0.98rem',
                    borderRadius: 2,
                    px: 2,
                    minHeight: 40,
                    whiteSpace: 'nowrap',
                    transition: 'color 160ms ease, background-color 160ms ease',
                    '&:hover': { color: '#2563EB', bgcolor: 'rgba(37, 99, 235, 0.06)' },
                  }}
                >
                  Cách bé học
                </Button>
                <Button
                  component="a"
                  href="#so-sanh"
                  size="small"
                  sx={{
                    color: '#475569',
                    fontWeight: 700,
                    fontSize: '0.98rem',
                    borderRadius: 2,
                    px: 2,
                    minHeight: 40,
                    whiteSpace: 'nowrap',
                    transition: 'color 160ms ease, background-color 160ms ease',
                    '&:hover': { color: '#2563EB', bgcolor: 'rgba(37, 99, 235, 0.06)' },
                  }}
                >
                  Điểm khác biệt
                </Button>
                <Button
                  component="a"
                  href="#an-toan"
                  size="small"
                  sx={{
                    color: '#475569',
                    fontWeight: 700,
                    fontSize: '0.98rem',
                    borderRadius: 2,
                    px: 2,
                    minHeight: 40,
                    whiteSpace: 'nowrap',
                    transition: 'color 160ms ease, background-color 160ms ease',
                    '&:hover': { color: '#2563EB', bgcolor: 'rgba(37, 99, 235, 0.06)' },
                  }}
                >
                  An toàn và riêng tư
                </Button>
              </Box>
            )}

            {/* Right Action & Auth Area */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              {showDevTools && (
                <Button
                  component={RouterLink}
                  to="/dev/mobile"
                  startIcon={<DeveloperModeIcon />}
                  color="warning"
                  size="small"
                  sx={{ fontWeight: 700, borderRadius: 2 }}
                >
                  Dev Tools
                </Button>
              )}

              {/* User profile or Login CTA */}
              {user ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  {isStudent && (
                    <Button
                      component={RouterLink}
                      to="/student"
                      variant="contained"
                      color="primary"
                      size="small"
                      startIcon={<SchoolIcon />}
                      sx={{
                        display: { xs: 'none', sm: 'inline-flex' },
                        whiteSpace: 'nowrap',
                        fontWeight: 800,
                        borderRadius: 2.5,
                      }}
                    >
                      Bài học của tôi
                    </Button>
                  )}
                  {isTeacher && (
                    <Button
                      component={RouterLink}
                      to="/teacher-entry"
                      variant="outlined"
                      size="small"
                      startIcon={
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                        </svg>
                      }
                      sx={{ display: { xs: 'none', sm: 'inline-flex' }, whiteSpace: 'nowrap', fontWeight: 800 }}
                    >
                      Vào lớp giảng dạy
                    </Button>
                  )}
                  {isAdmin && (
                    <Button
                      component={RouterLink}
                      to="/admin"
                      variant="outlined"
                      size="small"
                      startIcon={
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="3" />
                          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
                        </svg>
                      }
                      sx={{ display: { xs: 'none', sm: 'inline-flex' }, whiteSpace: 'nowrap', fontWeight: 800 }}
                    >
                      Bảng quản trị
                    </Button>
                  )}
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 1.25,
                      bgcolor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      px: 1.5,
                      py: 0.6,
                      borderRadius: 2.5,
                      boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: '#2563EB',
                        width: 32,
                        height: 32,
                        fontSize: '0.85rem',
                        fontWeight: 800,
                      }}
                    >
                      {user.displayName ? user.displayName.charAt(0).toUpperCase() : 'U'}
                    </Avatar>
                    <Box sx={{ display: { xs: 'none', sm: 'block' }, textAlign: 'left' }}>
                      <Typography
                        variant="subtitle2"
                        sx={{ color: '#0F172A', fontWeight: 800, lineHeight: 1.1, fontSize: '0.84rem' }}
                      >
                        {user.displayName}
                      </Typography>
                      <RoleBadge role={user.role} />
                    </Box>
                    <Tooltip title="Đăng xuất khỏi hệ thống">
                      <IconButton onClick={handleLogout} size="small" aria-label="Đăng xuất" sx={{ ml: 0.5, color: '#64748B', '&:hover': { color: '#EF4444' } }}>
                        <LogoutIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Box>
                </Box>
              ) : (
                <Button
                  component={RouterLink}
                  to="/login"
                  variant="contained"
                  color="primary"
                  sx={{
                    fontWeight: 800,
                    fontSize: '0.98rem',
                    px: { xs: 1.75, sm: 3 },
                    minHeight: 44,
                    borderRadius: 2.5,
                    whiteSpace: 'nowrap',
                  }}
                >
                  Đăng nhập
                </Button>
              )}
            </Box>
          </Toolbar>
        </Container>
      </AppBar>
      )}

      {/* Main Content Area */}
      <Box component="main" id="main-content" tabIndex={-1} sx={{ flexGrow: 1, scrollMarginTop: 96 }}>
        <Outlet context={{ user }} />
      </Box>

      {/* Authentic Professional Educational Footer (only for inner portal pages) */}
      {!isLandingPage && (
        <Box
          component="footer"
        sx={{
          pt: 7,
          pb: 5,
          px: 2,
          mt: 'auto',
          bgcolor: '#FFFFFF',
          borderTop: '1px solid #E2E8F0',
        }}
      >
        <Container maxWidth="xl" sx={{ px: { xs: 2, sm: 3, md: 4 } }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '2fr 1fr 1fr' },
              gap: { xs: 4, md: 5 },
              mb: 5,
            }}
          >
            {/* Col 1: Brand & Sứ mệnh */}
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 1.5 }}>
                <Box
                  component="img"
                  src="/ui/robot-logo-badge.webp"
                  alt="Robot MathVisionKid"
                  sx={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
                <Typography variant="h6" sx={{ fontWeight: 900, color: '#0F172A', fontSize: '1.25rem', letterSpacing: '-0.02em' }}>
                  MathVision<span style={{ color: '#2563EB' }}>Kids</span>
                </Typography>
              </Box>
              <Typography variant="body2" sx={{ color: '#475569', lineHeight: 1.65, mb: 2.5, pr: { md: 4 } }}>
                Nền tảng học toán số học và gợi mở tư duy trên trang vở ô ly, thiết kế chuyên biệt cho học sinh tiểu học Việt Nam từ Lớp 1 đến Lớp 5, đồng hành cùng thầy cô và phụ huynh.
              </Typography>
              <Chip
                icon={<span aria-hidden="true" style={{ fontSize: '14px' }}>🛡️</span>}
                label="Bảo vệ quyền riêng tư học sinh theo chuẩn giáo dục"
                variant="outlined"
                sx={{
                  bgcolor: '#F8FAFC',
                  borderColor: '#E2E8F0',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  color: '#334155',
                  borderRadius: 1.5,
                }}
              />
            </Box>

            {/* Năng lực sư phạm */}
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F172A', mb: 2, letterSpacing: '0.04em' }}>
                NĂNG LỰC SƯ PHẠM
              </Typography>
              <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1.25 }}>
                <li>
                  <Typography variant="body2" sx={{ color: '#475569', fontWeight: 600 }}>
                    Nhận diện chữ số & phép tính ô ly
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2" sx={{ color: '#475569', fontWeight: 600 }}>
                    Bảo vệ vùng thông tin cá nhân của bé
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2" sx={{ color: '#475569', fontWeight: 600 }}>
                    Gợi mở từng bước tính · Không làm hộ
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2" sx={{ color: '#475569', fontWeight: 600 }}>
                    Chấm bài theo đợt tự động cho giáo viên
                  </Typography>
                </li>
                <li>
                  <Typography variant="body2" sx={{ color: '#475569', fontWeight: 600 }}>
                    Hàng đợi rà soát sư phạm minh bạch
                  </Typography>
                </li>
              </Box>
            </Box>

            {/* Cam kết đạo đức AI */}
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0F172A', mb: 2, letterSpacing: '0.04em' }}>
                CAM KẾT GIÁO DỤC
              </Typography>
              <Typography variant="body2" sx={{ color: '#475569', lineHeight: 1.6, mb: 1.5 }}>
                MathVision Kids kiên định nguyên tắc: AI là người bạn đồng hành gợi mở, không giải hộ để bé tự tư duy. Mọi thẩm định sư phạm chính thức luôn thuộc về thầy cô giáo.
              </Typography>
              <Typography variant="caption" sx={{ color: '#94A3B8', display: 'block', fontWeight: 600 }}>
                Hỗ trợ trọn vẹn chương trình Toán Lớp 1 đến Lớp 5.
              </Typography>
            </Box>
          </Box>

          <Divider sx={{ borderColor: '#E2E8F0', mb: 3 }} />

          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', sm: 'row' },
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <Typography variant="caption" sx={{ color: '#64748B', fontWeight: 600 }}>
              © 2026 MathVision Kids. Tất cả các quyền được bảo lưu.
            </Typography>
            <Typography variant="caption" sx={{ color: '#94A3B8' }}>
              Nền tảng AI trợ lý toán học tiểu học Việt Nam
            </Typography>
          </Box>
        </Container>
      </Box>
      )}
    </Box>
  );
};

export default PortalLayout;
