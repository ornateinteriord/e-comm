import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { DemoNoticeBanner } from '@/components/layout/DemoNoticeBanner';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Navbar } from '@/components/layout/Navbar';
import { AboutPage } from '@/pages/AboutPage';
import { AuthPage } from '@/pages/AuthPage';
import { BookPage } from '@/pages/BookPage';
import { ContactPage } from '@/pages/ContactPage';
import { HomePage } from '@/pages/HomePage';
import { ProfilePage } from '@/pages/ProfilePage';
import { RidesPage } from '@/pages/RidesPage';
import { SupportPage } from '@/pages/SupportPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <DemoNoticeBanner />
      <Navbar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/book" element={<BookPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/login" element={<AuthPage defaultTab="login" />} />
        <Route path="/register" element={<AuthPage defaultTab="register" />} />
        <Route path="/auth" element={<AuthPage defaultTab="login" />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/rides" element={<RidesPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Footer />
      <MobileBottomNav />
    </BrowserRouter>
  );
};

export default App;
