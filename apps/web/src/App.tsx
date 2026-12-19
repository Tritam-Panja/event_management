import { lazy, Suspense } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { AdminLoginPage } from '@/features/auth/AdminLoginPage';
import { HealthPage } from '@/features/health/HealthPage';
import { HomePage } from '@/features/public/HomePage';
import { PublicLayout } from '@/features/public/PublicLayout';
import { PlaceholderPage } from '@/features/public/PublicPlaceholders';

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
              <PublicLayout>
                <PlaceholderPage
                  title="Checkout"
                  description="Customer OTP verification, payment, and booking confirmation will be implemented in the checkout phase."
                />
              </PublicLayout>
            }
          />
          <Route
            path="/login"
            element={
              <PublicLayout>
                <PlaceholderPage
                  title="Customer Sign In"
                  description="Phone OTP customer login will be implemented in the checkout & customer auth phase."
                />
              </PublicLayout>
            }
          />
          <Route
            path="/account/bookings"
            element={
              <PublicLayout>
                <PlaceholderPage
                  title="My Bookings"
                  description="Track your Mumbai celebration bookings here once customer login is enabled."
                />
              </PublicLayout>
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
