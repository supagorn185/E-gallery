import { Router } from 'express';
import {
  getPaymentConfig,
  createPromptPayQR,
  getQRImage,
  checkPaymentStatus,
  confirmCOD,
  handleWebhook,
} from '../controllers/paymentController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/config', getPaymentConfig);
router.post('/qr', authenticate, createPromptPayQR);
router.post('/cod', authenticate, confirmCOD);
router.get('/qr-image/:chargeId', getQRImage);
router.get('/status/:chargeId', authenticate, checkPaymentStatus);
router.post('/webhook', handleWebhook);

export default router;
