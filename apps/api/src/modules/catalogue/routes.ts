import { Router } from 'express';
import { PERMISSIONS } from '@celebration/shared';
import { requireAuth, requirePermission, requireRole } from '../../lib/middleware/auth.js';
import * as ctrl from './controller.js';
import { uploadMiddleware, uploadRateLimiter } from './upload.js';

export const catalogueAdminRouter = Router();

catalogueAdminRouter.use(requireAuth, requireRole('ADMIN', 'STAFF'));

// Categories
catalogueAdminRouter.get(
  '/categories',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.listCategoriesHandler,
);
catalogueAdminRouter.post(
  '/categories',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.createCategoryHandler,
);
catalogueAdminRouter.put(
  '/categories/reorder',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.reorderCategoriesHandler,
);
catalogueAdminRouter.patch(
  '/categories/:id',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.updateCategoryHandler,
);

// Experiences
catalogueAdminRouter.get(
  '/experiences',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.listExperiencesHandler,
);
catalogueAdminRouter.post(
  '/experiences',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_PRICE),
  ctrl.createExperienceHandler,
);
catalogueAdminRouter.get(
  '/experiences/:id',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.getExperienceHandler,
);
catalogueAdminRouter.patch(
  '/experiences/:id',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.updateExperienceHandler,
);

// Images
catalogueAdminRouter.post(
  '/experiences/:id/images',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.addImageHandler,
);
catalogueAdminRouter.put(
  '/experiences/:id/images/reorder',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.reorderImagesHandler,
);
catalogueAdminRouter.delete(
  '/experiences/:id/images/:imageId',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.deleteImageHandler,
);

// FAQs
catalogueAdminRouter.post(
  '/experiences/:id/faqs',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.createFaqHandler,
);
catalogueAdminRouter.put(
  '/experiences/:id/faqs/reorder',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.reorderFaqsHandler,
);
catalogueAdminRouter.patch(
  '/experiences/:id/faqs/:faqId',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.updateFaqHandler,
);
catalogueAdminRouter.delete(
  '/experiences/:id/faqs/:faqId',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.deleteFaqHandler,
);

// Packages
catalogueAdminRouter.post(
  '/experiences/:id/packages',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_PRICE),
  ctrl.createPackageHandler,
);
catalogueAdminRouter.put(
  '/experiences/:id/packages/reorder',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.reorderPackagesHandler,
);
catalogueAdminRouter.patch(
  '/experiences/:id/packages/:packageId',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.updatePackageHandler,
);

// Experience <-> Add-ons
catalogueAdminRouter.put(
  '/experiences/:id/addons',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.syncExperienceAddonsHandler,
);

// Add-ons
catalogueAdminRouter.get(
  '/addons',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.listAddonsHandler,
);
catalogueAdminRouter.post(
  '/addons',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_PRICE),
  ctrl.createAddonHandler,
);
catalogueAdminRouter.patch(
  '/addons/:id',
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  ctrl.updateAddonHandler,
);

// Uploads router
export const uploadsAdminRouter = Router();
uploadsAdminRouter.post(
  '/',
  requireAuth,
  requireRole('ADMIN', 'STAFF'),
  requirePermission(PERMISSIONS.CATALOGUE_EDIT_TEXT),
  uploadRateLimiter,
  uploadMiddleware.single('file'),
  ctrl.uploadImageHandler,
);
