import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { RateLimitError } from '../../lib/errors.js';
import { requireAuth, requireRole } from '../../lib/middleware/auth.js';
import { createBookingHandler, getBookingHandler, pricingQuoteHandler } from './controller.js';

const quoteRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new RateLimitError('Too many pricing requests. Please try again shortly.'));
  },
});

const createBookingRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id ?? req.ip ?? 'unknown',
  handler: (_req, _res, next) => {
    next(new RateLimitError('Too many booking attempts. Please try again later.'));
  },
});

export const pricingRouter = Router();
pricingRouter.post('/quote', quoteRateLimiter, pricingQuoteHandler);

export const bookingRouter = Router();
bookingRouter.use(requireAuth, requireRole('CUSTOMER'));
bookingRouter.post('/', createBookingRateLimiter, createBookingHandler);
bookingRouter.get('/:id', getBookingHandler);
