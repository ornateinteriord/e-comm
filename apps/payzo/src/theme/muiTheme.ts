import { createTheme } from '@mui/material/styles';

export const payzoTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#0B1B53',
      light: '#1E3A8A',
      dark: '#071238',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#0D6EFD',
      light: '#60A5FA',
      dark: '#0B5ED7',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#FF8C00',
      light: '#FFB74D',
      dark: '#E67E00',
      contrastText: '#FFFFFF',
    },
    background: {
      default: '#F5F8FF',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#0B1B53',
      secondary: '#4B5563',
    },
    divider: '#E5E7EB',
  },
  typography: {
    fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    h1: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800 },
    h2: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800 },
    h3: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 700 },
    h4: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 700 },
    h5: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 700 },
    h6: { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  shape: {
    borderRadius: 10,
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          padding: '10px 18px',
          boxShadow: 'none',
          '&:hover': { boxShadow: 'none' },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: '#FFFFFF',
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          border: '1px solid #E2E8F0',
          boxShadow: '0 4px 14px rgba(11, 27, 83, 0.05)',
        },
      },
    },
  },
});
