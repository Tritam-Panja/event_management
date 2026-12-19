import { publicOffersResponseSchema, type PublicOffersResponse } from '@celebration/shared';
import { prisma } from '../../lib/db.js';

export async function getPublicOffers(): Promise<PublicOffersResponse> {
  const now = new Date();
  const rows = await prisma.coupon.findMany({
    where: {
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ],
    },
    orderBy: [{ expiresAt: 'asc' }, { code: 'asc' }],
    select: {
      code: true,
      discountType: true,
      value: true,
      maxDiscountPaise: true,
      minOrderPaise: true,
      expiresAt: true,
      maxUses: true,
      usedCount: true,
    },
  });

  const available = rows
    .filter((c) => c.maxUses === null || c.usedCount < c.maxUses)
    .map((c) => ({
      code: c.code,
      discountType: c.discountType,
      value: c.value,
      maxDiscountPaise: c.maxDiscountPaise,
      minOrderPaise: c.minOrderPaise,
      expiresAt: c.expiresAt ? c.expiresAt.toISOString() : null,
    }));

  return publicOffersResponseSchema.parse({ offers: available });
}
