import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  customerAddressCreateSchema,
  customerAddressUpdateSchema,
  customerProfileUpdateSchema,
  type ApiSuccess,
  type AuthUser,
  type CustomerAddress,
} from '@celebration/shared';
import { UnauthenticatedError } from '../../lib/errors.js';
import {
  createCustomerAddress,
  deleteCustomerAddress,
  getCustomerProfile,
  listCustomerAddresses,
  updateCustomerAddress,
  updateCustomerProfile,
} from './service.js';

const uuidParamSchema = z.string().uuid('Invalid address id');

function requireCustomerId(req: Request): string {
  if (!req.user) {
    throw new UnauthenticatedError();
  }
  return req.user.id;
}

export async function getMeHandler(
  req: Request,
  res: Response<ApiSuccess<{ user: AuthUser }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireCustomerId(req);
    const user = await getCustomerProfile(userId);
    res.status(200).json({ ok: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function patchMeHandler(
  req: Request,
  res: Response<ApiSuccess<{ user: AuthUser }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireCustomerId(req);
    const parsed = customerProfileUpdateSchema.parse(req.body);
    const user = await updateCustomerProfile(userId, parsed);
    res.status(200).json({ ok: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function listAddressesHandler(
  req: Request,
  res: Response<ApiSuccess<{ addresses: CustomerAddress[] }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireCustomerId(req);
    const addresses = await listCustomerAddresses(userId);
    res.status(200).json({ ok: true, data: { addresses } });
  } catch (error) {
    next(error);
  }
}

export async function createAddressHandler(
  req: Request,
  res: Response<ApiSuccess<{ address: CustomerAddress }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireCustomerId(req);
    const parsed = customerAddressCreateSchema.parse(req.body);
    const address = await createCustomerAddress(userId, parsed);
    res.status(201).json({ ok: true, data: { address } });
  } catch (error) {
    next(error);
  }
}

export async function patchAddressHandler(
  req: Request,
  res: Response<ApiSuccess<{ address: CustomerAddress }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireCustomerId(req);
    const addressId = uuidParamSchema.parse(req.params.id);
    const parsed = customerAddressUpdateSchema.parse(req.body);
    const address = await updateCustomerAddress(userId, addressId, parsed);
    res.status(200).json({ ok: true, data: { address } });
  } catch (error) {
    next(error);
  }
}

export async function deleteAddressHandler(
  req: Request,
  res: Response<ApiSuccess<{ deleted: true }>>,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = requireCustomerId(req);
    const addressId = uuidParamSchema.parse(req.params.id);
    await deleteCustomerAddress(userId, addressId);
    res.status(200).json({ ok: true, data: { deleted: true } });
  } catch (error) {
    next(error);
  }
}
