import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { AdminLoginPage } from '@/features/auth/AdminLoginPage';
import { HealthPage } from '@/features/health/HealthPage';
import { HomePage } from '@/features/public/HomePage';
import { PublicLayout } from '@/features/public/PublicLayout';
import { CustomerGuard } from '@/features/customer/CustomerGuard';
import { CustomerLoginPage } from '@/features/customer/CustomerLoginPage';

const CheckoutPage = lazy(() =>
  import('@/features/booking/CheckoutPage').then((m) => ({ default: m.CheckoutPage })),
);
const BookingPaymentPlaceholderPage = lazy(() =>
  import('@/features/booking/BookingPaymentPlaceholderPage').then((m) => ({
    default: m.BookingPaymentPlaceholderPage,
  })),
);

const CustomerProfilePage = lazy(() =>
  import('@/features/customer/CustomerProfilePage').then((m) => ({
    default: m.CustomerProfilePage,
  })),
);
const CustomerAddressesPage = lazy(() =>
  import('@/features/customer/CustomerAddressesPage').then((m) => ({
    default: m.CustomerAddressesPage,
  })),
);
const CustomerBookingsPage = lazy(() =>
  import('@/features/customer/CustomerBookingsPage').then((m) => ({
    default: m.CustomerBookingsPage,
  })),
);

const CategoryListingPage = lazy(() =>
  import('@/features/public/CategoryListingPage').then((m) => ({ default: m.CategoryListingPage })),
);
const ExperienceDetailPage = lazy(() =>
  import('@/features/public/ExperienceDetailPage').then((m) => ({
    default: m.ExperienceDetailPage,
  })),
);
const CmsPageView = lazy(() => import('@/features/public/CmsPageView'));
const ContactPage = lazy(() => import('@/features/public/ContactPage'));
const HelpPage = lazy(() => import('@/features/public/HelpPage'));
const OffersPage = lazy(() => import('@/features/public/OffersPage'));
const SearchResultsPage = lazy(() => import('@/features/public/SearchResultsPage'));
const NotFoundPage = lazy(() => import('@/features/public/NotFoundPage'));
const AdminRoutes = lazy(() => import('@/features/admin/AdminRoutes'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

function PublicSuspense({ children }: { children: React.ReactNode }) {
  return (
    <PublicLayout>
      <Suspense fallback={<div className="mx-auto max-w-7xl p-6 text-sm">Loading...</div>}>
        {children}
      </Suspense>
    </PublicLayout>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Public storefront routes (never call /api/auth/me) */}
          <Route
            path="/"
            element={
              <PublicLayout>
                <HomePage />
              </PublicLayout>
            }
          />
          <Route
            path="/experiences"
            element={
              <PublicSuspense>
                <CategoryListingPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/experiences/:categorySlug"
            element={
              <PublicSuspense>
                <CategoryListingPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/experience/:slug"
            element={
              <PublicSuspense>
                <ExperienceDetailPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/search"
            element={
              <PublicSuspense>
                <SearchResultsPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/about"
            element={
              <PublicSuspense>
                <CmsPageView slug="about" />
              </PublicSuspense>
            }
          />
          <Route
            path="/contact"
            element={
              <PublicSuspense>
                <ContactPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/help"
            element={
              <PublicSuspense>
                <HelpPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/offers"
            element={
              <PublicSuspense>
                <OffersPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/terms"
            element={
              <PublicSuspense>
                <CmsPageView slug="terms" />
              </PublicSuspense>
            }
          />
          <Route
            path="/privacy"
            element={
              <PublicSuspense>
                <CmsPageView slug="privacy" />
              </PublicSuspense>
            }
          />
          <Route
            path="/refund-policy"
            element={
              <PublicSuspense>
                <CmsPageView slug="refund-policy" />
              </PublicSuspense>
            }
          />
          <Route
            path="/checkout"
            element={
              <PublicSuspense>
                <CheckoutPage />
              </PublicSuspense>
            }
          />
          <Route
            path="/bookings/:id/pay"
            element={
              <PublicSuspense>
                <CustomerGuard>
                  <BookingPaymentPlaceholderPage />
                </CustomerGuard>
              </PublicSuspense>
            }
          />
          <Route
            path="/login"
            element={
              <PublicLayout>
                <CustomerLoginPage />
              </PublicLayout>
            }
          />
          <Route
            path="/account/profile"
            element={
              <PublicSuspense>
                <CustomerGuard>
                  <CustomerProfilePage />
                </CustomerGuard>
              </PublicSuspense>
            }
          />
          <Route
            path="/account/addresses"
            element={
              <PublicSuspense>
                <CustomerGuard>
                  <CustomerAddressesPage />
                </CustomerGuard>
              </PublicSuspense>
            }
          />
          <Route
            path="/account/bookings"
            element={
              <PublicSuspense>
                <CustomerGuard>
                  <CustomerBookingsPage />
                </CustomerGuard>
              </PublicSuspense>
            }
          />
          <Route path="/health" element={<HealthPage />} />

          {/* Admin routes (scoped AuthProvider) */}
          <Route
            path="/admin/login"
            element={
              <AuthProvider>
                <AdminLoginPage />
              </AuthProvider>
            }
          />
          <Route
            path="/admin/*"
            element={
              <AuthProvider>
                <Suspense fallback={<div className="p-6 text-sm">Loading admin...</div>}>
                  <AdminRoutes />
                </Suspense>
              </AuthProvider>
            }
          />

          {/* Branded 404 catch-all */}
          <Route
            path="*"
            element={
              <PublicSuspense>
                <NotFoundPage />
              </PublicSuspense>
            }
          />
        </Routes>
      </BrowserRouter>
      <Toaster />
    </QueryClientProvider>
  );
}

export default App;
