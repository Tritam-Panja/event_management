import fs from 'node:fs';
import path from 'node:path';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { PERMISSIONS, type ApiSuccess, type HealthResponse } from '@celebration/shared';
import { getEnv, type Env } from './lib/env.js';
import { prisma } from './lib/db.js';
import { httpLogger, logger } from './lib/logger.js';
import { getCookieOptions } from './lib/cookies.js';
import { RateLimitError, NotFoundError } from './lib/errors.js';
import { requestIdMiddleware } from './lib/middleware/requestId.js';
import { createOriginCheckMiddleware } from './lib/middleware/originCheck.js';
import { attachUser, requireAuth, requirePermission, requireRole } from './lib/middleware/auth.js';
import { errorHandler, notFoundHandler } from './lib/middleware/errorHandler.js';
import { authRouter } from './modules/auth/routes.js';
import { availabilityAdminRouter } from './modules/availability/routes.js';
import { bookingRouter, pricingRouter } from './modules/booking/routes.js';
import { catalogueAdminRouter, uploadsAdminRouter } from './modules/catalogue/routes.js';
import { getUploadRoot } from './modules/catalogue/upload.js';
import { settingsAdminRouter } from './modules/content/admin.js';
import { couponRouter } from './modules/coupon/routes.js';
import { customerRouter } from './modules/customer/routes.js';
import {
  experiencesPublicRouter,
  publicRouter,
  serviceAreasPublicRouter,
} from './modules/public/routes.js';
import { createSeoRouter } from './modules/seo/routes.js';
import { clearSeoCache } from './modules/seo/service.js';

const WEBHOOK_PREFIX = '/api/payments/webhook/';

export function createApp(env: Env = getEnv()): express.Express {
  const app = express();

  app.set('trust proxy', env.TRUST_PROXY);
  app.disable('x-powered-by');

  app.use(requestIdMiddleware);
  app.use(httpLogger);
  app.use(helmet() as unknown as RequestHandler);

  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_req, _res, next) => {
        next(new RateLimitError());
      },
    }),
  );

  app.use(cookieParser());

  if (env.CORS_ORIGINS.length > 0) {
    const allowedOrigins = new Set(env.CORS_ORIGINS.map((origin) => new URL(origin).origin));
    const corsMiddleware = cors({
      origin(origin, callback) {
        // Non-browser or same-origin requests without Origin header
        if (!origin) {
          callback(null, false);
          return;
        }
        callback(null, allowedOrigins.has(origin));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    });

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith(WEBHOOK_PREFIX)) {
        next();
        return;
      }
      corsMiddleware(req, res, next);
    });
  }

  app.use(express.json({ limit: '1mb' }) as unknown as RequestHandler);
  app.use(createOriginCheckMiddleware(env));
  app.use(attachUser);

  const uploadRoot = getUploadRoot(env.UPLOAD_DIR);
  fs.mkdirSync(uploadRoot, { recursive: true });
  app.use(
    '/uploads',
    (req: Request, _res: Response, next: NextFunction) => {
      let decoded = req.path;
      try {
        decoded = decodeURIComponent(req.path);
      } catch {
        next(new NotFoundError('File not found'));
        return;
      }
      if (decoded.includes('..') || decoded.includes('\\')) {
        next(new NotFoundError('File not found'));
        return;
      }
      next();
    },
    express.static(uploadRoot, {
      maxAge: '365d',
      immutable: true,
      dotfiles: 'deny',
      fallthrough: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    }) as unknown as RequestHandler,
  );

  // Clear SEO HTML & sitemap cache after any successful non-GET admin mutation
  app.use('/api/admin', (req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          clearSeoCache();
        }
      });
    }
    next();
  });

  app.use('/api/auth', authRouter);
  app.use('/api/me', customerRouter);
  app.use('/api/pricing', pricingRouter);
  app.use('/api/coupons', couponRouter);
  app.use('/api/bookings', bookingRouter);
  app.use('/api/public', publicRouter);
  app.use('/api/service-areas', serviceAreasPublicRouter);
  app.use('/api/experiences', experiencesPublicRouter);
  app.use('/api/admin/catalogue', catalogueAdminRouter);
  app.use('/api/admin/availability', availabilityAdminRouter);
  app.use('/api/admin/settings', settingsAdminRouter);
  app.use('/api/admin/uploads', uploadsAdminRouter);

  if (env.NODE_ENV !== 'production') {
    app.get(
      '/api/admin/_probe/bookings',
      requireAuth,
      requireRole('ADMIN', 'STAFF'),
      requirePermission(PERMISSIONS.BOOKINGS_READ),
      (_req: Request, res: Response<ApiSuccess<{ access: 'granted' }>>) => {
        res.status(200).json({ ok: true, data: { access: 'granted' } });
      },
    );

    app.get(
      '/api/admin/_probe/audit',
      requireAuth,
      requireRole('ADMIN', 'STAFF'),
      requirePermission(PERMISSIONS.AUDIT_READ),
      (_req: Request, res: Response<ApiSuccess<{ access: 'granted' }>>) => {
        res.status(200).json({ ok: true, data: { access: 'granted' } });
      },
    );
  }

  app.get('/api/health', async (req: Request, res: Response<ApiSuccess<HealthResponse>>) => {
    let database: 'connected' | 'disconnected' = 'disconnected';
    try {
      await prisma.$queryRaw`SELECT 1`;
      database = 'connected';
    } catch (error) {
      logger.warn({ err: error, requestId: req.id }, 'Database health check failed');
    }

    const status = database === 'connected' ? 'ok' : 'degraded';
    const payload: HealthResponse = {
      status,
      timestamp: new Date().toISOString(),
      database,
    };

    if (env.NODE_ENV !== 'production') {
      const requestHasCookie = Boolean(req.cookies?.health_probe);
      res.cookie('health_probe', '1', getCookieOptions(env));
      payload.devInfo = {
        nodeEnv: env.NODE_ENV,
        corsMode: env.CORS_ORIGINS.length > 0 ? 'cors' : 'same-origin',
        cookieSameSite: env.COOKIE_SAMESITE,
        cookieSecure: false,
        trustProxy: env.TRUST_PROXY,
        requestHasCookie,
      };
    }

    res.status(database === 'connected' ? 200 : 503).json({
      ok: true,
      data: payload,
    });
  });

  // Unknown /api/* routes always return JSON 404, never HTML
  app.use('/api', notFoundHandler);

  const seo = createSeoRouter(env);
  app.get('/sitemap.xml', seo.sitemapHandler);
  app.get('/robots.txt', seo.robotsHandler);

  if (env.WEB_DIST_DIR) {
    const webDistRoot = path.resolve(env.WEB_DIST_DIR);
    app.use(
      '/assets',
      express.static(path.join(webDistRoot, 'assets'), {
        maxAge: '365d',
        immutable: true,
        fallthrough: false,
      }) as unknown as RequestHandler,
    );
    app.use(
      express.static(webDistRoot, {
        index: false,
      }) as unknown as RequestHandler,
    );
    app.use(seo.pageHandler);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
