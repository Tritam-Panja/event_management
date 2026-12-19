import type { NextFunction, Request, Response } from 'express';
import type { Env } from '../../lib/env.js';
import { generateSitemapXml, renderSeoHtml } from './service.js';

export function createSeoRouter(env: Env) {
  return {
    async sitemapHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        const xml = await generateSitemapXml(env.APP_URL);
        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=60');
        res.status(200).send(xml);
      } catch (err) {
        next(err);
      }
    },

    robotsHandler(_req: Request, res: Response): void {
      const baseUrl = env.APP_URL.replace(/\/+$/, '');
      const body = [
        'User-agent: *',
        'Disallow: /admin',
        'Disallow: /api',
        `Sitemap: ${baseUrl}/sitemap.xml`,
        '',
      ].join('\n');
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.status(200).send(body);
    },

    async pageHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
      try {
        if (!env.WEB_DIST_DIR || (req.method !== 'GET' && req.method !== 'HEAD')) {
          next();
          return;
        }

        // Canonical redirect for trailing slash (except '/') or uppercase letters in path
        const pathname = req.path;
        const hasTrailingSlash = pathname.length > 1 && pathname.endsWith('/');
        const trimmed = hasTrailingSlash ? pathname.slice(0, -1) : pathname;
        const lower = trimmed.toLowerCase();

        if (pathname !== lower) {
          const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
          res.redirect(301, `${lower}${qs}`);
          return;
        }

        const rendered = await renderSeoHtml(pathname, env.APP_URL, env.WEB_DIST_DIR);
        if (!rendered) {
          next();
          return;
        }

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('ETag', rendered.etag);

        if (req.header('if-none-match') === rendered.etag) {
          res.status(304).end();
          return;
        }

        res.status(rendered.status).send(rendered.html);
      } catch (err) {
        next(err);
      }
    },
  };
}
