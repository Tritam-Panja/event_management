import {
  formatINR,
  roundHalfUpPercent,
  type BookingAddonSelection,
} from '@celebration/shared';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/db.js';
import { NotFoundError, ValidationError } from '../../lib/errors.js';

export type DbClient = typeof prisma | Prisma.TransactionClient;

export interface ResolvedAddonItem {
  addonId: string;
  name: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
}

export interface ServerPricingResult {
  experience: {
    id: string;
    title: string;
    slug: string;
    minLeadHours: number | null;
    customisationFields: unknown;
  };
  pkg: {
    id: string;
    name: string;
    pricePaise: number;
  };
  resolvedAddons: ResolvedAddonItem[];
  serviceArea: {
    id: string;
    pincode: string;
    areaName: string;
    travelChargePaise: number;
  } | null;
  coupon: {
    id: string;
    code: string;
    discountType: 'PERCENT' | 'FLAT';
    value: number;
    maxDiscountPaise: number | null;
    minOrderPaise: number;
    maxUses: number | null;
    usedCount: number;
    perUserLimit: number | null;
  } | null;
  packagePricePaise: number;
  addonsTotalPaise: number;
  travelChargePaise: number;
  discountPaise: number;
  totalPaise: number;
  advanceDuePaise: number;
  advancePercentage: number;
  appliedCouponCode: string | null;
}

export function mergeAddonSelections(
  addons?: BookingAddonSelection[],
  addonIds?: string[],
): Map<string, number> {
  const merged = new Map<string, number>();

  if (addons) {
    for (const item of addons) {
      const next = (merged.get(item.addonId) ?? 0) + item.quantity;
      if (next > 10) {
        throw new ValidationError('Maximum quantity per add-on is 10');
      }
      merged.set(item.addonId, next);
    }
  }

  if (addonIds) {
    for (const id of addonIds) {
      if (!addons?.some((a) => a.addonId === id)) {
        const next = (merged.get(id) ?? 0) + 1;
        if (next > 10) {
          throw new ValidationError('Maximum quantity per add-on is 10');
        }
        merged.set(id, next);
      }
    }
  }

  return merged;
}

