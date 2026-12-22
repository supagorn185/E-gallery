import { Router } from 'express';
import { listOrders, createOrder, uploadOrderSlip, cancelOrder } from '../controllers/orderController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';
import { uploadSlip } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);
router.get('/', listOrders);
router.post('/', authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), createOrder);
router.post('/:id/slip', authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), uploadSlip, uploadOrderSlip);
router.post('/:id/cancel', authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), cancelOrder);

export default router;
