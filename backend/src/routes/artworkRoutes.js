import { Router } from 'express';
import {
  listArtworks,
  getArtworkById,
  createArtwork,
  updateArtwork,
  deleteArtwork,
  downloadArtwork,
} from '../controllers/artworkController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';
import { uploadArtworkFiles } from '../middleware/uploadMiddleware.js';

const router = Router();

router.get('/', listArtworks);
router.get('/:id', getArtworkById);
router.get('/:id/download', authenticate, downloadArtwork);
router.post('/', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), uploadArtworkFiles, createArtwork);
router.put('/:id', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), uploadArtworkFiles, updateArtwork);
router.delete('/:id', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), deleteArtwork);

export default router;