export async function calculateServerPricing(
  db: DbClient,
  params: {
    experienceId: string;
    packageId: string;
    addons?: BookingAddonSelection[] | undefined;
    addonIds?: string[] | undefined;
    pincode?: string | undefined;
    couponCode?: string | null | undefined;
    userId?: string | null | undefined;
    requireServiceablePincode: boolean;
  },
): Promise<ServerPricingResult> {
  const experience = await db.experience.findFirst({
    where: { id: params.experienceId, isActive: true },
    select: {
      id: true,
      title: true,
      slug: true,
      minLeadHours: true,
      customisationFields: true,
    },
  });

  if (!experience) {
    throw new NotFoundError('Experience not found');
  }

  const pkg = await db.package.findFirst({
    where: {
      id: params.packageId,
      experienceId: experience.id,
      isActive: true,
    },
    select: { id: true, name: true, pricePaise: true },
  });

  if (!pkg) {
    throw new ValidationError('Selected package is not available for this experience');
  }

  const mergedAddons = mergeAddonSelections(params.addons, params.addonIds);
  const requestedAddonIds = Array.from(mergedAddons.keys());
  const resolvedAddons: ResolvedAddonItem[] = [];

  if (requestedAddonIds.length > 0) {
    const linkedAddons = await db.experienceAddon.findMany({
      where: {
        experienceId: experience.id,
        addonId: { in: requestedAddonIds },
        addon: { isActive: true },
      },
      select: {
        addon: {
          select: { id: true, name: true, pricePaise: true },
        },
      },
    });

    const byId = new Map(linkedAddons.map((row) => [row.addon.id, row.addon]));
    for (const [addonId, quantity] of mergedAddons.entries()) {
      const found = byId.get(addonId);
      if (!found) {
        throw new ValidationError('One or more selected add-ons are not available');
      }
      resolvedAddons.push({
        addonId: found.id,
        name: found.name,
        unitPricePaise: found.pricePaise,
        quantity,
        lineTotalPaise: found.pricePaise * quantity,
      });
    }
  }

  let serviceArea: ServerPricingResult['serviceArea'] = null;
  let travelChargePaise = 0;

  if (params.pincode) {
    const area = await db.serviceArea.findFirst({
      where: { pincode: params.pincode, isActive: true },
      select: { id: true, pincode: true, areaName: true, travelChargePaise: true },
    });
    if (!area) {
      throw new ValidationError('Sorry, we do not currently serve this pincode');
    }
    serviceArea = area;
    travelChargePaise = area.travelChargePaise;
  } else if (params.requireServiceablePincode) {
    throw new ValidationError('A serviceable pincode is required');
  }

  const packagePricePaise = pkg.pricePaise;
  const addonsTotalPaise = resolvedAddons.reduce((sum, item) => sum + item.lineTotalPaise, 0);
  const subtotalPaise = packagePricePaise + addonsTotalPaise;

  let coupon: ServerPricingResult['coupon'] = null;
  let discountPaise = 0;
  let appliedCouponCode: string | null = null;

  const trimmedCode = params.couponCode?.trim();
  if (trimmedCode) {
    const upperCode = trimmedCode.toUpperCase();
    const now = new Date();
    const foundCoupon = await db.coupon.findUnique({
      where: { code: upperCode },
    });

    const genericMsg = 'Coupon is invalid or not applicable';

    if (
      !foundCoupon ||
      !foundCoupon.isActive ||
      (foundCoupon.startsAt && foundCoupon.startsAt > now) ||
      (foundCoupon.expiresAt && foundCoupon.expiresAt < now) ||
      (foundCoupon.maxUses !== null && foundCoupon.usedCount >= foundCoupon.maxUses)
    ) {
      throw new ValidationError(genericMsg);
    }

    if (subtotalPaise < foundCoupon.minOrderPaise) {
      throw new ValidationError(
        params.userId
          ? `Minimum order of ${formatINR(foundCoupon.minOrderPaise)} required for this coupon`
          : genericMsg,
      );
    }

    if (params.userId && foundCoupon.perUserLimit !== null) {
      const userRedemptions = await db.couponRedemption.count({
        where: { couponId: foundCoupon.id, userId: params.userId },
      });
      if (userRedemptions >= foundCoupon.perUserLimit) {
        throw new ValidationError('You have already reached the usage limit for this coupon');
      }
    }

    if (foundCoupon.discountType === 'PERCENT') {
      let computed = roundHalfUpPercent(subtotalPaise, foundCoupon.value);
      if (foundCoupon.maxDiscountPaise !== null) {
        computed = Math.min(computed, foundCoupon.maxDiscountPaise);
      }
      discountPaise = Math.min(computed, subtotalPaise);
    } else {
      discountPaise = Math.min(foundCoupon.value, subtotalPaise);
    }

    coupon = {
      id: foundCoupon.id,
      code: foundCoupon.code,
      discountType: foundCoupon.discountType,
      value: foundCoupon.value,
      maxDiscountPaise: foundCoupon.maxDiscountPaise,
      minOrderPaise: foundCoupon.minOrderPaise,
      maxUses: foundCoupon.maxUses,
      usedCount: foundCoupon.usedCount,
      perUserLimit: foundCoupon.perUserLimit,
    };
    appliedCouponCode = foundCoupon.code;
  }

  const advSetting = await db.setting.findUnique({
    where: { key: 'advance_percentage' },
    select: { value: true },
  });
  const advancePercentage =
    typeof advSetting?.value === 'number' &&
    Number.isInteger(advSetting.value) &&
    advSetting.value >= 1 &&
    advSetting.value <= 100
      ? advSetting.value
      : 50;

  const totalPaise = Math.max(0, subtotalPaise + travelChargePaise - discountPaise);
  const advanceDuePaise = roundHalfUpPercent(totalPaise, advancePercentage);

  return {
    experience,
    pkg,
    resolvedAddons,
    serviceArea,
    coupon,
    packagePricePaise,
    addonsTotalPaise,
    travelChargePaise,
    discountPaise,
    totalPaise,
    advanceDuePaise,
    advancePercentage,
    appliedCouponCode,
  };
}
