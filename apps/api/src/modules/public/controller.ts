import type { NextFunction, Request, Response } from 'express';
import {
  leadCreateSchema,
  PUBLIC_CMS_SLUGS,
  publicHomeResponseSchema,
  publicListingQuerySchema,
  publicSearchQuerySchema,
  publicSlotsQuerySchema,
  serviceAreaCheckQuerySchema,
  slugSchema,
} from '@celebration/shared';
import { z } from 'zod';
import { NotFoundError } from '../../lib/errors.js';
import {
  checkPublicServiceArea,
  getPublicExperienceSlots,
} from '../availability/public.service.js';
import {
  getPublicExperienceBySlug,
  getPublicHomeCatalogue,
  getPublicListing,
  searchPublicCatalogue,
} from '../catalogue/public.service.js';
import {
  getPublicCmsPage,
  getPublicSettings,
  submitContactLead,
} from '../content/public.service.js';
import { getPublicOffers } from '../coupon/public.service.js';

export async function getPublicHomeHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const [catalogue, settings] = await Promise.all([
      getPublicHomeCatalogue(),
      getPublicSettings(),
    ]);

    const data = publicHomeResponseSchema.parse({
      ...catalogue,
      settings,
    });

    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function searchPublicHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { q } = publicSearchQuerySchema.parse(req.query);
    const data = await searchPublicCatalogue(q);

    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function checkServiceAreaHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const { pincode } = serviceAreaCheckQuerySchema.parse(req.query);
    const data = await checkPublicServiceArea(pincode);

    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPublicListingHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const categorySlug = req.params.categorySlug
      ? slugSchema.parse(req.params.categorySlug)
      : undefined;
    const query = publicListingQuerySchema.parse(req.query);
    const data = await getPublicListing(categorySlug, query);

    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPublicExperienceHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const slug = slugSchema.parse(req.params.slug);
    const data = await getPublicExperienceBySlug(slug);

    res.setHeader('Cache-Control', 'public, max-age=30');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPublicCmsPageHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const slug = slugSchema.parse(req.params.slug);
    if (!(PUBLIC_CMS_SLUGS as readonly string[]).includes(slug)) {
      throw new NotFoundError('Page not found');
    }
    const data = await getPublicCmsPage(slug);
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPublicOffersHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await getPublicOffers();
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function submitContactLeadHandler(req: Request, res: Response, next: NextFunction) {
  try {
    const input = leadCreateSchema.parse(req.body);
    const data = await submitContactLead(input);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

const uuidParam = z.string().uuid();

export async function getPublicExperienceSlotsHandler(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const experienceId = uuidParam.parse(req.params.id);
    const { from, to } = publicSlotsQuerySchema.parse(req.query);
    const data = await getPublicExperienceSlots(experienceId, from, to);

    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
