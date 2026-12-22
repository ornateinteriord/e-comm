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
import { PolicyPage } from '@/pages/PolicyPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { RidesPage } from '@/pages/RidesPage';
import { RideTrackPage } from '@/pages/RideTrackPage';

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
        <Route path="/rides" element={<RidesPage />} />
        <Route path="/rides/:id" element={<RideTrackPage />} />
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
