import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import {
  adminSettingsUpdateSchema,
  hasPermission,
  PERMISSIONS,
  type AdminSettingsUpdateInput,
  type AuthUser,
} from '@celebration/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { writeAudit } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { ForbiddenError } from '../../lib/errors.js';
import { requireAuth, requirePermission, requireRole } from '../../lib/middleware/auth.js';
import { getAuthenticatedUser } from '../auth/service.js';

export async function getAdminSettings(actor: AuthUser) {
  if (!hasPermission(actor.role, PERMISSIONS.SETTINGS_MANAGE)) {
    throw new ForbiddenError(`Missing permission: ${PERMISSIONS.SETTINGS_MANAGE}`);
  }
  const rows = await prisma.setting.findMany({ orderBy: { key: 'asc' } });
  const map: Record<string, unknown> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

export async function updateAdminSettings(actor: AuthUser, input: AdminSettingsUpdateInput) {
  if (!hasPermission(actor.role, PERMISSIONS.SETTINGS_MANAGE)) {
    throw new ForbiddenError(`Missing permission: ${PERMISSIONS.SETTINGS_MANAGE}`);
  }

  const entries = Object.entries(input).filter(([, val]) => val !== undefined);
  if (entries.length === 0) {
    return getAdminSettings(actor);
  }

  const keys = entries.map(([k]) => k);
  const existingRows = await prisma.setting.findMany({
    where: { key: { in: keys } },
  });
  const before: Record<string, unknown> = {};
  for (const r of existingRows) {
    before[r.key] = r.value;
  }

  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.setting.upsert({
        where: { key },
        update: { value: value as Prisma.InputJsonValue },
        create: { key, value: value as Prisma.InputJsonValue },
      }),
    ),
  );

  await writeAudit(actor.id, 'content.settings.update', 'setting', 'batch', {
    before,
    after: input,
  });

  return getAdminSettings(actor);
}

export const settingsAdminRouter = Router();
settingsAdminRouter.use(requireAuth, requireRole('ADMIN'));

settingsAdminRouter.get(
  '/',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = getAuthenticatedUser(req.user);
      const data = await getAdminSettings(actor);
      res.json({ ok: true, data });
    } catch (err) {
      next(err);
    }
  },
);

settingsAdminRouter.patch(
  '/',
  requirePermission(PERMISSIONS.SETTINGS_MANAGE),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actor = getAuthenticatedUser(req.user);
      const input = adminSettingsUpdateSchema.parse(req.body);
      const data = await updateAdminSettings(actor, input);
      res.json({ ok: true, data });
    } catch (err) {
      next(err);
    }
  },
);
