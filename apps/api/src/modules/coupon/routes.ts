import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { RateLimitError } from '../../lib/errors.js';
import { validateCouponHandler } from './controller.js';

const couponRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(new RateLimitError('Too many coupon attempts. Please try again later.'));
  },
});

export const couponRouter = Router();
couponRouter.post('/validate', couponRateLimiter, validateCouponHandler);
