import { Router } from 'express';
import { body } from 'express-validator';
import {
  register,
  login,
  getMe,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPassword,
  getPublicProfile,
} from '../controllers/authController.js';
import { authenticate, authorizeRoles, ROLES } from '../middleware/authMiddleware.js';
import { uploadAvatar } from '../middleware/uploadMiddleware.js';

const router = Router();

const registerValidation = [
  body('username')
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Username ต้องมีความยาว 3-50 ตัวอักษร')
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage('Username ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษ ตัวเลข และ _'),
  body('email').trim().isEmail().withMessage('รูปแบบอีเมลไม่ถูกต้อง'),
  body('password').isLength({ min: 6 }).withMessage('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร'),
  body('display_name').optional().trim().isLength({ min: 1, max: 100 }),
  body('role').optional().isIn([ROLES.CUSTOMER, ROLES.ARTIST, ROLES.ADMIN]),
];

const loginValidation = [
  body('email').trim().isEmail().withMessage('กรุณากรอกอีเมลให้ถูกต้อง'),
  body('password').notEmpty().withMessage('กรุณากรอกรหัสผ่าน'),
];

router.post('/register', registerValidation, register);
router.post('/login', loginValidation, login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/users/:id', getPublicProfile);
router.get('/me', authenticate, getMe);
router.put('/profile', authenticate, uploadAvatar, updateProfile);
router.put('/change-password', authenticate, changePassword);

router.get('/customer-zone', authenticate, authorizeRoles(ROLES.CUSTOMER, ROLES.ADMIN), (req, res) => {
  res.json({ success: true, message: 'Customer access granted', role: req.user.role });
});
router.get('/artist-zone', authenticate, authorizeRoles(ROLES.ARTIST, ROLES.ADMIN), (req, res) => {
  res.json({ success: true, message: 'Artist access granted', role: req.user.role });
});
router.get('/admin-zone', authenticate, authorizeRoles(ROLES.ADMIN), (req, res) => {
  res.json({ success: true, message: 'Admin access granted', role: req.user.role });
});

export default router;
