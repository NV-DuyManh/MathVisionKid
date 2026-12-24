import { createTheme } from '@mui/material/styles';

export const TEACHER_TOKENS = {
  brand: '#4A2BD0',
  brandHover: '#3B24B8',
  brandTint: '#EEEBFD',
  bg: '#F6F7FB',
  surface: '#FFFFFF',
  line: '#E6E8F0',
  ink: '#171A2E',
  inkMuted: '#5B6078',
  accent: '#FFC94A',
  success: '#0B7A55',
  successBg: '#E7F6EF',
  warning: '#8A5A00',
  warningBg: '#FFF1C7',
  danger: '#B42318',
  dangerBg: '#FDE7E4',
  info: '#1971C2',
  infoBg: '#E7F1FB',
} as const;

const focusRing = `2.5px solid ${TEACHER_TOKENS.accent}`;

export const theme = createTheme({
  palette: {
    primary: {
      main: TEACHER_TOKENS.brand,
      dark: TEACHER_TOKENS.brandHover,
      light: TEACHER_TOKENS.brandTint,
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: TEACHER_TOKENS.ink,
      dark: '#0E101E',
      light: TEACHER_TOKENS.bg,
      contrastText: '#FFFFFF',
    },
    background: {
      default: TEACHER_TOKENS.bg,
      paper: TEACHER_TOKENS.surface,
    },
    text: {
      primary: TEACHER_TOKENS.ink,
      secondary: TEACHER_TOKENS.inkMuted,
    },
    divider: TEACHER_TOKENS.line,
    error: {
      main: TEACHER_TOKENS.danger,
      dark: '#911B12',
      light: TEACHER_TOKENS.dangerBg,
      contrastText: '#FFFFFF',
    },
    warning: {
      main: TEACHER_TOKENS.warning,
      dark: '#6D4700',
      light: TEACHER_TOKENS.warningBg,
      contrastText: '#FFFFFF',
    },
    success: {
      main: TEACHER_TOKENS.success,
      dark: '#075E41',
      light: TEACHER_TOKENS.successBg,
      contrastText: '#FFFFFF',
    },
    info: {
      main: TEACHER_TOKENS.info,
      dark: '#145896',
      light: TEACHER_TOKENS.infoBg,
      contrastText: '#FFFFFF',
    },
  },
  typography: {
    fontFamily: '"Be Vietnam Pro", "Inter", "Segoe UI", system-ui, sans-serif',
    fontSize: 14,
    h1: { fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.3, letterSpacing: '-0.02em' },
    h2: { fontSize: '1.5rem', fontWeight: 700, lineHeight: 1.3, letterSpacing: '-0.02em' },
    h3: { fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.35, letterSpacing: '-0.015em' },
    h4: { fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.4, letterSpacing: '-0.01em' },
    h5: { fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.4, letterSpacing: '-0.01em' },
    h6: { fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.4, letterSpacing: '-0.01em' },
    subtitle1: { fontSize: '0.875rem', fontWeight: 700, lineHeight: 1.45 },
    subtitle2: { fontSize: '0.8125rem', fontWeight: 600, lineHeight: 1.45 },
    body1: { fontSize: '0.875rem', lineHeight: 1.55, color: TEACHER_TOKENS.ink },
    body2: { fontSize: '0.8125rem', lineHeight: 1.5, color: TEACHER_TOKENS.inkMuted },
    caption: { fontSize: '0.75rem', lineHeight: 1.45, color: TEACHER_TOKENS.inkMuted },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0, fontSize: '0.875rem' },
  },
  shape: { borderRadius: 16 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: TEACHER_TOKENS.bg,
          color: TEACHER_TOKENS.ink,
          fontSize: '14px',
        },
        ':root': {
          '--teacher-divider': TEACHER_TOKENS.line,
          '--teacher-brand': TEACHER_TOKENS.brand,
          '--teacher-brand-hover': TEACHER_TOKENS.brandHover,
          '--teacher-brand-tint': TEACHER_TOKENS.brandTint,
          '--teacher-bg': TEACHER_TOKENS.bg,
          '--teacher-surface': TEACHER_TOKENS.surface,
          '--teacher-ink': TEACHER_TOKENS.ink,
          '--teacher-muted': TEACHER_TOKENS.inkMuted,
          '--teacher-accent': TEACHER_TOKENS.accent,
        },
        '*, *::before, *::after': { boxSizing: 'border-box' },
        '::selection': { backgroundColor: TEACHER_TOKENS.brandTint, color: TEACHER_TOKENS.brandHover },
        ':focus-visible, .MuiButtonBase-root.Mui-focusVisible': {
          outline: focusRing,
          outlineOffset: '2px',
          boxShadow: `0 0 0 2px ${TEACHER_TOKENS.brand}`,
        },
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animationDuration: '0.01ms !important',
            transitionDuration: '0.01ms !important',
            scrollBehavior: 'auto !important',
          },
        },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 10,
          minHeight: 40,
          padding: '8px 16px',
          fontWeight: 600,
          boxShadow: 'none',
          transition: 'background-color 160ms ease, color 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 140ms ease',
          '&:active:not(:disabled)': { transform: 'translateY(1px)' },
        },
        contained: {
          boxShadow: 'none',
          '&.MuiButton-containedPrimary': {
            backgroundColor: TEACHER_TOKENS.brand,
            '&:hover': { backgroundColor: TEACHER_TOKENS.brandHover },
          },
        },
        outlined: {
          borderColor: TEACHER_TOKENS.line,
          color: TEACHER_TOKENS.ink,
          backgroundColor: TEACHER_TOKENS.surface,
          '&:hover': {
            borderColor: TEACHER_TOKENS.brand,
            color: TEACHER_TOKENS.brandHover,
            backgroundColor: TEACHER_TOKENS.brandTint,
          },
        },
        sizeSmall: {
          minHeight: 40,
          padding: '6px 12px',
          fontSize: '0.8125rem',
          borderRadius: 10,
        },
        sizeLarge: {
          minHeight: 44,
          padding: '10px 20px',
          fontSize: '0.9375rem',
          borderRadius: 10,
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          minWidth: 40,
          minHeight: 40,
          borderRadius: 10,
          '&:hover': { backgroundColor: TEACHER_TOKENS.brandTint, color: TEACHER_TOKENS.brandHover },
        },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: 16,
          border: `1px solid ${TEACHER_TOKENS.line}`,
          boxShadow: '0 1px 3px rgba(23, 26, 46, 0.04), 0 8px 20px -12px rgba(23, 26, 46, 0.07)',
          backgroundImage: 'none',
          backgroundColor: TEACHER_TOKENS.surface,
          transition: 'border-color 160ms ease, box-shadow 160ms ease',
        },
      },
    },
    MuiCardContent: {
      styleOverrides: {
        root: {
          padding: 20,
          '&:last-child': { paddingBottom: 20 },
        },
      },
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: 'none' },
        outlined: {
          borderColor: TEACHER_TOKENS.line,
          borderRadius: 16,
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 600,
          fontSize: '0.75rem',
          height: 26,
        },
      },
    },
    MuiTableContainer: {
      styleOverrides: {
        root: {
          maxWidth: '100%',
          overflowX: 'auto',
          borderRadius: 16,
          border: `1px solid ${TEACHER_TOKENS.line}`,
          backgroundColor: TEACHER_TOKENS.surface,
        },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          backgroundColor: TEACHER_TOKENS.bg,
          '& .MuiTableCell-head': {
            color: TEACHER_TOKENS.inkMuted,
            fontWeight: 700,
            fontSize: '0.75rem',
            textTransform: 'uppercase',
            letterSpacing: '0.03em',
            whiteSpace: 'nowrap',
            borderBottom: `1px solid ${TEACHER_TOKENS.line}`,
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderColor: TEACHER_TOKENS.line,
          padding: '12px 16px',
          fontSize: '0.875rem',
        },
        head: {
          padding: '10px 16px',
          whiteSpace: 'nowrap',
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:last-child .MuiTableCell-root': { borderBottom: 0 },
          '&.MuiTableRow-hover:hover': { backgroundColor: '#FAFBFD' },
        },
      },
    },
    MuiTablePagination: {
      defaultProps: {
        labelRowsPerPage: 'Số dòng:',
        labelDisplayedRows: ({ from, to, count }) =>
          `${from}–${to} / ${count === -1 ? `hơn ${to}` : count}`,
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: TEACHER_TOKENS.surface,
          borderRadius: 10,
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: TEACHER_TOKENS.line,
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#C9CEE0',
          },
          '&.Mui-focused': {
            boxShadow: `0 0 0 3px ${TEACHER_TOKENS.brandTint}`,
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: TEACHER_TOKENS.brand,
            borderWidth: 1.5,
          },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: {
          color: TEACHER_TOKENS.inkMuted,
          fontSize: '0.875rem',
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          alignItems: 'flex-start',
        },
      },
    },
    MuiTabs: {
      styleOverrides: {
        root: { minHeight: 42 },
        indicator: { height: 2.5, borderRadius: '2px 2px 0 0', backgroundColor: TEACHER_TOKENS.brand },
      },
    },
    MuiTab: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          minHeight: 42,
          fontSize: '0.875rem',
          color: TEACHER_TOKENS.inkMuted,
          '&.Mui-selected': { color: TEACHER_TOKENS.brandHover },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          border: `1px solid ${TEACHER_TOKENS.line}`,
          boxShadow: '0 20px 44px -12px rgba(23, 26, 46, 0.18)',
        },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          minHeight: 40,
          '&.Mui-selected': {
            backgroundColor: TEACHER_TOKENS.brandTint,
            color: TEACHER_TOKENS.brandHover,
            fontWeight: 700,
          },
          '&.Mui-selected:hover': {
            backgroundColor: '#E3DEFC',
          },
        },
      },
    },
    MuiSkeleton: {
      styleOverrides: {
        root: { backgroundColor: '#ECEEF5' },
      },
    },
  },
});

export default theme;
