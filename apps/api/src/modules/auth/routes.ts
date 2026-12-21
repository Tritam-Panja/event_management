import { Router } from 'express';
import { requireAuth } from '../../lib/middleware/auth.js';
import {
  loginAdminHandler,
  logoutHandler,
  meHandler,
  sendOtpHandler,
  verifyOtpHandler,
} from './controller.js';

export const authRouter = Router();

authRouter.post('/admin/login', loginAdminHandler);
authRouter.post('/otp/send', sendOtpHandler);
authRouter.post('/otp/verify', verifyOtpHandler);
authRouter.post('/logout', logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
