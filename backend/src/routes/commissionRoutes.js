import { Router } from 'express';
import {
  listCommissions,
  createCommission,
  uploadCommissionSlip,
  updateCommissionStatus,
  downloadCommissionFinal,
  raiseDispute,
} from '../controllers/commissionController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';
import { uploadRefs, uploadSlip, uploadCommissionWork } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);
router.get('/', listCommissions);
router.post('/', authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), uploadRefs, createCommission);
router.post('/:id/slip', authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), uploadSlip, uploadCommissionSlip);
router.patch('/:id/status', uploadCommissionWork, updateCommissionStatus);
router.get('/:id/download', downloadCommissionFinal);
router.post('/:id/dispute', raiseDispute);

export default router;
