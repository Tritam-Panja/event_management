import { Router } from 'express';
import { PERMISSIONS } from '@celebration/shared';
import { requireAuth, requirePermission, requireRole } from '../../lib/middleware/auth.js';
import * as ctrl from './controller.js';

export const availabilityAdminRouter = Router();

availabilityAdminRouter.use(requireAuth, requireRole('ADMIN', 'STAFF'));

// Slot templates & slots (STAFF + ADMIN)
availabilityAdminRouter.get(
  '/templates',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.listTemplatesHandler,
);
availabilityAdminRouter.post(
  '/templates',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.createTemplateHandler,
);
availabilityAdminRouter.patch(
  '/templates/:id',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.updateTemplateHandler,
);

availabilityAdminRouter.get(
  '/slots',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.listAdminSlotsHandler,
);
availabilityAdminRouter.post(
  '/slots/generate',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.generateSlotsHandler,
);
availabilityAdminRouter.patch(
  '/slots/:id/capacity',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.updateSlotCapacityHandler,
);
availabilityAdminRouter.patch(
  '/slots/:id/block',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.blockSlotHandler,
);
availabilityAdminRouter.post(
  '/slots/block-date',
  requirePermission(PERMISSIONS.SLOTS_MANAGE),
  ctrl.blockDateHandler,
);

// Service areas (ADMIN only)
availabilityAdminRouter.get(
  '/service-areas',
  requirePermission(PERMISSIONS.SERVICE_AREAS_MANAGE),
  ctrl.listServiceAreasHandler,
);
availabilityAdminRouter.post(
  '/service-areas',
  requirePermission(PERMISSIONS.SERVICE_AREAS_MANAGE),
  ctrl.createServiceAreaHandler,
);
availabilityAdminRouter.patch(
  '/service-areas/:id',
  requirePermission(PERMISSIONS.SERVICE_AREAS_MANAGE),
  ctrl.updateServiceAreaHandler,
);
