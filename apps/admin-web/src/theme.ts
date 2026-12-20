import { createTheme } from '@mui/material/styles';
import { WEB_DESIGN } from '../../../packages/ui-brand/src/web-design';

const { colors, motion, typography } = WEB_DESIGN;

export const adminTheme = createTheme({
  palette: {
    primary: {
      main: '#5834E8',
      dark: '#4626C8',
      light: '#EEEBFF',
      contrastText: colors.white,
    },
    secondary: {
      main: '#2563EB',
      dark: '#1D4ED8',
      light: '#EFF6FF',
      contrastText: colors.white,
    },
    background: {
      default: '#F4F3FC',
      paper: colors.white,
    },
    text: {
      primary: '#111638',
      secondary: '#4A5273',
    },
    divider: '#E1E2F5',
    success: {
      main: '#115739',
      dark: '#0C432B',
      light: '#DFF7E9',
      contrastText: colors.white,
    },
    error: {
      main: '#B91C3B',
      dark: '#8C1939',
      light: '#FFE6EC',
      contrastText: colors.white,
    },
    warning: {
      main: '#9A5B13',
      dark: '#7A460B',
      light: '#FEF3C7',
      contrastText: colors.white,
    },
  },
  typography: {
    fontFamily: typography.body,
    h1: { fontSize: '2rem', fontWeight: 800, lineHeight: 1.2, letterSpacing: '-0.03em' },
    h2: { fontSize: '1.75rem', fontWeight: 800, lineHeight: 1.22, letterSpacing: '-0.025em' },
    h3: { fontSize: '1.375rem', fontWeight: 800, lineHeight: 1.28, letterSpacing: '-0.02em' },
    h4: { fontSize: '1.125rem', fontWeight: 800, lineHeight: 1.32, letterSpacing: '-0.015em' },
    h5: { fontSize: '1rem', fontWeight: 800, lineHeight: 1.35, letterSpacing: '-0.01em' },
    h6: { fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.4 },
    subtitle1: { fontSize: '0.9375rem', fontWeight: 700, lineHeight: 1.5 },
    subtitle2: { fontSize: '0.8125rem', fontWeight: 700, lineHeight: 1.5 },
    body1: { fontSize: '0.9375rem', lineHeight: 1.6, color: '#111638' },
    body2: { fontSize: '0.84375rem', lineHeight: 1.5, color: '#4A5273' },
    caption: { fontSize: '0.75rem', lineHeight: 1.45, color: '#5A6282' },
    button: { textTransform: 'none', fontWeight: 700, letterSpacing: 0 },
  },
  shape: { borderRadius: 14 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: {
          overflowX: 'clip',
        },
        body: {
          backgroundColor: '#F4F3FC',
          color: '#111638',
          overflowX: 'clip',
        },
        ':root': {
          '--admin-ink': '#111638',
          '--admin-sub': '#4A5273',
          '--admin-action': '#5834E8',
          '--admin-action-hover': '#4626C8',
          '--admin-tint': '#EEEBFF',
          '--admin-bg': '#F4F3FC',
          '--admin-line': '#E1E2F5',
          '--admin-paper': '#F8F7FE',
          '--admin-paper-line': '#E1E2F5',
          '--admin-nav': '#171D3C',
          '--admin-table-head': '#ECEAFA',
          '--admin-panel-radius': '14px',
        },
        '*, *::before, *::after': { boxSizing: 'border-box' },
        '::selection': { backgroundColor: '#E4DEFF', color: '#111638' },
        ':focus-visible': { outline: '2px solid #5834E8', outlineOffset: 2 },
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
          minHeight: 40,
          borderRadius: 10,
          padding: '8px 18px',
          fontWeight: 700,
          transition: `background-color ${motion.press}ms ease, border-color ${motion.press}ms ease, color ${motion.press}ms ease`,
          '&.Mui-focusVisible': { outline: '2px solid #5834E8', outlineOffset: 2 },
        },
        contained: {
          '&.MuiButton-colorPrimary': {
            background: 'linear-gradient(135deg, #6C4CF0 0%, #5230DC 100%)',
            color: '#FFFFFF',
          },
          '&.MuiButton-colorPrimary:hover': {
            background: 'linear-gradient(135deg, #5E3EE4 0%, #4423C7 100%)',
          },
          '&.MuiButton-colorPrimary.Mui-disabled': {
            background: '#E3E4F2',
            color: '#636A88',
          },
        },
        outlined: {
          '&.MuiButton-colorPrimary': { borderColor: '#A799F2', color: '#4E31CC', backgroundColor: colors.white },
          '&.MuiButton-colorPrimary:hover': { borderColor: '#5834E8', backgroundColor: '#F3F0FF' },
          '&.MuiButton-colorError': { borderColor: '#F2B8C6', color: '#B91C3B', backgroundColor: colors.white },
          '&.MuiButton-colorError:hover': { borderColor: '#B91C3B', backgroundColor: '#FFF1F4' },
        },
        sizeSmall: {
          minHeight: 34,
          padding: '5px 14px',
          fontSize: '0.8125rem',
          borderRadius: 8,
        },
        sizeLarge: {
          minHeight: 46,
          padding: '10px 22px',
          fontSize: '0.9375rem',
          borderRadius: 10,
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          minHeight: 40,
          minWidth: 40,
          borderRadius: 10,
          transition: `background-color ${motion.press}ms ease, color ${motion.press}ms ease`,
          '&.Mui-focusVisible': { outline: '2px solid #5834E8', outlineOffset: 2 },
          '&:hover': { backgroundColor: '#EEEBFF' },
        },
      },
    },
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          borderRadius: 14,
          border: '1px solid #E1E2F5',
          backgroundImage: 'none',
          backgroundColor: colors.white,
          boxShadow: '0 2px 6px rgba(27, 35, 87, 0.04)',
          minWidth: 0,
          transition: 'box-shadow 180ms ease, border-color 180ms ease',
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
          borderColor: '#E1E2F5',
          borderRadius: 14,
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          fontWeight: 700,
          fontSize: '0.78rem',
          height: 28,
        },
      },
    },
    MuiTableContainer: {
      styleOverrides: {
        root: {
          maxWidth: '100%',
          overflowX: 'auto',
          borderRadius: 12,
          border: '1px solid #E1E2F5',
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          padding: '13px 16px',
          borderColor: '#ECEBF7',
          fontSize: '0.875rem',
          fontVariantNumeric: 'tabular-nums',
        },
        head: {
          padding: '11px 16px',
          color: '#111638',
          fontWeight: 700,
          fontSize: '0.8125rem',
          backgroundColor: '#ECEAFA',
          whiteSpace: 'nowrap',
          borderBottom: '1px solid #E1E2F5',
        },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          '&:last-child .MuiTableCell-root': { borderBottom: 0 },
          '&.MuiTableRow-hover:hover, &.MuiTableRow-hover:focus-within': { backgroundColor: '#F7F5FF' },
        },
      },
    },
    MuiTablePagination: {
      defaultProps: {
        labelRowsPerPage: 'Số dòng mỗi trang:',
        labelDisplayedRows: ({ from, to, count }) =>
          `${from}–${to} trên ${count === -1 ? `hơn ${to}` : count}`,
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: colors.white,
          transition: 'border-color 160ms ease, box-shadow 160ms ease',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: '#D4D6EE',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#9E93E6',
          },
          '&.Mui-focused': {
            boxShadow: '0 0 0 3px rgba(88, 52, 232, 0.14)',
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: '#5834E8',
            borderWidth: 1.5,
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          border: '1px solid #E1E2F5',
          boxShadow: '0 24px 48px -12px rgba(23, 29, 60, 0.22)',
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontWeight: 800,
          color: '#111638',
          padding: '22px 24px 12px',
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 10 },
      },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          transition: `background-color ${motion.press}ms ease, color ${motion.press}ms ease`,
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          fontSize: '0.75rem',
          borderRadius: 8,
          backgroundColor: '#171D3C',
          color: colors.white,
          padding: '6px 12px',
          boxShadow: '0 4px 12px rgba(23, 29, 60, 0.2)',
        },
      },
    },
  },
});
