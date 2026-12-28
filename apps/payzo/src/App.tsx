import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Navbar } from '@/components/layout/Navbar';
import { AuthPage } from '@/pages/AuthPage';
import { BillsPage } from '@/pages/BillsPage';
import { HomePage } from '@/pages/HomePage';
import { ProfilePage } from '@/pages/ProfilePage';
import { RechargePage } from '@/pages/RechargePage';
import { SupportPage } from '@/pages/SupportPage';
import { TransactionsPage } from '@/pages/TransactionsPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Navbar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/recharge" element={<RechargePage />} />
        <Route path="/bills" element={<BillsPage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/login" element={<AuthPage defaultTab="login" />} />
        <Route path="/register" element={<AuthPage defaultTab="register" />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Footer />
      <MobileBottomNav />
    </BrowserRouter>
  );
};

export default App;
