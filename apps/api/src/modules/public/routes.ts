import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { RateLimitError } from '../../lib/errors.js';
import {
  checkServiceAreaHandler,
  getPublicCmsPageHandler,
  getPublicExperienceHandler,
  getPublicExperienceSlotsHandler,
  getPublicHomeHandler,
  getPublicListingHandler,
  getPublicOffersHandler,
  searchPublicHandler,
  submitContactLeadHandler,
} from './controller.js';

const publicLookupLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new RateLimitError('Too many requests, please try again shortly'));
  },
});

const leadSubmitLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new RateLimitError('Too many enquiries submitted. Please try again later.'));
  },
});

export const publicRouter = Router();
publicRouter.get('/home', getPublicHomeHandler);
publicRouter.get('/search', publicLookupLimiter, searchPublicHandler);
publicRouter.get('/experiences', getPublicListingHandler);
publicRouter.get('/experiences/:categorySlug', getPublicListingHandler);
publicRouter.get('/experience/:slug', getPublicExperienceHandler);
publicRouter.get('/pages/:slug', getPublicCmsPageHandler);
publicRouter.get('/offers', getPublicOffersHandler);
publicRouter.post('/leads', leadSubmitLimiter, submitContactLeadHandler);

export const serviceAreasPublicRouter = Router();
serviceAreasPublicRouter.get('/check', publicLookupLimiter, checkServiceAreaHandler);

export const experiencesPublicRouter = Router();
experiencesPublicRouter.get('/:id/slots', publicLookupLimiter, getPublicExperienceSlotsHandler);
