import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Box, Button, Container, Typography } from '@mui/material';
import PhotoCameraRoundedIcon from '@mui/icons-material/PhotoCameraRounded';
import DocumentScannerRoundedIcon from '@mui/icons-material/DocumentScannerRounded';
import TipsAndUpdatesRoundedIcon from '@mui/icons-material/TipsAndUpdatesRounded';
import DrawRoundedIcon from '@mui/icons-material/DrawRounded';
import { Link as RouterLink, useOutletContext } from 'react-router-dom';
import type { UserProfile } from '../services/authService';
import { googleConfigured } from '../config/runtime';
import './landingPage.css';

const GRADE_PROBLEMS: Record<number, [number, number]> = {
  1: [38, 7],
  2: [47, 38],
  3: [245, 178],
  4: [3486, 2758],
  5: [12849, 9376],
};

const MARQUEE_ITEMS = [
  'MathVisionKids',
  'Nguyễn Văn Duy Mạnh',
  'Trần Viết Lộc',
  'Trần Hoài Nam',
  'Lê Minh Trường Khả',
  'Phan Quang Hiếu',
];

const FLOW_STEPS = [
  { label: 'Chụp ảnh', Icon: PhotoCameraRoundedIcon },
  { label: 'Nhận diện', Icon: DocumentScannerRoundedIcon },
  { label: 'Gợi ý', Icon: TipsAndUpdatesRoundedIcon },
  { label: 'Tự sửa', Icon: DrawRoundedIcon },
];

