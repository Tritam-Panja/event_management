import { Route, Routes } from 'react-router-dom';
import { PERMISSIONS } from '@celebration/shared';
import { AdminGuard, PermissionGuard } from '@/features/auth/AdminGuard';
import { AdminLayout } from './AdminLayout';
import { AdminSectionPlaceholder } from './AdminSectionPlaceholder';
import { AddonsPage } from '@/features/catalogue/AddonsPage';
import { CategoriesPage } from '@/features/catalogue/CategoriesPage';
import { ExperienceEditorPage } from '@/features/catalogue/ExperienceEditorPage';
import { ExperiencesPage } from '@/features/catalogue/ExperiencesPage';

export default function AdminRoutes() {
  return (
    <AdminGuard>
      <Routes>
        <Route element={<AdminLayout />}>
          <Route
            index
            element={
              <PermissionGuard permission={PERMISSIONS.BOOKINGS_READ}>
                <AdminSectionPlaceholder
                  title="Bookings"
                  description="View and manage Mumbai celebration bookings and statuses."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="catalogue"
            element={
              <PermissionGuard permission={PERMISSIONS.CATALOGUE_EDIT_TEXT}>
                <ExperiencesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="catalogue/:id"
            element={
              <PermissionGuard permission={PERMISSIONS.CATALOGUE_EDIT_TEXT}>
                <ExperienceEditorPage />
              </PermissionGuard>
            }
          />
          <Route
            path="categories"
            element={
              <PermissionGuard permission={PERMISSIONS.CATALOGUE_EDIT_TEXT}>
                <CategoriesPage />
              </PermissionGuard>
            }
          />
          <Route
            path="addons"
            element={
              <PermissionGuard permission={PERMISSIONS.CATALOGUE_EDIT_TEXT}>
                <AddonsPage />
              </PermissionGuard>
            }
          />
          <Route
            path="pricing"
            element={
              <PermissionGuard permission={PERMISSIONS.CATALOGUE_EDIT_PRICE}>
                <AdminSectionPlaceholder
                  title="Pricing & Packages"
                  description="Admin-only control for experience, package, and add-on pricing."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="slots"
            element={
              <PermissionGuard permission={PERMISSIONS.SLOTS_MANAGE}>
                <AdminSectionPlaceholder
                  title="Slots & Availability"
                  description="Manage slot templates, dated slot capacities, and blocks."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="coupons"
            element={
              <PermissionGuard permission={PERMISSIONS.COUPONS_MANAGE}>
                <AdminSectionPlaceholder
                  title="Coupons"
                  description="Admin-only discount code management."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="refunds"
            element={
              <PermissionGuard permission={PERMISSIONS.REFUNDS_CREATE}>
                <AdminSectionPlaceholder
                  title="Refunds"
                  description="Admin-only refund initiation and tracking."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="reviews"
            element={
              <PermissionGuard permission={PERMISSIONS.REVIEWS_MODERATE}>
                <AdminSectionPlaceholder
                  title="Reviews"
                  description="Moderate curated customer reviews."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="leads"
            element={
              <PermissionGuard permission={PERMISSIONS.LEADS_MANAGE}>
                <AdminSectionPlaceholder
                  title="Leads"
                  description="Follow up on custom enquiry leads."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="service-areas"
            element={
              <PermissionGuard permission={PERMISSIONS.SERVICE_AREAS_MANAGE}>
                <AdminSectionPlaceholder
                  title="Service Areas"
                  description="Admin-only Mumbai pincode serviceability and travel charges."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="settings"
            element={
              <PermissionGuard permission={PERMISSIONS.SETTINGS_MANAGE}>
                <AdminSectionPlaceholder
                  title="Settings"
                  description="Admin-only platform settings and CMS pages."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="staff"
            element={
              <PermissionGuard permission={PERMISSIONS.STAFF_MANAGE}>
                <AdminSectionPlaceholder
                  title="Staff Accounts"
                  description="Admin-only staff account management."
                />
              </PermissionGuard>
            }
          />
          <Route
            path="audit"
            element={
              <PermissionGuard permission={PERMISSIONS.AUDIT_READ}>
                <AdminSectionPlaceholder
                  title="Audit Logs"
                  description="Admin-only immutable audit trail."
                />
              </PermissionGuard>
            }
          />
        </Route>
      </Routes>
    </AdminGuard>
  );
}
