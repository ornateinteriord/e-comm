import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { AppPermissionsGate } from '@/components/common/AppPermissionsGate';
import { AppUpdateBanner } from '@/components/common/AppUpdateBanner';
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

export const App: React.FC = () => {
  useEffect(() => {
    void notifyNativeOtaReady();
  }, []);

  return (
    <BrowserRouter>
      <Navbar />
      <Routes>
        <Route path="/" element={<HomePage />} />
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
  );
};

export default App;
