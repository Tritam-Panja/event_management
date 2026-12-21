import type { NextFunction, Request, Response } from 'express';
import {
  adminSlotsListQuerySchema,
  dateBlockSchema,
  serviceAreaCreateSchema,
  serviceAreaUpdateSchema,
  slotBlockSchema,
  slotCapacityUpdateSchema,
  slotGenerateSchema,
  slotTemplateCreateSchema,
  slotTemplateUpdateSchema,
} from '@celebration/shared';
import { z } from 'zod';
import { getAuthenticatedUser } from '../auth/service.js';
import * as svc from './service.js';

const uuidParamSchema = z.string().uuid();

export async function listTemplatesHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const experienceId = uuidParamSchema.parse(req.query.experienceId);
    const data = await svc.listSlotTemplates(actor, experienceId);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createTemplateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = slotTemplateCreateSchema.parse(req.body);
    const data = await svc.createSlotTemplate(actor, input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateTemplateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const id = uuidParamSchema.parse(req.params.id);
    const input = slotTemplateUpdateSchema.parse(req.body);
    const data = await svc.updateSlotTemplate(actor, id, input);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listAdminSlotsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const query = adminSlotsListQuerySchema.parse(req.query);
    const data = await svc.listAdminSlots(actor, query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function generateSlotsHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = slotGenerateSchema.parse(req.body);
    const data = await svc.adminGenerateSlots(actor, input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateSlotCapacityHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const slotId = uuidParamSchema.parse(req.params.id);
    const { capacity } = slotCapacityUpdateSchema.parse(req.body);
    const data = await svc.updateSlotCapacity(actor, slotId, capacity);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function blockSlotHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const slotId = uuidParamSchema.parse(req.params.id);
    const { isBlocked } = slotBlockSchema.parse(req.body);
    const data = await svc.setSlotBlocked(actor, slotId, isBlocked);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function blockDateHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = dateBlockSchema.parse(req.body);
    const data = await svc.setDateBlocked(actor, input);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listServiceAreasHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const data = await svc.listServiceAreas(actor);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createServiceAreaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const input = serviceAreaCreateSchema.parse(req.body);
    const data = await svc.createServiceArea(actor, input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function updateServiceAreaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const actor = getAuthenticatedUser(req.user);
    const id = uuidParamSchema.parse(req.params.id);
    const input = serviceAreaUpdateSchema.parse(req.body);
    const data = await svc.updateServiceArea(actor, id, input);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
