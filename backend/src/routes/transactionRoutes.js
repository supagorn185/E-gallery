import { Router } from 'express';
import { listTransactions, verifyTransaction } from '../controllers/transactionController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate);
router.get('/', listTransactions);
router.post('/:id/verify', authorizeRoles(ROLES.ADMIN), verifyTransaction);

export default router;
