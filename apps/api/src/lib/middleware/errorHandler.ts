import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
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

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'File too large (maximum size is 10 MB)'
        : err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Unexpected upload field'
          : 'Invalid file upload';
    res.status(400).json({
      ok: false,
      error: {
        code: 'VALIDATION_ERROR',
        message,
      },
    });
    return;
  }

  const statusErr = err as { status?: number; statusCode?: number } | null;
  if (statusErr && (statusErr.status === 404 || statusErr.statusCode === 404)) {
    res.status(404).json({
      ok: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Resource not found',
      },
    });
    return;
  }

  const dbErr = err as { code?: string; meta?: { driverAdapterError?: { cause?: { originalCode?: string } } } } | null;
  const pgCode = dbErr?.meta?.driverAdapterError?.cause?.originalCode ?? dbErr?.code;
  if (pgCode === '23514') {
    res.status(409).json({
      ok: false,
      error: {
        code: 'CONFLICT',
        message: 'Operation violates a database constraint',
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
