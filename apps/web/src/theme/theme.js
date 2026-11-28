/**
 * Night Run — the MUI theme.
 *
 * Restyles every MUI component the app uses at the theme level, so no page's
 * logic, state or data flow changes. Surfaces are frosted glass over the ink
 * ground; the accent is a single coral; headings use a display face with tight
 * tracking; labels and table heads use mono for an instrument-panel read.
 */

import { alpha, createTheme } from '@mui/material/styles';
import { color, ease, font } from './tokens';

const glass = {
  backgroundColor: color.glass,
  backgroundImage: 'none',
  border: `1px solid ${color.border}`,
  backdropFilter: 'blur(14px) saturate(140%)',
  WebkitBackdropFilter: 'blur(14px) saturate(140%)',
};

const tint = (hex) => ({
  backgroundColor: alpha(hex, 0.08),
  border: `1px solid ${alpha(hex, 0.24)}`,
  color: color.text,
  '& .MuiAlert-icon': { color: hex },
});

const eyebrow = {
  fontFamily: font.mono,
  fontSize: '0.6875rem',
  fontWeight: 500,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
};

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: color.coral, light: color.coralHover, contrastText: '#1A0B08' },
    secondary: { main: color.mint, contrastText: '#06201C' },
    success: { main: color.success },
    warning: { main: color.warning },
    error: { main: color.error },
    info: { main: color.info },
    background: { default: color.bg, paper: color.bgRaised },
    text: { primary: color.text, secondary: color.text2, disabled: color.text3 },
    divider: color.border,
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: font.body,
    h1: { fontFamily: font.display, fontWeight: 700, letterSpacing: '-0.04em', lineHeight: 1.05 },
    h2: { fontFamily: font.display, fontWeight: 700, letterSpacing: '-0.035em', lineHeight: 1.05 },
    h3: { fontFamily: font.display, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' },
    h4: { fontFamily: font.display, fontWeight: 600, fontSize: 'clamp(1.75rem, 3vw, 2.375rem)', letterSpacing: '-0.035em', lineHeight: 1.1 },
    h5: { fontFamily: font.display, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.2 },
    h6: { fontFamily: font.display, fontWeight: 600, fontSize: '1.0625rem', letterSpacing: '-0.01em', lineHeight: 1.3 },
    subtitle1: { fontWeight: 600 },
    subtitle2: { fontWeight: 600, letterSpacing: '0.01em' },
    body1: { lineHeight: 1.65 },
    body2: { lineHeight: 1.6, color: color.text2 },
    caption: { color: color.text3, lineHeight: 1.5 },
    overline: eyebrow,
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: '0.01em' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: color.bg, color: color.text },
        '::selection': { background: alpha(color.coral, 0.35) },
      },
    },
    MuiPaper: {
      styleOverrides: { root: { ...glass, borderRadius: 18 } },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          ...glass,
          borderRadius: 20,
          boxShadow: '0 1px 0 rgba(255,255,255,0.04) inset, 0 20px 40px -24px rgba(0,0,0,0.6)',
          transition: `border-color 0.35s ${ease.snap}, background-color 0.35s ${ease.snap}, transform 0.45s ${ease.snap}`,
          '&:hover': { borderColor: color.borderStrong, backgroundColor: color.glassHover },
        },
      },
    },
    MuiCardContent: {
      styleOverrides: { root: { padding: 24, '&:last-child': { paddingBottom: 24 } } },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: alpha(color.bg, 0.72),
          backgroundImage: 'none',
          backdropFilter: 'blur(18px) saturate(160%)',
          WebkitBackdropFilter: 'blur(18px) saturate(160%)',
          // AppBar is a Paper; undo the card treatment it would otherwise inherit.
          borderRadius: 0,
          border: 'none',
          borderBottom: `1px solid ${color.border}`,
        },
        positionStatic: { position: 'sticky', top: 0, zIndex: 1100 },
      },
    },
    MuiToolbar: {
      styleOverrides: { root: { minHeight: '64px !important', gap: 8 } },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 999,
          paddingInline: 18,
          transition: `transform 0.35s ${ease.snap}, box-shadow 0.35s ${ease.snap}, background-color 0.25s ${ease.out}, border-color 0.25s ${ease.out}, color 0.25s ${ease.out}`,
          '&:active': { transform: 'scale(0.98)' },
        },
        sizeLarge: { paddingBlock: 12, fontSize: '0.975rem' },
        containedPrimary: {
          background: `linear-gradient(180deg, ${color.coralHover} 0%, ${color.coral} 100%)`,
          boxShadow: `0 0 0 1px ${alpha(color.coral, 0.4)}, 0 8px 24px -8px ${alpha(color.coral, 0.6)}`,
          '&:hover': {
            transform: 'translateY(-1px)',
            boxShadow: `0 0 0 1px ${alpha(color.coral, 0.5)}, 0 12px 32px -8px ${alpha(color.coral, 0.75)}`,
          },
          '&.Mui-disabled': { background: alpha(color.coral, 0.18), color: alpha(color.text, 0.4), boxShadow: 'none' },
        },
        outlined: {
          borderColor: color.borderStrong,
          color: color.text,
          '&:hover': { borderColor: color.text2, backgroundColor: 'rgba(255,255,255,0.04)', transform: 'translateY(-1px)' },
        },
        text: { color: color.text2, '&:hover': { color: color.text, backgroundColor: 'rgba(255,255,255,0.05)' } },
        textPrimary: { color: color.coral, '&:hover': { color: color.coralHover, backgroundColor: alpha(color.coral, 0.08) } },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          border: `1px solid ${color.border}`,
          transition: `border-color 0.25s ${ease.out}, background-color 0.25s ${ease.out}`,
          '&:hover': { borderColor: color.borderStrong, backgroundColor: 'rgba(255,255,255,0.05)' },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { borderRadius: 999, fontWeight: 500, fontSize: '0.75rem', height: 26 },
        outlined: { borderColor: color.border, backgroundColor: 'rgba(255,255,255,0.02)' },
        filled: { backgroundColor: 'rgba(255,255,255,0.06)' },
        colorPrimary: { '&.MuiChip-filled': { backgroundColor: alpha(color.coral, 0.14), color: color.coralHover } },
        colorSuccess: { '&.MuiChip-filled': { backgroundColor: alpha(color.success, 0.14), color: color.success } },
        colorWarning: { '&.MuiChip-filled': { backgroundColor: alpha(color.warning, 0.14), color: color.warning } },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: { borderRadius: 16, alignItems: 'flex-start', backdropFilter: 'blur(14px)' },
        standardSuccess: tint(color.success),
        standardInfo: tint(color.info),
        standardWarning: tint(color.warning),
        standardError: tint(color.error),
        message: { width: '100%' },
      },
    },
    MuiTableContainer: {
      styleOverrides: { root: { backgroundColor: 'transparent', border: 'none', backdropFilter: 'none' } },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottom: '1px solid rgba(255,255,255,0.05)', paddingBlock: 14 },
        head: { ...eyebrow, color: color.text3, borderBottom: `1px solid ${color.border}` },
        body: { fontVariantNumeric: 'tabular-nums' },
      },
    },
    MuiTableRow: {
      styleOverrides: { root: { transition: `background-color 0.2s ${ease.out}`, '&:hover': { backgroundColor: 'rgba(255,255,255,0.025)' } } },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          backgroundColor: 'rgba(255,255,255,0.03)',
          transition: `box-shadow 0.3s ${ease.snap}, background-color 0.3s ${ease.snap}`,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: color.border },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: color.borderStrong },
          '&.Mui-focused': { backgroundColor: 'rgba(255,255,255,0.045)', boxShadow: `0 0 0 4px ${alpha(color.coral, 0.14)}` },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: color.coral, borderWidth: 1 },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { color: color.text3, '&.Mui-focused': { color: color.coralHover } } },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: { backgroundColor: 'rgba(255,255,255,0.03)', border: `1px solid ${color.border}`, borderRadius: 999, padding: 3, gap: 2 },
        grouped: { border: 'none !important', borderRadius: '999px !important' },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          ...eyebrow,
          color: color.text3,
          paddingInline: 14,
          paddingBlock: 6,
          '&.Mui-selected': { color: color.text, backgroundColor: 'rgba(255,255,255,0.08)' },
          '&.Mui-selected:hover': { backgroundColor: 'rgba(255,255,255,0.1)' },
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: 'rgba(16, 23, 46, 0.94)',
          border: `1px solid ${color.border}`,
          backdropFilter: 'blur(12px)',
          fontSize: '0.8125rem',
          lineHeight: 1.5,
          padding: '8px 12px',
          borderRadius: 10,
          maxWidth: 360,
        },
      },
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { borderRadius: 999, height: 6, backgroundColor: 'rgba(255,255,255,0.06)' },
        bar: { borderRadius: 999, background: `linear-gradient(90deg, ${color.coral}, ${color.coralHover})` },
      },
    },
    MuiDivider: {
      styleOverrides: { root: { borderColor: color.border }, withChildren: { '&::before, &::after': { borderColor: color.border } } },
    },
    MuiSnackbar: {
      styleOverrides: { root: { '& .MuiAlert-root': { backgroundColor: 'rgba(16, 23, 46, 0.94)' } } },
    },
    MuiSelect: {
      styleOverrides: { icon: { color: color.text3 } },
    },
    MuiMenu: {
      styleOverrides: { paper: { backgroundColor: 'rgba(16, 23, 46, 0.96)', marginTop: 6 } },
    },
  },
});
