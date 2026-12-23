import { Router } from 'express';
import {
  getDashboardStats,
  getFeeReports,
  getArtistRevenues,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listUsers,
  verifyUser,
  banUser,
  deleteUser,
  listAllArtworks,
  moderateArtwork,
  listWithdrawals,
  reviewWithdrawal,
  getSettings,
  updateSettings,
  listBanners,
  createBanner,
  deleteBanner,
  listDisputes,
  resolveDispute,
  getAdminNotifications,
  testAdminEmail,
} from '../controllers/adminController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';
import { uploadBanner } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate, authorizeRoles(ROLES.ADMIN));

router.get('/stats', getDashboardStats);
router.get('/notifications', getAdminNotifications);
router.post('/test-email', testAdminEmail);
router.get('/fee-reports', getFeeReports);
router.get('/artist-revenues', getArtistRevenues);

router.get('/categories', listCategories);
router.post('/categories', createCategory);
router.put('/categories/:id', updateCategory);
router.delete('/categories/:id', deleteCategory);

router.get('/users', listUsers);
router.patch('/users/:id/verify', verifyUser);
router.patch('/users/:id/ban', banUser);
router.patch('/users/:id/toggle', banUser);
router.delete('/users/:id', deleteUser);

router.get('/artworks', listAllArtworks);
router.patch('/artworks/:id/status', moderateArtwork);

router.get('/withdrawals', listWithdrawals);
router.post('/withdrawals/:id/review', reviewWithdrawal);

router.get('/settings', getSettings);
router.put('/settings', updateSettings);

router.get('/banners', listBanners);
router.post('/banners', uploadBanner, createBanner);
router.delete('/banners/:id', deleteBanner);

router.get('/disputes', listDisputes);
router.post('/disputes/:id/resolve', resolveDispute);

export default router;
