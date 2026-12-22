import { createElement, forwardRef, type ReactElement, type Ref } from 'react';
import { createTheme } from '@mui/material/styles';
import { Fade, Slide } from '@mui/material';
import type { TransitionProps } from '@mui/material/transitions';

const MobileBottomSheetTransition = forwardRef(function MobileBottomSheetTransition(
  props: TransitionProps & { children: ReactElement },
  ref: Ref<unknown>,
) {
  const isMobileViewport =
    typeof window !== 'undefined' && window.matchMedia('(max-width: 767.95px)').matches;
  return isMobileViewport
    ? createElement(Slide, { direction: 'up', ref, ...props })
    : createElement(Fade, { ref, ...props });
});

export const vaygoTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#0F172A',
      light: '#1E293B',
      dark: '#020617',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#DC2626',
      light: '#FCA5A5',
      dark: '#B91C1C',
      contrastText: '#FFFFFF',
    },
    success: {
      main: '#059669',
      light: '#ECFDF5',
      dark: '#047857',
    },
    warning: {
      main: '#D97706',
      light: '#FFFBEB',
      dark: '#B45309',
    },
    error: {
      main: '#DC2626',
      light: '#FEF2F2',
      dark: '#B91C1C',
    },
    background: {
      default: '#F8FAFC',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#0F172A',
      secondary: '#475569',
    },
    divider: '#E2E8F0',
  },
  typography: {
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    h1: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800, letterSpacing: '-0.025em' },
    h2: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800, letterSpacing: '-0.02em' },
    h3: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800, letterSpacing: '-0.02em' },
    h4: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800, letterSpacing: '-0.015em' },
    h5: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800, letterSpacing: '-0.015em' },
    h6: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 700, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 700, color: '#0F172A' },
    subtitle2: { fontWeight: 600, color: '#475569' },
    button: { textTransform: 'none', fontWeight: 700, letterSpacing: '0.005em' },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          minHeight: 42,
          padding: '8px 16px',
          boxShadow: 'none',
          transition: 'background-color 140ms ease, border-color 140ms ease, transform 90ms ease',
          '&:hover': { boxShadow: 'none' },
          '&:active': { transform: 'scale(0.985)' },
        },
        sizeSmall: {
          minHeight: 34,
          padding: '5px 12px',
          fontSize: '0.78rem',
        },
        sizeLarge: {
          minHeight: 48,
          padding: '11px 20px',
          fontSize: '0.94rem',
        },
        containedSecondary: {
          backgroundColor: '#DC2626',
          color: '#FFFFFF',
          fontWeight: 800,
          '&:hover': { backgroundColor: '#B91C1C' },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          border: '1px solid #E2E8F0',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
          backgroundImage: 'none',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
      },
    },
    MuiTextField: {
      defaultProps: {
        variant: 'outlined',
        size: 'small',
      },
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            backgroundColor: '#FFFFFF',
            borderRadius: 10,
            '& fieldset': { borderColor: '#CBD5E1' },
            '&:hover fieldset': { borderColor: '#94A3B8' },
            '&.Mui-focused fieldset': {
              borderColor: '#DC2626',
              borderWidth: '1.5px',
            },
            '&.Mui-focused': {
              boxShadow: '0 0 0 3px rgba(220, 38, 38, 0.1)',
            },
          },
          '& .MuiInputLabel-root.Mui-focused': {
            color: '#DC2626',
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 700 },
      },
    },
    MuiDialog: {
      defaultProps: {
        TransitionComponent: MobileBottomSheetTransition,
      },
      styleOverrides: {
        container: {
          '@media (max-width: 767.95px)': {
            alignItems: 'flex-end !important',
            justifyContent: 'center !important',
          },
        },
        paper: {
          '@media (max-width: 767.95px)': {
            margin: '0px !important',
            width: '100% !important',
            maxWidth: '100% !important',
            borderRadius: '20px 20px 0 0 !important',
            maxHeight: '90vh !important',
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
            boxShadow: '0 -12px 36px rgba(15, 23, 42, 0.22) !important',
          },
        },
      },
    },
  },
});
