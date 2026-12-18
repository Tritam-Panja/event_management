import type { Prisma } from '../generated/prisma/client.js';
import { prisma } from './db.js';

export async function writeAudit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  meta?: Record<string, unknown>,
): Promise<void> {
  await prisma.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      ...(meta !== undefined ? { meta: meta as Prisma.InputJsonValue } : {}),
    },
  });
}
