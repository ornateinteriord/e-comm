import React, { Suspense } from 'react';
import { Routes, Route, Navigate, useLocation, Outlet } from 'react-router';
import { Box, CircularProgress } from '@mui/material';
import AdminLayout from './layouts/AdminLayout.tsx';
import { useAdminAuthStore } from './store/auth.store.ts';

const LoginPage = React.lazy(() => import('./pages/LoginPage.tsx'));
const DashboardPage = React.lazy(() => import('./pages/DashboardPage.tsx'));
const ProductsPage = React.lazy(() => import('./pages/ProductsPage.tsx'));
const CategoriesPage = React.lazy(() => import('./pages/CategoriesPage.tsx'));
const SellersPage = React.lazy(() => import('./pages/SellersPage.tsx'));
const DeliveryPartnersPage = React.lazy(() => import('./pages/DeliveryPartnersPage.tsx'));
const RiderSupportPage = React.lazy(() => import('./pages/RiderSupportPage.tsx'));
const RiderApkPage = React.lazy(() => import('./pages/RiderApkPage.tsx'));
const StoresPage = React.lazy(() => import('./pages/StoresPage.tsx'));
const OrdersPage = React.lazy(() => import('./pages/OrdersPage.tsx'));
const InventoryPage = React.lazy(() => import('./pages/InventoryPage.tsx'));
const InvoicesPage = React.lazy(() => import('./pages/InvoicesPage.tsx'));
const CustomersPage = React.lazy(() => import('./pages/CustomersPage.tsx'));
const DataDeletionRequestsPage = React.lazy(() => import('./pages/DataDeletionRequestsPage.tsx'));
const ContactMessagesPage = React.lazy(() => import('./pages/ContactMessagesPage.tsx'));
const CouponsPage = React.lazy(() => import('./pages/CouponsPage.tsx'));
const AuditLogsPage = React.lazy(() => import('./pages/AuditLogsPage.tsx'));
const SystemHealthPage = React.lazy(() => import('./pages/SystemHealthPage.tsx'));
const RiderTestPage = React.lazy(() => import('./pages/RiderTestPage.tsx'));
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage.tsx'));
import ErrorBoundary from './components/ErrorBoundary.tsx';

function PageLoader() {
  return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
      <CircularProgress />
    </Box>
  );
}

function RequireAdmin({ children }: { children: React.ReactElement }) {
  const { isAuthenticated, user, clearAuth } = useAdminAuthStore();
  const allowedRoles = ['super_admin', 'admin', 'catalog_manager', 'inventory_manager', 'order_manager', 'finance_manager', 'support'];
  if (!isAuthenticated || !user || !allowedRoles.includes(user.role)) {
    if (isAuthenticated) clearAuth();
    return <Navigate to="/login" replace />;
  }
  return children;
}

function GuestRoute({ children }: { children?: React.ReactElement }) {
  const { isAuthenticated, user } = useAdminAuthStore();
  const allowedRoles = ['super_admin', 'admin', 'catalog_manager', 'inventory_manager', 'order_manager', 'finance_manager', 'support'];
  const location = useLocation();

  if (isAuthenticated && user && allowedRoles.includes(user.role)) {
    const params = new URLSearchParams(location.search);
    const redirectTo = params.get('redirect') || '/';
    return <Navigate to={redirectTo} replace />;
  }

  return children ? children : <Outlet />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Guest-only Auth Route: Logged-in admins are redirected to dashboard */}
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>

          {/* Hidden Developer Diagnostic Route - accessible without login */}
          <Route path="/system-health" element={<SystemHealthPage />} />
          <Route path="/dev/health" element={<SystemHealthPage />} />

          <Route
            element={
              <RequireAdmin>
                <AdminLayout />
              </RequireAdmin>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="products" element={<ProductsPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="sellers" element={<SellersPage />} />
            <Route path="delivery-partners" element={<DeliveryPartnersPage />} />
            <Route path="rider-support" element={<RiderSupportPage />} />
            <Route path="rider-apk" element={<RiderApkPage />} />
            <Route path="rider-test" element={<RiderTestPage />} />
            <Route path="stores" element={<Navigate to="/sellers" replace />} />
            <Route path="orders" element={<OrdersPage />} />
            <Route path="inventory" element={<InventoryPage />} />
            <Route path="invoices" element={<InvoicesPage />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="data-deletion-requests" element={<DataDeletionRequestsPage />} />
            <Route path="contact-messages" element={<ContactMessagesPage />} />
            <Route path="coupons" element={<CouponsPage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
            {/* Also accessible inside admin shell if logged in */}
            <Route path="system-health" element={<SystemHealthPage />} />
            <Route path="dev/health" element={<SystemHealthPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>

          {/* Fallback route for all other unknown paths */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
