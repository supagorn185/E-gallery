import { Router } from 'express';
import {
  listArtists,
  getArtistById,
  getMyDashboard,
  updateCommissionSettings,
  createCommissionRate,
  deleteCommissionRate,
  requestWithdrawal,
} from '../controllers/artistController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/me/dashboard', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), getMyDashboard);
router.put('/me/commission-settings', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), updateCommissionSettings);
router.post('/me/rates', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), createCommissionRate);
router.delete('/me/rates/:id', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), deleteCommissionRate);
router.post('/me/withdrawals', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), requestWithdrawal);

router.get('/', listArtists);
router.get('/:id', getArtistById);

export default router;
