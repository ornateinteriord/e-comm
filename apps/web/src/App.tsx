import React, { Suspense, useEffect } from 'react';
import { Routes, Route } from 'react-router';
import { CircularProgress, Box } from '@mui/material';
import StorefrontLayout from './layouts/StorefrontLayout.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';
import ScrollToTop from './components/ScrollToTop.tsx';
import GuestRoute from './components/GuestRoute.tsx';
import ProtectedRoute from './components/ProtectedRoute.tsx';
import { useAppReleaseStore } from './store/appRelease.store.ts';

// Lazy-loaded pages for code splitting
const HomePage = React.lazy(() => import('./pages/HomePage.tsx'));
const SearchPage = React.lazy(() => import('./pages/SearchPage.tsx'));
const CategoryPage = React.lazy(() => import('./pages/CategoryPage.tsx'));
const ProductDetailPage = React.lazy(() => import('./pages/ProductDetailPage.tsx'));
const CartPage = React.lazy(() => import('./pages/CartPage.tsx'));
const CheckoutPage = React.lazy(() => import('./pages/CheckoutPage.tsx'));
const PaymentReturnPage = React.lazy(() => import('./pages/PaymentReturnPage.tsx'));
const OrdersPage = React.lazy(() => import('./pages/OrdersPage.tsx'));
const OrderDetailPage = React.lazy(() => import('./pages/OrderDetailPage.tsx'));
const WishlistPage = React.lazy(() => import('./pages/WishlistPage.tsx'));
const WalletPage = React.lazy(() => import('./pages/WalletPage.tsx'));
const AccountPage = React.lazy(() => import('./pages/AccountPage.tsx'));
const LoginPage = React.lazy(() => import('./pages/LoginPage.tsx'));
const RegisterPage = React.lazy(() => import('./pages/RegisterPage.tsx'));
const PrivacyPolicyPage = React.lazy(() => import('./pages/PrivacyPolicyPage.tsx'));
const TermsPage = React.lazy(() => import('./pages/TermsPage.tsx'));
const ContactPage = React.lazy(() => import('./pages/ContactPage.tsx'));
const DeliveryPartnerPage = React.lazy(() => import('./pages/DeliveryPartnerPage.tsx'));
const DataDeletionInstructionsPage = React.lazy(() => import('./pages/DataDeletionInstructionsPage.tsx'));
const WhatsAppTestPage = React.lazy(() => import('./pages/WhatsAppTestPage.tsx'));
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage.tsx'));

function PageLoader() {
  return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
      <CircularProgress />
    </Box>
  );
}

export default function App() {
  const fetchReleaseOnce = useAppReleaseStore((s) => s.fetchReleaseOnce);

  useEffect(() => {
    void fetchReleaseOnce();
  }, [fetchReleaseOnce]);

  return (
    <ErrorBoundary>
      <ScrollToTop />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route element={<StorefrontLayout />}>
            <Route index element={<HomePage />} />
            <Route path="search" element={<SearchPage />} />
            <Route path="categories/:slug" element={<CategoryPage />} />
            <Route path="products/:slug" element={<ProductDetailPage />} />
            <Route path="cart" element={<CartPage />} />

            {/* Protected Customer Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="checkout" element={<CheckoutPage />} />
              <Route path="payment/return" element={<PaymentReturnPage />} />
              <Route path="orders" element={<OrdersPage />} />
              <Route path="orders/:id" element={<OrderDetailPage />} />
              <Route path="wishlist" element={<WishlistPage />} />
              <Route path="wallet" element={<WalletPage />} />
              <Route path="account" element={<AccountPage />} />
            </Route>

            {/* Guest-only routes: Logged-in users are redirected to home */}
            <Route element={<GuestRoute />}>
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
            </Route>

            <Route path="privacy-policy" element={<PrivacyPolicyPage />} />
            <Route path="terms-and-conditions" element={<TermsPage />} />
            <Route path="contact" element={<ContactPage />} />
            <Route path="contact-us" element={<ContactPage />} />
            <Route path="delivery" element={<DeliveryPartnerPage />} />
            <Route path="delivery-partner" element={<DeliveryPartnerPage />} />
            <Route path="data-deletion-requests" element={<DataDeletionInstructionsPage />} />
            <Route path="data-deletion-instructions" element={<DataDeletionInstructionsPage />} />
            <Route path="data-deletion" element={<DataDeletionInstructionsPage />} />
            <Route path="whatsapp-test" element={<WhatsAppTestPage />} />
            <Route path="test/whatsapp" element={<WhatsAppTestPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
