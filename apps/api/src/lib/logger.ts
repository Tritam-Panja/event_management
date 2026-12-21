import pino from 'pino';
import { pinoHttp } from 'pino-http';
import type { Request, RequestHandler, Response } from 'express';
import { getEnv } from './env.js';

const env = getEnv();

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'res.headers["set-cookie"]',
      'password',
      'passwordHash',
      'token',
      'phone',
      'code',
      'otp',
      'authkey',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.phone',
      '*.code',
      '*.otp',
      '*.authkey',
    ],
    censor: '[REDACTED]',
  },
});

export const httpLogger: RequestHandler = pinoHttp<Request, Response>({
  logger,
  genReqId: (req) => req.id ?? '',
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
}) as unknown as RequestHandler;
