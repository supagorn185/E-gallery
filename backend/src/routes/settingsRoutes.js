import { Router } from 'express';
import { getPublicSettings, subscribeNewsletter } from '../controllers/settingsController.js';

const router = Router();
router.get('/public', getPublicSettings);
router.post('/newsletter', subscribeNewsletter);

export default router;
