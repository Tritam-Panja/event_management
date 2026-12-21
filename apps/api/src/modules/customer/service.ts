import {
  ROLE_PERMISSIONS,
  type AuthUser,
  type CustomerAddress,
  type CustomerAddressCreateInput,
  type CustomerAddressUpdateInput,
  type CustomerProfileUpdateInput,
} from '@celebration/shared';
import { Prisma } from '../../generated/prisma/client.js';
import { writeAudit } from '../../lib/audit.js';
import { prisma } from '../../lib/db.js';
import { ConflictError, NotFoundError, ValidationError } from '../../lib/errors.js';

export const MAX_ADDRESSES_PER_USER = 10;

function mapAddress(row: {
  id: string;
  label: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  area: string;
  pincode: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}): CustomerAddress {
  return {
    id: row.id,
    label: row.label,
    line1: row.line1,
    line2: row.line2,
    landmark: row.landmark,
    area: row.area,
    pincode: row.pincode,
    isDefault: row.isDefault,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getCustomerProfile(userId: string): Promise<AuthUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      name: true,
      email: true,
      phone: true,
    },
  });

  if (!user) {
    throw new NotFoundError('User not found');
  }

  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    phone: user.phone,
    permissions: [...ROLE_PERMISSIONS[user.role]],
  };
}

export async function updateCustomerProfile(
  userId: string,
  input: CustomerProfileUpdateInput,
): Promise<AuthUser> {
  try {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        name: input.name,
        ...(input.email !== undefined ? { email: input.email } : {}),
      },
      select: {
        id: true,
        role: true,
        name: true,
        email: true,
        phone: true,
      },
    });

    await writeAudit(userId, 'customer.profile_updated', 'user', userId, {
      hasName: Boolean(updated.name),
      hasEmail: Boolean(updated.email),
    });

    return {
      id: updated.id,
      role: updated.role,
      name: updated.name,
      email: updated.email,
      phone: updated.phone,
      permissions: [...ROLE_PERMISSIONS[updated.role]],
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new ConflictError('This email address is already in use');
    }
    throw err;
  }
}

export async function listCustomerAddresses(userId: string): Promise<CustomerAddress[]> {
  const rows = await prisma.address.findMany({
    where: { userId },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
  });
  return rows.map(mapAddress);
}

export async function createCustomerAddress(
  userId: string,
  input: CustomerAddressCreateInput,
): Promise<CustomerAddress> {
  const created = await prisma.$transaction(async (tx) => {
    const existingCount = await tx.address.count({ where: { userId } });
    if (existingCount >= MAX_ADDRESSES_PER_USER) {
      throw new ValidationError(`You can save at most ${MAX_ADDRESSES_PER_USER} addresses`);
    }

    const shouldBeDefault = existingCount === 0 || input.isDefault === true;
    if (shouldBeDefault) {
      await tx.address.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: {
        userId,
        label: input.label,
        line1: input.line1,
        line2: input.line2 ?? null,
        landmark: input.landmark ?? null,
        area: input.area,
        pincode: input.pincode,
        isDefault: shouldBeDefault,
      },
    });
  });

  await writeAudit(userId, 'customer.address_created', 'address', created.id, {
    pincode: created.pincode,
    isDefault: created.isDefault,
  });

  return mapAddress(created);
}

export async function updateCustomerAddress(
  userId: string,
  addressId: string,
  input: CustomerAddressUpdateInput,
): Promise<CustomerAddress> {
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) {
      throw new NotFoundError('Address not found');
    }

    if (input.isDefault === true) {
      await tx.address.updateMany({
        where: { userId, isDefault: true, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    return tx.address.update({
      where: { id: addressId },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.line1 !== undefined ? { line1: input.line1 } : {}),
        ...(input.line2 !== undefined ? { line2: input.line2 } : {}),
        ...(input.landmark !== undefined ? { landmark: input.landmark } : {}),
        ...(input.area !== undefined ? { area: input.area } : {}),
        ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
        ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
      },
    });
  });

  await writeAudit(userId, 'customer.address_updated', 'address', updated.id, {
    pincode: updated.pincode,
    isDefault: updated.isDefault,
  });

  return mapAddress(updated);
}

export async function deleteCustomerAddress(userId: string, addressId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const existing = await tx.address.findFirst({
      where: { id: addressId, userId },
    });
    if (!existing) {
      throw new NotFoundError('Address not found');
    }

    await tx.address.delete({ where: { id: addressId } });

    if (existing.isDefault) {
      const nextAddress = await tx.address.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (nextAddress) {
        await tx.address.update({
          where: { id: nextAddress.id },
          data: { isDefault: true },
        });
      }
    }
  });

  await writeAudit(userId, 'customer.address_deleted', 'address', addressId);
}
