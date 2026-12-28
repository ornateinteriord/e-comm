import React, { useEffect, useRef, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { App as CapApp } from '@capacitor/app';
import { Alert, Box } from '@mui/material';
import { WifiOff as OfflineIcon } from '@mui/icons-material';
import { AppPermissionsGate } from '@/components/common/AppPermissionsGate';
import { AppUpdateBanner } from '@/components/common/AppUpdateBanner';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Navbar } from '@/components/layout/Navbar';
import { notifyNativeOtaReady } from '@/hooks/useAppUpdater';
import { AuthPage } from '@/pages/AuthPage';
import { BookPage } from '@/pages/BookPage';
import { HomePage } from '@/pages/HomePage';
import { OrdersPage } from '@/pages/OrdersPage';
import { OrderTrackPage } from '@/pages/OrderTrackPage';
import { PolicyPage } from '@/pages/PolicyPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { queryClient } from '@/services/queryClient';
import { useAuthStore } from '@/store/useAuthStore';
import { consumeNativeBack } from '@/utils/nativeBack';
import { isNativeApp } from '@/utils/platform';
// 
function CustomerLifecycleGuards() {
  const navigate = useNavigate();
  const location = useLocation();
  const navigateRef = useRef(navigate);
  const pathRef = useRef(location.pathname);

  useEffect(() => {
    navigateRef.current = navigate;
    pathRef.current = location.pathname;
  }, [navigate, location.pathname]);

  useEffect(() => {
    let active = true;
    const native = isNativeApp();

    const stateHandle = CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void queryClient.invalidateQueries({ queryKey: ['vaygo-orders'] });
        void queryClient.invalidateQueries({ queryKey: ['vaygo-order-detail'] });
      }
    });

    if (!native) {
      return () => {
        active = false;
        void stateHandle.then((h) => h.remove()).catch(() => undefined);
      };
    }

    const backHandle = CapApp.addListener('backButton', ({ canGoBack }) => {
      if (!active) return;
      if (consumeNativeBack()) return;
      const cur = pathRef.current;
      if (cur !== '/') {
        if ((cur === '/login' || cur === '/register') && !useAuthStore.getState().role) {
          navigateRef.current('/', { replace: true });
        } else if (canGoBack && window.history.length > 1) {
          navigateRef.current(-1);
        } else {
          navigateRef.current('/', { replace: true });
        }
        return;
      }
      if (canGoBack) navigateRef.current(-1);
      else void CapApp.exitApp();
    });

    return () => {
      active = false;
      void stateHandle.then((h) => h.remove()).catch(() => undefined);
      void backHandle.then((h) => h.remove()).catch(() => undefined);
    };
  }, []);

  return null;
}

export const App: React.FC = () => {
  const native = isNativeApp();
  const [isOnlineNet, setIsOnlineNet] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    void notifyNativeOtaReady();
    const onOnline = () => setIsOnlineNet(true);
    const onOffline = () => setIsOnlineNet(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <CustomerLifecycleGuards />
          <Navbar />
          {!isOnlineNet && (
            <Box sx={{ px: 2, pt: 1, bgcolor: '#F4F6F9' }}>
              <Alert severity="warning" icon={<OfflineIcon fontSize="small" />} sx={{ borderRadius: 2 }}>
                You are offline. Reconnect to fetch live vehicle fares and track bookings.
              </Alert>
            </Box>
          )}
          <Routes>
            <Route path="/" element={native ? <BookPage /> : <HomePage />} />
            <Route path="/home" element={<HomePage />} />
            <Route path="/login" element={<AuthPage defaultTab="login" />} />
            <Route path="/register" element={<AuthPage defaultTab="register" />} />
            <Route path="/book" element={<BookPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrderTrackPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/privacy-policy" element={<PolicyPage policy="privacy" />} />
            <Route path="/terms" element={<PolicyPage policy="terms" />} />
            <Route path="/refund-policy" element={<PolicyPage policy="refund" />} />
            <Route path="/cookies-policy" element={<PolicyPage policy="cookies" />} />
            <Route path="/safety-policy" element={<PolicyPage policy="safety" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <MobileBottomNav />
          <AppPermissionsGate />
          <AppUpdateBanner />
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
};

export default App;
