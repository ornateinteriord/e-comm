import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Navbar } from '@/components/layout/Navbar';
import { AuthPage } from '@/pages/AuthPage';
import { BookPage } from '@/pages/BookPage';
import { HomePage } from '@/pages/HomePage';
import { OrdersPage } from '@/pages/OrdersPage';
import { OrderTrackPage } from '@/pages/OrderTrackPage';
import { PartnerDashboardPage } from '@/pages/PartnerDashboardPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { PolicyPage } from '@/pages/PolicyPage';

export const App: React.FC = () => {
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
        <Route path="/partner" element={<PartnerDashboardPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/privacy-policy" element={<PolicyPage policy="privacy" />} />
        <Route path="/terms" element={<PolicyPage policy="terms" />} />
        <Route path="/refund-policy" element={<PolicyPage policy="refund" />} />
        <Route path="/cookies-policy" element={<PolicyPage policy="cookies" />} />
        <Route path="/safety-policy" element={<PolicyPage policy="safety" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <MobileBottomNav />
    </BrowserRouter>
  );
};

export default App;
