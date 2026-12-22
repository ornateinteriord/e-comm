import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { ErrorOutline as ErrorIcon, Home as HomeIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { useAuthStore } from '@/store/useAuthStore';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled VayGo Partner error:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  private handleSignOut = () => {
    try {
      useAuthStore.getState().clearAuth();
    } catch {
      // ignore
    }
    window.location.href = '/login';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2, bgcolor: '#F8FAFC' }}>
          <Paper elevation={0} sx={{ maxWidth: 420, width: '100%', p: 3, borderRadius: 3, border: '1px solid #E2E8F0', textAlign: 'center' }}>
            <Box sx={{ width: 52, height: 52, borderRadius: '50%', bgcolor: '#FEF2F2', color: '#DC2626', display: 'grid', placeItems: 'center', mx: 'auto', mb: 1.5 }}>
              <ErrorIcon />
            </Box>
            <Typography variant="h6" fontWeight={800} sx={{ mb: 0.75 }}>Something went wrong</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              {this.state.error?.message || 'An unexpected screen error occurred. Reload to resume your session cleanly.'}
            </Typography>
            <Stack spacing={1}>
              <Button fullWidth variant="contained" color="secondary" startIcon={<RefreshIcon />} onClick={this.handleReload}>
                Reload App
              </Button>
              <Stack direction="row" spacing={1}>
                <Button fullWidth variant="outlined" startIcon={<HomeIcon />} onClick={() => (window.location.href = '/')}>
                  Home
                </Button>
                <Button fullWidth variant="text" color="error" onClick={this.handleSignOut}>
                  Reset Session
                </Button>
              </Stack>
            </Stack>
          </Paper>
        </Box>
      );
    }
    return this.props.children;
  }
}
