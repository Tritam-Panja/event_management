import { Router } from 'express';
import { requireAuth } from '../../lib/middleware/auth.js';
import { loginAdminHandler, logoutHandler, meHandler } from './controller.js';

export const authRouter = Router();

authRouter.post('/admin/login', loginAdminHandler);
authRouter.post('/logout', logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
