import { Router } from 'express';
import { requireAuth, requireRole } from '../../lib/middleware/auth.js';
import {
  createAddressHandler,
  deleteAddressHandler,
  getMeHandler,
  listAddressesHandler,
  patchAddressHandler,
  patchMeHandler,
} from './controller.js';

export const customerRouter = Router();

customerRouter.use(requireAuth, requireRole('CUSTOMER'));

customerRouter.get('/', getMeHandler);
customerRouter.patch('/', patchMeHandler);
customerRouter.get('/addresses', listAddressesHandler);
customerRouter.post('/addresses', createAddressHandler);
customerRouter.patch('/addresses/:id', patchAddressHandler);
customerRouter.delete('/addresses/:id', deleteAddressHandler);
