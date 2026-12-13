import { Router } from 'express';
import { listOrders, createOrder, uploadOrderSlip } from '../controllers/orderController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';
import { uploadSlip } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);
router.get('/', listOrders);
router.post('/', authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), createOrder);
router.post('/:id/slip', authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), uploadSlip, uploadOrderSlip);

export default router;
