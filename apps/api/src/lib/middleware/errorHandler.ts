import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import type { ApiFailure } from '@celebration/shared';
import { AppError, NotFoundError } from '../errors.js';
import { logger } from '../logger.js';

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError('Route not found'));
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response<ApiFailure>,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details: err.flatten(),
      },
    });
    return;
  }

  logger.error({ err, requestId: req.id, path: req.path }, 'Unhandled application error');

  res.status(500).json({
    ok: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