export const LandingPage: React.FC = () => {
  const outletContext = useOutletContext<{ user: UserProfile | null } | undefined>();
  const user = outletContext?.user ?? null;

  const [selectedGrade, setSelectedGrade] = useState<number>(3);
  const [compareTab, setCompareTab] = useState<'p1' | 'p2'>('p2');
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [flashKey, setFlashKey] = useState<number>(0);
  const [scanGo, setScanGo] = useState<boolean>(false);
  const [scanned, setScanned] = useState<boolean>(false);
  const [activeK, setActiveK] = useState<number | null>(null);
  const [solved, setSolved] = useState<boolean>(false);
  const [starsCount, setStarsCount] = useState<number>(0);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });

  const landingRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const runIdRef = useRef<number>(0);

  const getDestinationPath = (role?: string) => {
    const normalized = (role || '').toUpperCase().replace('ROLE_', '');
    if (normalized === 'STUDENT') return '/student';
    if (normalized === 'TEACHER') return '/teacher-entry';
    if (normalized === 'ADMIN') return '/admin-entry';
    return '/login';
  };

  const [a, b] = GRADE_PROBLEMS[selectedGrade] || GRADE_PROBLEMS[3];
  const res = a + b;
  const n = String(res).length;
  const wrongStr = String(res - 10).padStart(n, ' ');
  const rightStr = String(res).padStart(n, ' ');
  const aStr = String(a).padStart(n, ' ');
  const bStr = String(b).padStart(n, ' ');
  const totalDigits = String(a).length + String(b).length + wrongStr.trim().length;
  const stepDescriptions = [
    'Bé chụp trang vở. Tên học sinh được che trong ảnh minh họa.',
    `Trợ lý đọc ${totalDigits} chữ số và ghi lại phép tính như bé đã viết.`,
    'Trợ lý khoanh cột chục và hỏi bé đã cộng số nhớ từ hàng đơn vị chưa.',
    solved
      ? `Bé cộng lại ở cột chục và tự sửa kết quả thành ${res}.`
      : 'Bé dùng gợi ý để cộng lại và tự sửa kết quả trong vở.',
  ];

  const A = String(a);
  const B = String(b);
  const a0 = Number(A.slice(-1));
  const b0 = Number(B.slice(-1));
  const a1 = Number(A.slice(-2, -1)) || 0;
  const b1 = Number(B.length > 1 ? B.slice(-2, -1) : 0);
  const u = a0 + b0;

  const hint1 = `Cột đơn vị: ${a0} + ${b0} = ${u}. Con số này có mấy chữ số? Phần “nhớ” cần được ghi ở đâu?`;
  const hint2 = `Sang cột chục, bé đã cộng thêm số nhớ chưa? Thử tính lại ${a1} + ${b1} xem sao.`;

  useLayoutEffect(() => {
    const landing = landingRef.current;
    if (!landing || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-scroll-revealed', '');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -5% 0px' });

    landing.querySelectorAll('[data-scroll-reveal]').forEach((element) => observer.observe(element));
    landing.setAttribute('data-scroll-reveal-ready', '');

    return () => {
      observer.disconnect();
      landing.removeAttribute('data-scroll-reveal-ready');
    };
  }, []);

  useEffect(() => {
    const id = ++runIdRef.current;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        setTimeout(resolve, ms);
      });

    if (reducedMotion) {
      setStep(4);
      setScanned(true);
      setSolved(true);
      setActiveK(null);
      setScanGo(false);
      setStarsCount((c) => (c === 0 ? 1 : c));
      return;
    }

    const loopSequence = async () => {
      while (id === runIdRef.current) {
        setStep(1);
        setScanned(false);
        setSolved(false);
        setActiveK(null);
        setScanGo(false);

        await wait(2300);
        if (id !== runIdRef.current) return;
        setFlashKey((k) => k + 1);

        await wait(700);
        if (id !== runIdRef.current) return;
        setStep(2);
        setScanGo(true);

        await wait(1700);
        if (id !== runIdRef.current) return;
        setScanned(true);

        await wait(2200);
        if (id !== runIdRef.current) return;
        setStep(3);
        setActiveK(1);

        await wait(5200);
        if (id !== runIdRef.current) return;
        await wait(600);
        if (id !== runIdRef.current) return;
        setStep(4);
        setSolved(true);
        setActiveK(null);
        setStarsCount((c) => c + 1);

        await wait(4200);
      }
    };

    void loopSequence();
    return () => {
      runIdRef.current++;
    };
  }, [selectedGrade]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !window.matchMedia('(hover: hover)').matches)
    ) {
      return;
    }
    if (!stageRef.current) return;
    const r = stageRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: -y * 7, ry: x * 10 });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <Box component="div" ref={landingRef} className="mvk-landing">
      {/* ========================================================================= */}
      {/* 1. HERO + INTERACTIVE 4-STEP STAGE                                        */}
      {/* ========================================================================= */}
      <Box
        component="section"
        id="hero"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        sx={{
          position: 'relative',
          overflow: 'clip',
          pt: { xs: '120px', md: '150px' },
          pb: 0,
          textAlign: 'center',
        }}
      >
        <div className="mvk-aur" aria-hidden="true" />
        <div className="mvk-hero-grid" aria-hidden="true" />

        <Container maxWidth={false} disableGutters className="mvk-page-width" sx={{ position: 'relative', zIndex: 2 }}>
          {/* H1 */}
          <Typography
            variant="h1"
            className="mvk-rise"
            sx={{
              fontSize: 'clamp(48px, 8.2vw, 108px)',
              lineHeight: 1.08,
              fontWeight: 800,
              letterSpacing: '-0.035em',
              mt: 0,
              mb: '24px',
              mx: 'auto',
              maxWidth: '10.5em',
              color: '#0F1B3D',
            }}
          >
            Mở vở ô ly,
            <Box component="span" className="mvk-grad">
              học toán từng bước
            </Box>
          </Typography>

          {/* Lead */}
          <Typography
            className="mvk-rise mvk-d2"
            sx={{
              fontSize: 'clamp(19px, 2.2vw, 24px)',
              color: '#4A5573',
              maxWidth: '36em',
              mx: 'auto',
              mb: '34px',
              fontWeight: 600,
              lineHeight: 1.65,
            }}
          >
            Chụp bài toán viết tay, MathVisionKids nhận diện từng chữ số và đưa ra những gợi ý đúng chỗ để bé tự tìm ra lời giải.
          </Typography>

          {/* Primary CTAs */}
          <Box
            className="mvk-rise mvk-d3"
            sx={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'center' }}
          >
            <Button
              component={RouterLink}
              to={user ? getDestinationPath(user.role) : '/login'}
              sx={{
                px: '34px',
                py: '17px',
                borderRadius: '999px',
                bgcolor: '#0F1B3D',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '18px',
                textTransform: 'none',
                width: { xs: '100%', sm: 'auto' },
                boxShadow: '0 12px 30px rgba(15,27,61,0.28)',
                transition: 'transform 250ms ease, box-shadow 250ms ease, background 250ms ease',
                '&:hover': {
                  transform: 'translateY(-3px)',
                  boxShadow: '0 18px 40px rgba(37,99,235,0.4)',
                  background: 'linear-gradient(100deg, #4F46E5, #2563EB)',
                },
              }}
            >
              {user ? 'Vào lớp học' : 'Đăng nhập để bắt đầu'}
            </Button>

            <Button
              component="a"
              href="#bai-mau"
              sx={{
                px: '34px',
                py: '17px',
                borderRadius: '999px',
                bgcolor: 'rgba(255,255,255,0.65)',
                backdropFilter: 'blur(10px)',
                color: '#0F1B3D',
                fontWeight: 700,
                fontSize: '18px',
                textTransform: 'none',
                width: { xs: '100%', sm: 'auto' },
                boxShadow: 'inset 0 0 0 1.5px #CBD5EA',
                '&:hover': {
                  bgcolor: 'rgba(255,255,255,0.85)',
                  boxShadow: 'inset 0 0 0 1.5px #2563EB',
                },
              }}
            >
              Xem cách hoạt động
            </Button>
          </Box>

          {/* Trust Chips */}
          <Box
            component="ul"
            className="mvk-rise mvk-d3"
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px 24px',
              justifyContent: 'center',
              mt: '28px',
              p: 0,
              listStyle: 'none',
              fontSize: '16px',
              fontWeight: 700,
              color: '#4A5573',
            }}
          >
            {[
              'Nhận diện chữ số ô ly Việt Nam',
              'Bảo vệ riêng tư học sinh',
              'Gợi mở, không làm hộ',
              'Chuẩn chương trình Toán 1–5',
            ].map((item) => (
              <Box component="li" key={item} sx={{ display: 'inline-flex', alignItems: 'center' }}>
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{
                    display: 'inline-block',
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    bgcolor: '#12A36B',
                    mr: '9px',
                    boxShadow: '0 0 0 4px #12A36B22',
                  }}
                />
                {item}
              </Box>
            ))}
          </Box>

          {/* Interactive Device Stage: Left AI Hint Explanation + Right Compact Device */}
          <Box
            id="bai-mau"
            ref={stageRef}
            className="mvk-feature-width"
            data-scroll-reveal
            sx={{
              position: 'relative',
              display: 'grid',
              width: '100%',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) clamp(420px, 40vw, 560px)' },
              gap: { xs: '28px', md: 'clamp(28px, 4vw, 60px)' },
              justifyItems: 'center',
              alignItems: 'start',
              perspective: '1400px',
              mt: { xs: '34px', md: '52px' },
              pb: { xs: '40px', md: '64px' },
            }}
          >
            {/* Left Column: Clear Explanation of AI Socratic Hints */}
            <Box sx={{ width: '100%', maxWidth: { xs: 'var(--mvk-demo-width)', md: 760 }, justifySelf: { xs: 'center', md: 'start' }, containerType: { xs: 'inline-size', md: 'normal' }, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <Typography
                variant="h2"
                sx={{
                  fontSize: { xs: 'clamp(18px, 8.4cqi, 36px)', md: 'clamp(44px, 5.2vw, 64px)' },
                  lineHeight: 1.08,
                  whiteSpace: { xs: 'nowrap', md: 'normal' },
                  textWrap: { md: 'balance' },
                  fontWeight: 800,
                  letterSpacing: '-0.035em',
                  color: '#0F1B3D',
                }}
              >
                Gợi ý đúng chỗ bé nhầm
              </Typography>
              <Typography sx={{ maxWidth: '34em', fontSize: { xs: '19px', md: '21px' }, lineHeight: 1.65, color: '#4A5573', fontWeight: 600 }}>
                Trợ lý đọc bài viết tay, che thông tin riêng tư và đặt câu hỏi giúp bé tự sửa từng bước.
              </Typography>

              <ol className="mvk-demo-explanation" aria-label="Các bước của bài mẫu">
                {FLOW_STEPS.map(({ label, Icon }, index) => {
                  const stepNumber = index + 1;
                  return (
                    <li
                      key={label}
                      aria-current={stepNumber === step ? 'step' : undefined}
                    >
                      <span className="mvk-demo-explanation-icon" aria-hidden="true">
                        <Icon />
                        {stepNumber < step && <span className="mvk-demo-explanation-check">✓</span>}
                      </span>
                      <div>
                        <strong>{label}</strong>
                        <p>{stepDescriptions[index]}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Box>

            <div className="mvk-demo">
              <Box
                className="mvk-demo-grades"
                role="tablist"
                aria-label="Chọn bài mẫu theo lớp"
              >
                {[1, 2, 3, 4, 5].map((grade) => {
                  const isSelected = selectedGrade === grade;
                  return (
                    <Button
                      key={grade}
                      role="tab"
                      aria-selected={isSelected ? 'true' : 'false'}
                      onClick={() => setSelectedGrade(grade)}
                      sx={{
                        fontWeight: 700,
                        fontSize: 'clamp(12px, 1.6vw, 16px)',
                        px: '4px',
                        minHeight: 44,
                        minWidth: 0,
                        scrollMarginTop: 'var(--mvk-anchor-offset)',
                        '&:focus-visible': { outline: '2px solid #2563EB', outlineOffset: '-2px' },
                        borderRadius: '999px',
                        textTransform: 'none',
                        bgcolor: isSelected ? '#0F1B3D' : '#FFFFFF',
                        color: isSelected ? '#FFFFFF' : '#4A5573',
                        boxShadow: isSelected ? '0 6px 16px rgba(15,27,61,0.3)' : 'none',
                        transition: 'background-color 250ms ease, color 250ms ease, box-shadow 250ms ease',
                        '&:hover': {
                          bgcolor: isSelected ? '#0F1B3D' : '#EEF2FF',
                          color: isSelected ? '#FFFFFF' : '#0F1B3D',
                        },
                      }}
                    >
                      Lớp {grade}
                    </Button>
                  );
                })}
              </Box>

              {/* 4-Step Interactive Flow Pills */}
              <Box
                component="ol"
                aria-label="Quy trình"
                className="mvk-demo-progress"
              >
                {FLOW_STEPS.map(({ label }, idx) => {
                  const stepNum = idx + 1;
                  const isOn = stepNum === step;
                  const isDone = stepNum < step;
                  return (
                    <Box
                      component="li"
                      key={label}
                      aria-current={isOn ? 'step' : undefined}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        p: '5px 4px',
                        borderRadius: '999px',
                        bgcolor: isOn ? '#0F1B3D' : 'rgba(255,255,255,0.85)',
                        fontWeight: 700,
                        fontSize: '12px',
                        lineHeight: 1.25,
                        color: isOn ? '#FFFFFF' : isDone ? '#0F1B3D' : '#4A5573',
                        boxShadow: isOn ? '0 8px 20px rgba(15,27,61,0.3)' : 'inset 0 0 0 1px #E3E8F3',
                        transition: 'all 400ms ease',
                      }}
                    >
                      <Box
                        component="span"
                        aria-hidden="true"
                        sx={{
                          width: 18,
                          height: 18,
                          flexShrink: 0,
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          bgcolor: isOn ? '#F5B301' : isDone ? '#12A36B' : '#E6EBF7',
                          color: isOn ? '#0F1B3D' : isDone ? '#FFFFFF' : '#0F1B3D',
                          fontSize: '11px',
                          fontWeight: 800,
                          transition: 'all 400ms ease',
                        }}
                      >
                        {isDone ? '✓' : stepNum}
                      </Box>
                      {label}
                    </Box>
                  );
                })}
              </Box>

              <Box
                aria-label="Minh họa quy trình: chụp ảnh, AI nhận diện, gợi ý, bé tự sửa bài"
                sx={{
                  borderRadius: '34px',
                  bgcolor: '#FFFFFF',
                  textAlign: 'left',
                  overflow: 'hidden',
                  boxShadow: '0 22px 48px rgba(15,27,61,0.16), 0 0 0 1px #D9E1F5',
                  transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                  transition: 'transform 200ms ease-out',
                  position: 'relative',
                }}
              >
                {/* Device Header */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    p: { xs: '17px 20px', md: '14px 18px' },
                    color: '#FFFFFF',
                    fontSize: '16px',
                    fontWeight: 700,
                    background: 'linear-gradient(100deg, #3730A3, #2563EB)',
                  }}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                  </svg>
                  <span>Bài của bé · Lớp {selectedGrade}A</span>
                  <Box
                    key={starsCount}
                    className={starsCount > 0 ? 'mvk-stars-pop' : undefined}
                    sx={{
                      ml: 'auto',
                      bgcolor: '#FFFFFF',
                      color: '#0F1B3D',
                      borderRadius: '999px',
                      px: '14px',
                      py: '3px',
                      fontSize: '14px',
                      fontWeight: 800,
                    }}
                  >
                    ⭐ {starsCount}
                  </Box>
                </Box>

                {/* Grid Notebook Page */}
                <Box
                  sx={{
                    position: 'relative',
                    p: { xs: '18px 22px 16px', sm: '18px 56px 16px', md: '14px 22px 12px 42px' },
                    fontFamily: "'Nunito', cursive, sans-serif",
                    color: '#4F46E5',
                    backgroundImage:
                      'linear-gradient(#DAE4F8 1px, transparent 1px), linear-gradient(90deg, #DAE4F8 1px, transparent 1px)',
                    backgroundSize: '26px 26px',
                    backgroundPosition: '0 12px',
                    overflow: 'hidden',
                    minHeight: { xs: 244, md: 220 },
                    '&::before': {
                      content: '""',
                      position: 'absolute',
                      left: { xs: '14px', sm: '38px', md: '28px' },
                      top: 0,
                      bottom: 0,
                      width: '2px',
                      bgcolor: '#E5484D',
                      opacity: 0.5,
                    },
                  }}
                >
                  {/* Viewfinder Corners (Step 1) */}
                  <Box
                    aria-hidden="true"
                    sx={{
                      position: 'absolute',
                      inset: '10px',
                      pointerEvents: 'none',
                      opacity: step === 1 ? 1 : 0,
                      transition: 'opacity 500ms ease',
                      background:
                        'linear-gradient(#F5B301,#F5B301) 0 0/26px 3px, linear-gradient(#F5B301,#F5B301) 0 0/3px 26px, linear-gradient(#F5B301,#F5B301) 100% 0/26px 3px, linear-gradient(#F5B301,#F5B301) 100% 0/3px 26px, linear-gradient(#F5B301,#F5B301) 0 100%/26px 3px, linear-gradient(#F5B301,#F5B301) 0 100%/3px 26px, linear-gradient(#F5B301,#F5B301) 100% 100%/26px 3px, linear-gradient(#F5B301,#F5B301) 100% 100%/3px 26px',
                      backgroundRepeat: 'no-repeat',
                    }}
                  />
                  {flashKey > 0 && <div key={flashKey} className="mvk-flash go" aria-hidden="true" />}
                  <div className={`mvk-scan${scanGo ? ' go' : ''}`} aria-hidden="true" />

                  <Typography sx={{ fontWeight: 700, fontSize: '15px', color: '#4A5573', mb: 0.5 }}>
                    Họ và tên: Nguyễn B***
                  </Typography>

                  {/* Math Sum Grid */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: {
                        xs: `minmax(0, 36px) repeat(${n}, minmax(0, 62px))`,
                        md: `minmax(0, 32px) repeat(${n}, minmax(0, 65px))`,
                      },
                      justifyContent: 'center',
                      gap: '4px',
                      fontSize: { xs: 'clamp(32px, 9vw, 54px)', md: '48px' },
                      fontWeight: 700,
                      lineHeight: 1.2,
                      my: '4px',
                    }}
                  >
                    {/* Carry Row */}
                    <span />
                    {Array.from({ length: n }).map((_, i) => {
                      const k = n - 1 - i;
                      const isCarryCol = k === 1;
                      return (
                        <Box
                          key={`carry-${i}`}
                          component="b"
                          sx={{
                            fontWeight: 700,
                            textAlign: 'center',
                            fontSize: '24px',
                            color: '#E5484D',
                            height: { xs: '32px', md: '26px' },
                            lineHeight: { xs: '32px', md: '26px' },
                            opacity: isCarryCol && solved ? 1 : 0,
                            transform: isCarryCol && solved ? 'none' : 'scale(0.3)',
                            transition: 'all 500ms cubic-bezier(0.3,1.7,0.5,1)',
                          }}
                        >
                          {isCarryCol ? '1' : ''}
                        </Box>
                      );
                    })}

                    {/* Row 1 */}
                    <Box component="b" sx={{ fontWeight: 700, textAlign: 'center', fontSize: '36px' }} />
                    {Array.from(aStr).map((ch, i) => {
                      const k = n - 1 - i;
                      const c = ch === ' ' ? '' : ch;
                      const isHl = activeK !== null && k === activeK;
                      return (
                        <Box
                          key={`r1-${i}`}
                          component="b"
                          data-testid={`demo-row1-col-${i}`}
                          data-active={isHl ? 'true' : 'false'}
                          sx={{
                            fontWeight: 700,
                            textAlign: 'center',
                            borderRadius: '12px',
                            bgcolor: isHl ? '#F5B30166' : 'transparent',
                            outline: isHl
                              ? '2px dashed #F5B301'
                              : scanned && c
                                ? '2px dashed #2563EB66'
                                : '2px dashed transparent',
                            outlineOffset: '-1px',
                            transition: 'background-color 350ms ease, box-shadow 350ms ease',
                          }}
                        >
                          {c}
                        </Box>
                      );
                    })}

                    {/* Row 2 */}
                    <Box component="b" sx={{ fontWeight: 700, textAlign: 'center', fontSize: '36px' }}>
                      +
                    </Box>
                    {Array.from(bStr).map((ch, i) => {
                      const k = n - 1 - i;
                      const c = ch === ' ' ? '' : ch;
                      const isHl = activeK !== null && k === activeK;
                      return (
                        <Box
                          key={`r2-${i}`}
                          component="b"
                          data-testid={`demo-row2-col-${i}`}
                          data-active={isHl ? 'true' : 'false'}
                          sx={{
                            fontWeight: 700,
                            textAlign: 'center',
                            borderRadius: '12px',
                            bgcolor: isHl ? '#F5B30166' : 'transparent',
                            outline: isHl
                              ? '2px dashed #F5B301'
                              : scanned && c
                                ? '2px dashed #2563EB66'
                                : '2px dashed transparent',
                            outlineOffset: '-1px',
                            transition: 'background-color 350ms ease, box-shadow 350ms ease',
                          }}
                        >
                          {c}
                        </Box>
                      );
                    })}

                    {/* Divider Bar */}
                    <Box sx={{ gridColumn: '1 / -1', height: '4px', bgcolor: '#4F46E5', borderRadius: '4px' }} />

                    {/* Result Row */}
                    <Box component="b" sx={{ fontWeight: 700, textAlign: 'center', fontSize: '36px' }} />
                    {Array.from(solved ? rightStr : wrongStr).map((ch, i) => {
                      const q = n - 1 - i;
                      const isTensCol = q === 1;
                      const isHl = activeK !== null && q === activeK;
                      return (
                        <Box
                          key={`res-${i}`}
                          component="b"
                          data-testid={`demo-result-col-${i}`}
                          sx={{
                            fontWeight: 700,
                            textAlign: 'center',
                            borderRadius: '12px',
                            color: isTensCol ? (solved ? '#12A36B' : '#E5484D') : '#4F46E5',
                            bgcolor: isHl ? '#F5B30166' : 'transparent',
                            boxShadow: isTensCol
                              ? solved
                                ? 'inset 0 -4px 0 #12A36B'
                                : 'inset 0 -4px 0 #E5484D'
                              : 'none',
                            outline: isHl
                              ? '2px dashed #F5B301'
                              : scanned
                                ? '2px dashed #2563EB66'
                                : '2px dashed transparent',
                            outlineOffset: '-1px',
                            transition: 'background-color 350ms ease, box-shadow 350ms ease, color 350ms ease',
                          }}
                        >
                          {ch}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>

                {/* 4-Stage Dock */}
                <Box sx={{ minHeight: { xs: 186, md: 164 }, p: { xs: '18px 20px 20px', md: '14px 18px 16px' }, borderTop: '1px solid #E3E8F3', bgcolor: '#FFFFFF' }}>
                  {step === 1 && (
                    <Box className="mvk-rise" sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <Typography component="b" sx={{ fontSize: '16px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '9px', color: '#0F1B3D' }}>
                        <span className="mvk-rec" aria-hidden="true" />
                        Đang chụp trang vở…
                      </Typography>
                      <Typography component="small" sx={{ fontSize: '14.5px', color: '#4A5573', fontWeight: 600 }}>
                        Giữ máy song song với vở, trong phòng đủ sáng để chữ hiện rõ nét.
                      </Typography>
                    </Box>
                  )}

                  {step === 2 && (
                    <Box className="mvk-rise" sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <Typography component="b" sx={{ fontSize: '16px', fontWeight: 800, color: '#0F1B3D' }}>
                        AI đã đọc được bài làm
                      </Typography>
                      <Box
                        sx={{
                          fontWeight: 700,
                          fontSize: { xs: '20px', sm: '24px' },
                          fontVariantNumeric: 'tabular-nums',
                          color: '#4F46E5',
                          bgcolor: '#EEF2FF',
                          borderRadius: '14px',
                          px: '12px',
                          py: '6px',
                          width: 'fit-content',
                          maxWidth: '100%',
                        }}
                      >
                        {a} + {b} = {res - 10}
                      </Box>
                      <Typography component="small" sx={{ fontSize: '14.5px', color: '#4A5573', fontWeight: 600 }}>
                        Phát hiện: kết quả chưa khớp với phép tính.
                      </Typography>
                    </Box>
                  )}

                  {step === 3 && (
                    <Box className="mvk-rise" sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <Typography component="b" sx={{ fontSize: '16px', fontWeight: 800, color: '#0F1B3D' }}>
                        Gợi ý cho bé · không đưa đáp án
                      </Typography>
                      <Box
                        className="mvk-pop"
                        sx={{
                          bgcolor: '#EEF2FF',
                          borderLeft: '4px solid #4F46E5',
                          borderRadius: '6px 14px 14px 6px',
                          p: '10px 14px',
                          fontSize: '15px',
                          fontWeight: 600,
                          lineHeight: 1.5,
                          color: '#0F1B3D',
                        }}
                      >
                        {hint1}
                      </Box>
                      <Box
                        className="mvk-pop-delay"
                        sx={{
                          bgcolor: '#EEF2FF',
                          borderLeft: '4px solid #4F46E5',
                          borderRadius: '6px 14px 14px 6px',
                          p: '10px 14px',
                          fontSize: '15px',
                          fontWeight: 600,
                          lineHeight: 1.5,
                          color: '#0F1B3D',
                        }}
                      >
                        {hint2}
                      </Box>
                    </Box>
                  )}

                  {step === 4 && (
                    <Box className="mvk-rise" sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <Typography component="b" sx={{ fontSize: '16px', fontWeight: 800, color: '#0F1B3D' }}>
                        Bé tự tìm ra kết quả
                      </Typography>
                      <Box sx={{ fontWeight: 700, fontSize: '40px', color: '#12A36B', display: 'flex', alignItems: 'baseline', gap: '10px' }}>
                        <span>{res}</span>
                        <span>✓</span>
                        <Typography component="em" sx={{ fontSize: '15px', color: '#4A5573', fontStyle: 'normal', fontWeight: 700 }}>
                          Bé tự sửa trong vở
                        </Typography>
                      </Box>
                    </Box>
                  )}
                </Box>
              </Box>
            </div>

          </Box>
        </Container>
      </Box>

      {/* ========================================================================= */}
      {/* MARQUEE TICKER                                                            */}
      {/* ========================================================================= */}
      <div className="mvk-mq" aria-hidden="true" data-scroll-reveal>
        <div className="mvk-mq-track">
          {[0, 1].map((dup) =>
            MARQUEE_ITEMS.map((expr, idx) => (
              <React.Fragment key={`${dup}-${idx}`}>
                <span>{expr}</span>
                <span>✦</span>
              </React.Fragment>
            )),
          )}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. PHƯƠNG PHÁP SOCRATIC                                                   */}
      {/* ========================================================================= */}
      <Box
        component="section"
        id="phuong-phap"
        sx={{
          '--mvk-section-top': { xs: '40px', sm: '60px', md: '84px' },
          pt: 'var(--mvk-section-top)',
          pb: { xs: '30px', sm: '42px', md: '56px' },
          position: 'relative',
        }}
      >
        <Container maxWidth={false} disableGutters className="mvk-page-width">
          <Box
            data-scroll-reveal
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto' },
              alignItems: 'start',
              gap: { xs: '24px', md: '48px' },
            }}
          >
            <Box>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 800,
                  fontSize: '14.5px',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#2563EB',
                  mb: '18px',
                  '&::before': {
                    content: '""',
                    width: 11,
                    height: 11,
                    borderRadius: '3px',
                    background: 'linear-gradient(135deg, #4F46E5, #38BDF8)',
                    transform: 'rotate(45deg)',
                  },
                }}
              >
                Phương pháp Socratic
              </Box>
              <Typography
                variant="h2"
                sx={{
                  fontSize: 'clamp(36px, 5.2vw, 64px)',
                  maxWidth: '13em',
                  lineHeight: 1.08,
                  fontWeight: 800,
                  letterSpacing: '-0.035em',
                  color: '#0F1B3D',
                }}
              >
                Bé hiểu bài thật sâu, thay vì chép bài thụ động
              </Typography>
              <Typography
                sx={{
                  maxWidth: '34em',
                  color: '#4A5573',
                  mt: { xs: '12px', sm: '20px' },
                  fontSize: { xs: '17px', sm: '21px' },
                  fontWeight: 600,
                  lineHeight: { xs: 1.5, sm: 1.65 },
                }}
              >
                <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>
                  MathVisionKids chỉ ra chỗ bé nhầm và đặt câu hỏi để bé tự tìm cách sửa.
                </Box>
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                  Khác với ứng dụng giải hộ chỉ đưa ra đáp số, MathVisionKids là người gia sư kiên nhẫn: chỉ ra đúng điểm nhầm lẫn và gợi mở để bé tự suy luận.
                </Box>
              </Typography>
            </Box>
            <Box
              component="img"
              src="/ui/robot-socratic.webp"
              alt=""
              aria-hidden="true"
              className="mvk-orb-1"
              sx={{
                display: { xs: 'none', sm: 'block' },
                alignSelf: 'center',
                width: 'clamp(150px, 18vw, 320px)',
                height: 'auto',
                objectFit: 'contain',
                mx: { xs: 'auto', md: 0 },
                filter: 'drop-shadow(0 20px 36px rgba(37,99,235,0.18))',
              }}
            />
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
              gap: { xs: '12px', sm: '18px' },
              mt: { xs: '24px', sm: '64px' },
            }}
          >
            {[
              {
                title: 'Chụp trang vở ô ly',
                desc: 'Bé đặt điện thoại ngay ngắn, chụp trang vở bài làm mà không cần phụ huynh thao tác phức tạp.',
                tag: 'Che thông tin riêng tư',
                grad: 'linear-gradient(135deg, #2563EB, #60A5FA)',
                icon: (
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                    <circle cx="12" cy="13" r="3" />
                  </svg>
                ),
              },
              {
                title: 'Bóc tách nét viết tay',
                desc: 'AI chuyên biệt cho chữ số tiểu học Việt Nam nhận diện từng chữ số, đặt đúng tính thẳng hàng.',
                tag: 'Chuẩn ô ly Việt Nam',
                grad: 'linear-gradient(135deg, #0EA5A4, #2DD4BF)',
                icon: (
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                  </svg>
                ),
              },
              {
                title: 'Gợi mở bằng câu hỏi',
                desc: 'Phát hiện ngay vị trí nhầm hoặc quên nhớ, đặt câu hỏi gợi mở thay vì giải hộ.',
                tag: 'Tuyệt đối không giải hộ',
                grad: 'linear-gradient(135deg, #F5B301, #FB923C)',
                icon: (
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
                    <path d="M9 18h6M10 22h4" />
                  </svg>
                ),
              },
              {
                title: 'Bé hiểu sâu, tự tin',
                desc: 'Bé tự sửa được bài, ghi nhớ phương pháp tư duy bền vững và hào hứng tích lũy sao học tập.',
                tag: 'Ghi nhớ kiến thức lâu bền',
                grad: 'linear-gradient(135deg, #4F46E5, #818CF8)',
                icon: (
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
                  </svg>
                ),
              },
            ].map((stepCard, index) => (
              <Box
                key={stepCard.title}
                data-scroll-reveal
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'auto minmax(0, 1fr) auto',
                  gridTemplateRows: 'auto 1fr auto',
                  containerType: 'inline-size',
                  gap: { xs: '8px 10px', sm: '12px 10px', xl: '14px 12px' },
                  borderRadius: { xs: '20px', sm: '32px' },
                  p: { xs: '16px', xl: '24px' },
                  bgcolor: '#FFFFFF',
                  boxShadow: '0 0 0 1px #E3E8F3',
                }}
              >
                <Box
                  aria-hidden="true"
                  sx={{
                    width: { xs: 40, xl: 48 },
                    height: { xs: 40, xl: 48 },
                    borderRadius: { xs: '12px', xl: '16px' },
                    display: 'grid',
                    placeItems: 'center',
                    color: '#FFFFFF',
                    background: stepCard.grad,
                    boxShadow: '0 5px 12px rgba(15,27,61,0.14)',
                    '& svg': { width: { xs: 22, xl: 26 }, height: { xs: 22, xl: 26 } },
                  }}
                >
                  {stepCard.icon}
                </Box>
                <Typography
                  variant="h3"
                  sx={{
                    alignSelf: 'center',
                    fontSize: 'clamp(14px, 6.25cqi, 25px)',
                    lineHeight: 1.2,
                    fontWeight: 800,
                    color: '#0F1B3D',
                  }}
                >
                  {stepCard.title}
                </Typography>
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{
                    alignSelf: 'center',
                    fontSize: { xs: '15px', md: 'clamp(21px, 9cqi, 26px)' },
                    fontWeight: 800,
                    fontVariantNumeric: 'tabular-nums',
                    lineHeight: 1,
                    color: '#4653C4',
                  }}
                >
                  {String(index + 1).padStart(2, '0')}
                </Box>
                <Typography sx={{ gridColumn: '1 / -1', fontSize: { xs: '15.5px', sm: '17px' }, color: '#4A5573', fontWeight: 600, lineHeight: { xs: 1.45, sm: 1.6 } }}>
                  {stepCard.desc}
                </Typography>
                <Box
                  component="span"
                  sx={{
                    display: 'inline-block',
                    gridColumn: '1 / -1',
                    justifySelf: 'start',
                    fontSize: { xs: '12.5px', sm: '14px' },
                    fontWeight: 700,
                    color: '#0D7F53',
                    bgcolor: '#E2F6EE',
                    borderRadius: '999px',
                    px: { xs: '10px', sm: '15px' },
                    py: { xs: '3px', sm: '5px' },
                  }}
                >
                  {stepCard.tag}
                </Box>
              </Box>
            ))}
          </Box>

          {/* Learning Flow Strip (.lf) */}
          <Box
            sx={{
              mt: '26px',
              borderRadius: '28px',
              p: { xs: '18px 12px', md: '30px 40px' },
              display: 'flex',
              flexDirection: 'column',
              gap: { xs: '14px', md: '20px' },
              alignItems: 'center',
              textAlign: 'center',
              background: 'linear-gradient(135deg, #FFFFFF 0%, #EEF4FF 55%, #ECFEFF 100%)',
              border: '1px solid #C7D7FE',
              boxShadow: '0 18px 42px rgba(37,99,235,0.08)',
              fontWeight: 700,
            }}
          >
            <Typography
              component="b"
              data-scroll-reveal
              sx={{
                fontSize: '13.5px',
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#3730A3',
                width: '100%',
                fontWeight: 800,
                textAlign: 'center',
              }}
            >
              Học cùng MathVisionKids · Hiểu cách làm, tự tìm lời giải
            </Typography>
            <Box
              sx={{
                width: '100%',
                maxWidth: { xs: '250px', md: 'none' },
                display: 'flex',
                flexDirection: { xs: 'column', md: 'row' },
                flexWrap: { xs: 'nowrap', md: 'wrap' },
                justifyContent: 'center',
                alignItems: { xs: 'stretch', md: 'center' },
                gap: { xs: '5px', md: '14px 20px' },
              }}
            >
              {[
                { label: 'Hiểu đề', num: '1', bg: '#2563EB' },
                { label: 'Chọn cách làm', num: '2', bg: '#4F46E5' },
                { label: 'Tự tính', num: '3', bg: { xs: '#B45309', md: '#0EA5A4' } },
                { label: 'Kiểm tra lại', num: '4', bg: { xs: '#047857', md: '#12A36B' } },
              ].map((pill, i) => (
                <React.Fragment key={pill.label}>
                  {i > 0 && (
                    <Box
                      component="span"
                      aria-hidden="true"
                      data-scroll-reveal
                      sx={{
                        '--mvk-reveal-delay': `${i * 65}ms`,
                        alignSelf: 'center',
                        transform: { xs: 'rotate(90deg)', md: 'none' },
                        color: '#2563EB',
                        fontWeight: 900,
                        fontSize: { xs: '17px', md: '20px' },
                        lineHeight: { xs: 1, md: 'inherit' },
                      }}
                    >
                      →
                    </Box>
                  )}
                  <Box
                    component="span"
                    data-scroll-reveal
                    sx={{
                      '--mvk-reveal-delay': `${i * 65}ms`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '10px',
                      bgcolor: '#FFFFFF',
                      border: '1px solid #DCE5F7',
                      borderRadius: '999px',
                      pl: { xs: '12px', md: '10px' },
                      pr: { xs: '12px', md: '20px' },
                      py: { xs: '6px', md: '8px' },
                      fontSize: { xs: '15.5px', md: '16.5px' },
                      fontWeight: 800,
                      color: '#0F1B3D',
                      boxShadow: '0 8px 20px rgba(15,27,61,0.06)',
                    }}
                  >
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{
                        width: 28,
                        height: 28,
                        flexShrink: 0,
                        borderRadius: '50%',
                        bgcolor: pill.bg,
                        color: '#FFFFFF',
                        fontSize: '13.5px',
                        fontWeight: 800,
                        display: 'inline-grid',
                        placeItems: 'center',
                      }}
                    >
                      {pill.num}
                    </Box>
                    {pill.label}
                  </Box>
                </React.Fragment>
              ))}
            </Box>
          </Box>
        </Container>
      </Box>

      {/* ========================================================================= */}
      {/* 3. SO SÁNH TRIẾT LÝ TIẾP CẬN                                              */}
      {/* ========================================================================= */}
      <Box
        component="section"
        id="so-sanh"
        sx={{
          '--mvk-section-top': { xs: '28px', sm: '40px', md: '56px' },
          pt: 'var(--mvk-section-top)',
          pb: { xs: '40px', md: '84px' },
          background: 'linear-gradient(180deg, #F6F8FD, #EBF0FD 50%, #F6F8FD)',
        }}
      >
        <Container maxWidth={false} disableGutters className="mvk-page-width" data-scroll-reveal>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr auto' },
              alignItems: 'start',
              gap: { xs: '20px', md: '48px' },
            }}
          >
            <Box>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 800,
                  fontSize: '14.5px',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#2563EB',
                  mb: { xs: '12px', md: '18px' },
                  '&::before': {
                    content: '""',
                    width: 11,
                    height: 11,
                    borderRadius: '3px',
                    background: 'linear-gradient(135deg, #4F46E5, #38BDF8)',
                    transform: 'rotate(45deg)',
                  },
                }}
              >
                So sánh triết lý tiếp cận
              </Box>
              <Typography
                variant="h2"
                sx={{
                  fontSize: { xs: 'clamp(30px, 7.5vw, 36px)', md: 'clamp(36px, 5.2vw, 64px)' },
                  maxWidth: '13em',
                  lineHeight: 1.08,
                  fontWeight: 800,
                  letterSpacing: '-0.035em',
                  color: '#0F1B3D',
                }}
              >
                Tại sao gợi mở tư duy tốt hơn đưa sẵn đáp số?
              </Typography>

              {/* Sliding Toggle Switch */}
            <Box
              role="tablist"
              aria-label="So sánh phương pháp"
              sx={{
                position: 'relative',
                display: { xs: 'grid', md: 'inline-grid' },
                gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: '1fr 1fr' },
                width: { xs: 'min(100%, 350px)', md: 'auto' },
                mx: { xs: 'auto', md: 0 },
                p: '6px',
                borderRadius: '999px',
                bgcolor: '#FFFFFF',
                boxShadow: '0 10px 36px rgba(15,27,61,0.1), inset 0 0 0 1px #E3E8F3',
                mt: { xs: '20px', md: '44px' },
                mb: { xs: '16px', md: '32px' },
                '&::before': {
                  content: '""',
                  position: 'absolute',
                  top: '6px',
                  bottom: '6px',
                  left: '6px',
                  width: 'calc(50% - 6px)',
                  borderRadius: '999px',
                  background:
                    compareTab === 'p2'
                      ? 'linear-gradient(100deg, #4F46E5, #2563EB)'
                      : 'linear-gradient(100deg, #475569, #64748B)',
                  transform: compareTab === 'p2' ? 'translateX(100%)' : 'none',
                  transition: 'transform 450ms cubic-bezier(0.3,1.3,0.5,1), background 300ms ease',
                },
              }}
            >
              <Button
                role="tab"
                aria-selected={compareTab === 'p1' ? 'true' : 'false'}
                onClick={() => setCompareTab('p1')}
                sx={{
                  position: 'relative',
                  zIndex: 1,
                  fontWeight: 800,
                  fontSize: { xs: '15px', md: '17.5px' },
                  minWidth: 0,
                  minHeight: { xs: '44px', md: 0 },
                  px: { xs: '7px', md: '30px' },
                  py: { xs: '7px', md: '14px' },
                  borderRadius: '999px',
                  textTransform: 'none',
                  color: compareTab === 'p1' ? '#FFFFFF' : '#4A5573',
                  bgcolor: 'transparent',
                  '&:hover': { bgcolor: 'transparent' },
                }}
              >
                Giải bài hộ
              </Button>
              <Button
                role="tab"
                aria-selected={compareTab === 'p2' ? 'true' : 'false'}
                onClick={() => setCompareTab('p2')}
                sx={{
                  position: 'relative',
                  zIndex: 1,
                  fontWeight: 800,
                  fontSize: { xs: '15px', md: '17.5px' },
                  minWidth: 0,
                  minHeight: { xs: '44px', md: 0 },
                  px: { xs: '7px', md: '30px' },
                  py: { xs: '7px', md: '14px' },
                  borderRadius: '999px',
                  textTransform: 'none',
                  color: compareTab === 'p2' ? '#FFFFFF' : '#4A5573',
                  bgcolor: 'transparent',
                  '&:hover': { bgcolor: 'transparent' },
                }}
              >
                Đồng hành Socratic
              </Button>
            </Box>
            </Box>
            <Box
              component="img"
              src="/ui/robot-compare.webp"
              alt=""
              aria-hidden="true"
              className="mvk-orb-2"
              sx={{
                display: { xs: 'none', md: 'block' },
                alignSelf: 'center',
                width: 240,
                height: 240,
                objectFit: 'contain',
                filter: 'drop-shadow(0 20px 36px rgba(14,165,164,0.18))',
              }}
            />
          </Box>

          {/* Panel 1 or Panel 2 */}
          {compareTab === 'p1' ? (
            <Box
              className="mvk-rise"
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '1fr 1fr' },
                gap: { xs: '16px', md: '40px' },
                alignItems: 'center',
                bgcolor: '#FFFFFF',
                borderRadius: { xs: '24px', md: '40px' },
                p: { xs: '18px', md: '48px' },
                boxShadow: '0 40px 80px rgba(15,27,61,0.12), inset 0 0 0 1px #E3E8F3',
              }}
            >
              <Box>
                <Typography variant="h3" sx={{ fontSize: { xs: '25px', md: '36px' }, fontWeight: 800, mb: '6px', color: '#0F1B3D' }}>
                  Giải bài hộ thương mại
                </Typography>
                <Typography component="small" sx={{ display: 'block', color: '#4A5573', fontWeight: 700, mb: { xs: '12px', md: '22px' }, fontSize: { xs: '14px', md: '15.5px' } }}>
                  Ăn xổi, thụ động
                </Typography>
                <Box
                  component="ul"
                  sx={{
                    listStyle: 'none',
                    p: 0,
                    my: { xs: 0, md: '1em' },
                    display: 'grid',
                    gap: { xs: '9px', md: '16px' },
                    fontWeight: 600,
                    fontSize: { xs: '16px', md: '18px' },
                    lineHeight: { xs: 1.45, md: 'inherit' },
                  }}
                >
                  {[
                    'Đưa ngay đáp án số cuối cùng, bé chỉ việc chép vào vở.',
                    'Bé không hiểu bản chất bước tính hay quy tắc cộng có nhớ.',
                    'Dần mất khả năng suy luận và tự giải quyết vấn đề khi gặp dạng bài mới.',
                  ].map((item) => (
                    <Box
                      component="li"
                      key={item}
                      sx={{
                        pl: { xs: '28px', md: '40px' },
                        position: 'relative',
                        '&::before': {
                          content: '"✕"',
                          position: 'absolute',
                          left: 0,
                          top: 2,
                          width: { xs: 20, md: 28 },
                          height: { xs: 20, md: 28 },
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: { xs: '11px', md: '14px' },
                          fontWeight: 800,
                          color: '#FFFFFF',
                          bgcolor: '#E5484D',
                        },
                      }}
                    >
                      {item}
                    </Box>
                  ))}
                </Box>
              </Box>
              <Box
                sx={{
                  borderRadius: { xs: '18px', md: '28px' },
                  p: { xs: '12px', md: '30px' },
                  minHeight: { xs: 0, md: 290 },
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: { xs: '10px', md: '16px' },
                  background: 'linear-gradient(135deg, #F1F5F9, #E2E8F0)',
                }}
              >
                <Box
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: '34px', md: '60px' },
                    bgcolor: '#FFFFFF',
                    borderRadius: { xs: '14px', md: '22px' },
                    px: { xs: '12px', md: '26px' },
                    py: { xs: '8px', md: '14px' },
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    color: '#E5484D',
                    boxShadow: '0 14px 30px rgba(15,27,61,0.1)',
                  }}
                >
                  <span>423</span>
                  <Typography component="em" sx={{ fontStyle: 'normal', fontWeight: 700, fontSize: '15.5px', color: '#4A5573' }}>
                    chép vào vở
                  </Typography>
                </Box>
                <Typography sx={{ fontSize: '15px', fontWeight: 700, color: '#4A5573', textAlign: 'center' }}>
                  Bé chép xong, nhưng vẫn chưa hiểu vì sao.
                </Typography>
              </Box>
            </Box>
          ) : (
            <Box
              className="mvk-rise"
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '1fr 1fr' },
                gap: { xs: '16px', md: '40px' },
                alignItems: 'center',
                bgcolor: '#FFFFFF',
                borderRadius: { xs: '24px', md: '40px' },
                p: { xs: '18px', md: '48px' },
                boxShadow: '0 40px 80px rgba(15,27,61,0.12), inset 0 0 0 1px #E3E8F3',
              }}
            >
              <Box>
                <Typography variant="h3" sx={{ fontSize: { xs: '25px', md: '36px' }, fontWeight: 800, mb: '6px', color: '#0F1B3D' }}>
                  Đồng hành Socratic
                </Typography>
                <Typography component="small" sx={{ display: 'block', color: '#4A5573', fontWeight: 700, mb: { xs: '12px', md: '22px' }, fontSize: { xs: '14px', md: '15.5px' } }}>
                  Chuẩn sư phạm Việt Nam
                </Typography>
                <Box
                  component="ul"
                  sx={{
                    listStyle: 'none',
                    p: 0,
                    my: { xs: 0, md: '1em' },
                    display: 'grid',
                    gap: { xs: '9px', md: '16px' },
                    fontWeight: 600,
                    fontSize: { xs: '16px', md: '18px' },
                    lineHeight: { xs: 1.45, md: 'inherit' },
                  }}
                >
                  {[
                    'Phân tích từng bước đặt tính ở ô ly, khoanh vùng chính xác điểm nhầm lẫn: cột đơn vị, cột chục, số nhớ.',
                    'Đặt câu hỏi gợi mở để bé tự nhẩm tính và tìm ra kết quả đúng.',
                    'Trẻ nhớ lâu và hào hứng tự học.',
                  ].map((item) => (
                    <Box
                      component="li"
                      key={item}
                      sx={{
                        pl: { xs: '28px', md: '40px' },
                        position: 'relative',
                        '&::before': {
                          content: '"✓"',
                          position: 'absolute',
                          left: 0,
                          top: 2,
                          width: { xs: 20, md: 28 },
                          height: { xs: 20, md: 28 },
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          fontSize: { xs: '11px', md: '14px' },
                          fontWeight: 800,
                          color: '#FFFFFF',
                          bgcolor: '#12A36B',
                        },
                      }}
                    >
                      {item}
                    </Box>
                  ))}
                </Box>
              </Box>
              <Box
                sx={{
                  borderRadius: { xs: '18px', md: '28px' },
                  p: { xs: '12px', md: '30px' },
                  minHeight: { xs: 0, md: 290 },
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: { xs: '10px', md: '16px' },
                  background: 'linear-gradient(135deg, #EEF2FF, #E0F2FE)',
                }}
              >
                <Box
                  sx={{
                    fontWeight: 700,
                    fontSize: { xs: '17px', md: '24px' },
                    lineHeight: 1.4,
                    bgcolor: '#FFFFFF',
                    borderRadius: { xs: '6px 14px 14px 14px', md: '6px 22px 22px 22px' },
                    p: { xs: '10px 12px', md: '18px 22px' },
                    color: '#4F46E5',
                    borderLeft: '5px solid #F5B301',
                    boxShadow: '0 14px 30px rgba(37,99,235,0.14)',
                  }}
                >
                  Gợi ý: “Số nhớ ở cột đơn vị đang ở đâu nhỉ?”
                </Box>
                <Box
                  sx={{
                    bgcolor: '#FFFFFF',
                    borderRadius: { xs: '14px', md: '18px' },
                    p: { xs: '8px 12px', md: '14px 22px' },
                    fontWeight: 700,
                    fontSize: { xs: '14px', md: '17px' },
                    display: 'flex',
                    alignItems: 'center',
                    gap: { xs: '10px', md: '14px' },
                    boxShadow: '0 14px 30px rgba(18,163,107,0.16)',
                    color: '#0F1B3D',
                  }}
                >
                  <Box component="span" sx={{ fontWeight: 700, fontSize: { xs: '30px', md: '38px' }, color: '#12A36B' }}>
                    423
                  </Box>
                  Bé tự sửa lại trong vở ✓
                </Box>
                <Typography sx={{ fontSize: '15px', fontWeight: 700, color: '#4A5573', textAlign: 'center' }}>
                  Bé đọc gợi ý, tự suy nghĩ rồi tự tìm ra kết quả.
                </Typography>
              </Box>
            </Box>
          )}
        </Container>
      </Box>

      {/* ========================================================================= */}
      {/* 4. TRÁCH NHIỆM VÀ ĐẠO ĐỨC                                                 */}
      {/* ========================================================================= */}
      <Box
        component="section"
        id="an-toan"
        sx={{
          '--mvk-section-top': { xs: '40px', sm: '60px', md: '88px' },
          py: 'var(--mvk-section-top)',
          background:
            'radial-gradient(45% 60% at 10% 20%, #D5DCFF, transparent 70%), radial-gradient(40% 60% at 90% 80%, #CFF5F0, transparent 70%), radial-gradient(40% 50% at 60% 10%, #CDE8FF, transparent 70%), #F6F8FD',
        }}
      >
        <Container maxWidth={false} disableGutters className="mvk-page-width">
          <Box
            data-scroll-reveal
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto' },
              alignItems: 'start',
              gap: { xs: '24px', md: '48px' },
            }}
          >
            <Box>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  fontWeight: 800,
                  fontSize: '14.5px',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#2563EB',
                  mb: { xs: '12px', sm: '18px' },
                  '&::before': {
                    content: '""',
                    width: 11,
                    height: 11,
                    borderRadius: '3px',
                    background: 'linear-gradient(135deg, #4F46E5, #38BDF8)',
                    transform: 'rotate(45deg)',
                  },
                }}
              >
                Trách nhiệm và đạo đức
              </Box>
              <Typography
                variant="h2"
                sx={{
                  fontSize: { xs: 'clamp(30px, 7.5vw, 36px)', sm: 'clamp(36px, 5.2vw, 64px)' },
                  maxWidth: '13em',
                  lineHeight: 1.08,
                  fontWeight: 800,
                  letterSpacing: '-0.035em',
                  color: '#0F1B3D',
                }}
              >
                Cam kết sư phạm và an toàn cho trẻ
              </Typography>
              <Typography
                sx={{
                  maxWidth: '34em',
                  color: '#4A5573',
                  mt: { xs: '12px', sm: '20px' },
                  fontSize: { xs: '17px', sm: '21px' },
                  fontWeight: 600,
                  lineHeight: { xs: 1.5, sm: 1.65 },
                }}
              >
                <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>
                  MathVisionKids giúp bé học Toán an toàn và bảo vệ thông tin cá nhân.
                </Box>
                <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                  Chúng tôi xây dựng MathVisionKids với kim chỉ nam phục vụ giáo dục tiểu học Việt Nam chuẩn mực, nhân văn và an toàn.
                </Box>
              </Typography>
            </Box>
            <Box
              component="img"
              src="/ui/robot-safety.webp"
              alt=""
              aria-hidden="true"
              className="mvk-orb-3"
              sx={{
                display: { xs: 'none', sm: 'block' },
                alignSelf: 'center',
                width: 'clamp(150px, 18vw, 320px)',
                height: 'auto',
                objectFit: 'contain',
                mx: { xs: 'auto', md: 0 },
                filter: 'drop-shadow(0 20px 36px rgba(79,70,229,0.2))',
              }}
            />
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' },
              gap: { xs: '12px', sm: '22px' },
              mt: { xs: '24px', sm: '60px' },
            }}
          >
            {[
              {
                title: 'Không giải hộ bài tập',
                shortDesc: 'Bé nhận gợi ý từng bước để tự tìm đáp án.',
                desc: 'Khác với các ứng dụng chụp ảnh giải bài ăn xổi, MathVisionKids hướng tới bồi dưỡng tư duy toán học độc lập. Trẻ được gợi mở từng bước để tự tìm ra kết quả đúng.',
                tag: 'Không đưa đáp án sẵn',
                grad: 'linear-gradient(135deg, #F5B301, #FB923C)',
                icon: (
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <circle cx="12" cy="12" r="6" />
                    <circle cx="12" cy="12" r="2" />
                  </svg>
                ),
              },
              {
                title: 'Thầy cô duyệt điểm',
                shortDesc: 'AI chấm sơ bộ. Khi kết quả chưa đáng tin cậy, giáo viên sẽ xem lại và duyệt điểm.',
                desc: 'AI đóng vai trò người trợ giảng chấm sơ bộ. Mọi bài thi hoặc bài tập có độ tin cậy thấp đều được chuyển đến giáo viên để thẩm định và phê duyệt điểm số cuối cùng.',
                tag: 'Giáo viên phê duyệt 100%',
                grad: 'linear-gradient(135deg, #0EA5A4, #2DD4BF)',
                icon: (
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="m16 11 2 2 4-4" />
                  </svg>
                ),
              },
              {
                title: 'Bảo vệ dữ liệu học sinh',
                shortDesc: 'Tên, trường và lớp được che trước khi gửi. Ứng dụng không có quảng cáo hay ép bé dùng hằng ngày.',
                desc: 'Thông tin định danh của bé (tên, trường, lớp) được che an toàn trước khi tiếp từ thiết bị. Không chứa quảng cáo, không cơ chế ép streak hay gamification gây nghiện.',
                tag: 'Xem lại vùng che trước khi gửi',
                grad: 'linear-gradient(135deg, #4F46E5, #2563EB)',
                icon: (
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                ),
              },
            ].map((card) => (
              <Box
                key={card.title}
                data-scroll-reveal
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'auto minmax(0, 1fr)',
                  gridTemplateRows: 'auto 1fr auto',
                  containerType: 'inline-size',
                  gap: { xs: '8px 12px', sm: '12px', lg: '14px' },
                  borderRadius: { xs: '20px', sm: '32px' },
                  p: { xs: '16px', sm: '20px', lg: '28px' },
                  bgcolor: 'rgba(255,255,255,0.72)',
                  backdropFilter: { xs: 'none', sm: 'blur(18px)' },
                  boxShadow: {
                    xs: '0 6px 16px rgba(15,27,61,0.06), inset 0 0 0 1px #FFFFFF',
                    sm: '0 24px 60px rgba(15,27,61,0.1), inset 0 0 0 1px #FFFFFF',
                  },
                  transition: 'transform 350ms ease',
                  '&:hover': { transform: 'translateY(-8px)' },
                }}
              >
                <Box
                  aria-hidden="true"
                  sx={{
                    width: { xs: 40, sm: 42, lg: 52 },
                    height: { xs: 40, sm: 42, lg: 52 },
                    borderRadius: { xs: '12px', lg: '16px' },
                    display: 'grid',
                    placeItems: 'center',
                    color: '#FFFFFF',
                    background: card.grad,
                    boxShadow: { xs: '0 5px 12px rgba(15,27,61,0.14)', sm: '0 14px 26px rgba(15,27,61,0.2)' },
                    '& svg': { width: { xs: 22, lg: 28 }, height: { xs: 22, lg: 28 } },
                  }}
                >
                  {card.icon}
                </Box>
                <Typography
                  variant="h3"
                  sx={{
                    alignSelf: 'center',
                    fontSize: 'clamp(14px, 6.25cqi, 25px)',
                    lineHeight: 1.2,
                    fontWeight: 800,
                    color: '#0F1B3D',
                  }}
                >
                  {card.title}
                </Typography>
                <Typography sx={{ gridColumn: '1 / -1', fontSize: { xs: '15.5px', sm: '17px' }, color: '#4A5573', fontWeight: 600, lineHeight: { xs: 1.45, sm: 1.6 } }}>
                  <Box component="span" sx={{ display: { xs: 'inline', sm: 'none' } }}>{card.shortDesc}</Box>
                  <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{card.desc}</Box>
                </Typography>
                <Box
                  component="span"
                  sx={{
                    display: 'inline-block',
                    gridColumn: '1 / -1',
                    justifySelf: 'start',
                    fontSize: { xs: '12.5px', sm: '14px' },
                    fontWeight: 700,
                    color: '#0D7F53',
                    bgcolor: '#E2F6EE',
                    borderRadius: '999px',
                    px: { xs: '10px', sm: '15px' },
                    py: { xs: '3px', sm: '5px' },
                  }}
                >
                  {card.tag}
                </Box>
              </Box>
            ))}
          </Box>
        </Container>
      </Box>

      {/* ========================================================================= */}
      {/* 5. FINAL CTA BANNER                                                       */}
      {/* ========================================================================= */}
      <Box
        sx={{
          pb: { xs: '48px', md: '72px' },
        }}
      >
        <Box
          id="bat-dau"
          data-scroll-reveal
          className="mvk-page-width"
          sx={{
            borderRadius: { xs: '34px', md: '48px' },
            textAlign: 'center',
            py: { xs: '80px', md: '120px' },
            px: { xs: '20px', md: '24px' },
            position: 'relative',
            overflow: 'hidden',
            isolation: 'isolate',
            color: '#FFFFFF',
            boxShadow: '0 24px 60px rgba(15, 27, 61, 0.14)',
            background:
              'radial-gradient(500px 300px at 85% 0, #38BDF8aa, transparent), radial-gradient(500px 320px at 0 100%, #2DD4BF77, transparent), linear-gradient(135deg, #312E81, #2563EB)',
            '&::before': {
              content: '""',
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'linear-gradient(#ffffff1a 1px, transparent 1px), linear-gradient(90deg, #ffffff1a 1px, transparent 1px)',
              backgroundSize: '40px 40px',
              maskImage: 'radial-gradient(circle, #000, transparent 75%)',
              WebkitMaskImage: 'radial-gradient(circle, #000, transparent 75%)',
            },
          }}
        >
        <Box
          className="mvk-orb-1"
          aria-hidden="true"
          sx={{
            display: { xs: 'none', md: 'grid' },
            placeItems: 'center',
            position: 'absolute',
            top: 44,
            left: '9%',
            width: 68,
            height: 68,
            borderRadius: '22px',
            background: 'linear-gradient(135deg, #0EA5A4, #2DD4BF)',
            fontSize: '38px',
            fontWeight: 800,
            color: '#FFFFFF',
            transform: 'rotate(-12deg)',
            boxShadow: '0 18px 36px rgba(0,0,0,0.2)',
          }}
        >
          ÷
        </Box>
        <Box
          className="mvk-orb-2"
          aria-hidden="true"
          sx={{
            display: { xs: 'none', md: 'grid' },
            placeItems: 'center',
            position: 'absolute',
            bottom: 50,
            right: '10%',
            width: 62,
            height: 62,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #6366F1, #818CF8)',
            fontSize: '34px',
            fontWeight: 800,
            color: '#FFFFFF',
            boxShadow: '0 18px 36px rgba(0,0,0,0.2)',
          }}
        >
          −
        </Box>
        <Box
          className="mvk-orb-3"
          aria-hidden="true"
          sx={{
            display: { xs: 'none', md: 'grid' },
            placeItems: 'center',
            position: 'absolute',
            top: 70,
            right: '18%',
            width: 56,
            height: 56,
            borderRadius: '18px',
            bgcolor: '#F5B301',
            color: '#0F1B3D',
            fontSize: '28px',
            fontWeight: 800,
            transform: 'rotate(10deg)',
            boxShadow: '0 18px 36px rgba(0,0,0,0.2)',
          }}
        >
          %
        </Box>

        <Box sx={{ position: 'relative', zIndex: 1 }}>
          <Typography
            variant="h2"
            sx={{
              mx: 'auto',
              mb: '18px',
              maxWidth: '12em',
              fontSize: 'clamp(36px, 5.2vw, 64px)',
              lineHeight: 1.08,
              fontWeight: 800,
              letterSpacing: '-0.035em',
              color: '#FFFFFF',
            }}
          >
            Sẵn sàng đồng hành cùng bé chinh phục môn Toán?
          </Typography>
          <Typography sx={{ color: '#F8FAFC', opacity: 0.96, mb: '38px', fontSize: '21px', fontWeight: 600 }}>
            Đăng nhập để bắt đầu hành trình học Toán thông minh cùng bé.
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '16px', justifyContent: 'center' }}>
            <Button
              component={RouterLink}
              to={user ? getDestinationPath(user.role) : '/login'}
              sx={{
                px: '34px',
                py: '17px',
                borderRadius: '999px',
                bgcolor: '#FFFFFF',
                color: '#4F46E5',
                fontWeight: 800,
                fontSize: '18px',
                textTransform: 'none',
                width: { xs: '100%', sm: 'auto' },
                boxShadow: '0 12px 30px rgba(15,27,61,0.22)',
                '&:hover': { bgcolor: '#FFFFFF', color: '#0F1B3D' },
              }}
            >
              {user ? 'Vào lớp học' : 'Đăng nhập'}
            </Button>
            {googleConfigured && !user && (
              <Button
                component={RouterLink}
                to="/login"
                sx={{
                  px: '34px',
                  py: '17px',
                  borderRadius: '999px',
                  bgcolor: 'transparent',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '18px',
                  textTransform: 'none',
                  width: { xs: '100%', sm: 'auto' },
                  boxShadow: 'inset 0 0 0 1.5px rgba(255,255,255,0.75)',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.14)' },
                }}
              >
                Tiếp tục với Google
              </Button>
            )}
          </Box>
        </Box>
        </Box>
      </Box>

      {/* ========================================================================= */}
      {/* 6. FOOTER                                                                 */}
      {/* ========================================================================= */}
      <Box
        component="footer"
        sx={{
          position: 'relative',
          overflow: 'hidden',
          bgcolor: '#F6F8FD',
          borderTop: '1px solid rgba(37, 99, 235, 0.12)',
          pt: { xs: '48px', md: '64px' },
          pb: { xs: '28px', md: '34px' },
          color: '#475569',
        }}
      >
        <div className="mvk-footer-aur" aria-hidden="true" />
        <div className="mvk-footer-grid" aria-hidden="true" />
        <Container maxWidth={false} disableGutters className="mvk-page-width" data-scroll-reveal sx={{ position: 'relative', zIndex: 2 }}>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1.35fr 1fr 1.15fr' },
              gap: { xs: '34px', md: '56px', lg: '80px' },
              alignItems: 'start',
            }}
          >
            {/* Column 1: Brand + description + privacy badge */}
            <Box>
              <Box
                component={RouterLink}
                to="/"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '12px',
                  textDecoration: 'none',
                  mb: '16px',
                  minHeight: 44,
                }}
              >
                <Box
                  component="img"
                  src="/ui/robot-logo-badge.webp"
                  alt="Robot MathVisionKids"
                  sx={{ width: 46, height: 46, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                />
                <Typography component="b" sx={{ fontSize: '22px', fontWeight: 900, letterSpacing: '-0.025em', color: '#0F1B3D' }}>
                  MathVision
                  <Box component="span" sx={{ color: '#2563EB' }}>
                    Kids
                  </Box>
                </Typography>
              </Box>
              <Typography sx={{ maxWidth: '460px', fontSize: '15px', lineHeight: 1.7, fontWeight: 500, color: '#475569', mb: '20px' }}>
                Nền tảng học toán số học và gợi mở tư duy trên trang vở ô ly, thiết kế chuyên biệt cho học sinh tiểu học Việt Nam từ Lớp 1 đến Lớp 5, đồng hành cùng thầy cô và phụ huynh.
              </Typography>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  px: '14px',
                  py: '7px',
                  borderRadius: '999px',
                  bgcolor: '#FFFFFF',
                  border: '1px solid #DCE5F7',
                  boxShadow: '0 2px 8px rgba(15,27,61,0.04)',
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#1E293B',
                }}
              >
                <Box component="span" aria-hidden="true" sx={{ display: 'inline-flex', color: '#2563EB' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2 4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z" />
                  </svg>
                </Box>
                <span>Bảo vệ quyền riêng tư học sinh theo chuẩn giáo dục</span>
              </Box>
            </Box>

            {/* Column 2: NĂNG LỰC SƯ PHẠM */}
            <Box>
              <Typography
                component="h3"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: 36,
                  fontSize: '13px',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#0F1B3D',
                  mb: '16px',
                }}
              >
                <Box component="span" aria-hidden="true" sx={{ width: 6, height: 14, borderRadius: '999px', bgcolor: '#2563EB' }} />
                NĂNG LỰC SƯ PHẠM
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {[
                  'Nhận diện chữ số & phép tính ô ly',
                  'Bảo vệ vùng thông tin cá nhân của bé',
                  'Gợi mở từng bước tính · Không làm hộ',
                  'Chấm bài theo đợt tự động cho giáo viên',
                  'Hàng đợi rà soát sư phạm minh bạch',
                ].map((item) => (
                  <Box key={item} sx={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Box
                      component="span"
                      aria-hidden="true"
                      sx={{ display: 'inline-flex', color: '#0EA5A4', flexShrink: 0 }}
                    >
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </Box>
                    <Typography sx={{ fontSize: '14.5px', fontWeight: 500, color: '#334155', lineHeight: 1.45 }}>
                      {item}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>

            {/* Column 3: CAM KẾT GIÁO DỤC */}
            <Box>
              <Typography
                component="h3"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  minHeight: 36,
                  fontSize: '13px',
                  fontWeight: 800,
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  color: '#0F1B3D',
                  mb: '16px',
                }}
              >
                <Box component="span" aria-hidden="true" sx={{ width: 6, height: 14, borderRadius: '999px', bgcolor: '#0EA5A4' }} />
                CAM KẾT GIÁO DỤC
              </Typography>
              <Box
                sx={{
                  borderLeft: '2.5px solid #2563EB',
                  pl: '16px',
                  mb: '18px',
                }}
              >
                <Typography sx={{ fontSize: '14.5px', lineHeight: 1.7, fontWeight: 500, color: '#334155' }}>
                  MathVision Kids kiên định nguyên tắc: AI là người bạn đồng hành gợi mở, không giải hộ để bé tự tư duy. Mọi thẩm định sư phạm chính thức luôn thuộc về thầy cô giáo.
                </Typography>
              </Box>
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  px: '12px',
                  py: '6px',
                  borderRadius: '999px',
                  bgcolor: '#E2F6EE',
                  color: '#0D7F53',
                  fontSize: '12.5px',
                  fontWeight: 700,
                }}
              >
                <Box component="span" aria-hidden="true" sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#0D7F53', flexShrink: 0 }} />
                <span>Hỗ trợ trọn vẹn chương trình Toán Lớp 1 đến Lớp 5.</span>
              </Box>
            </Box>
          </Box>

          {/* Bottom divider & copyright bar */}
          <Box
            sx={{
              mt: { xs: '34px', md: '48px' },
              pt: '22px',
              borderTop: '1px solid #E2E8F0',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px 24px',
            }}
          >
            <Typography sx={{ fontSize: '13.5px', fontWeight: 500, color: '#475569' }}>
              © 2026 MathVision Kids. Tất cả các quyền được bảo lưu.
            </Typography>
            <Typography sx={{ fontSize: '13.5px', fontWeight: 500, color: '#475569' }}>
              Nền tảng AI trợ lý toán học tiểu học Việt Nam
            </Typography>
          </Box>
        </Container>
      </Box>
    </Box>
  );
};
