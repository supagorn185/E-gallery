import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import pool from '../config/db.js';
import { ROLES } from '../middleware/authMiddleware.js';
import { ARTWORK_SALES_COUNT_SQL } from './artworkController.js';
import { persistUploadedFile } from '../utils/fileStorage.js';

const SIGNUP_ALLOWED_ROLES = [ROLES.CUSTOMER, ROLES.ARTIST];

const USER_PUBLIC_COLUMNS = `
  id, username, email, display_name, role, avatar_url, bio,
  commission_open, max_queue, commission_starting_price, turnaround_days,
  is_verified, total_sales, wallet_balance, is_active, is_banned, created_at
`;

const signToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
};

export const register = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: errors.array()[0]?.msg || 'ข้อมูลไม่ถูกต้อง',
        errors: errors.array(),
      });
    }

    const { username, email, password, display_name, role = ROLES.CUSTOMER } = req.body;

    if (!SIGNUP_ALLOWED_ROLES.includes(role)) {
      return res.status(403).json({
        success: false,
        message: 'สมัครสมาชิกได้เฉพาะบทบาทผู้ซื้อ (customer) หรือนักวาด (artist)',
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim();

    const [existing] = await pool.execute(
      'SELECT id, email, username FROM users WHERE email = ? OR username = ? LIMIT 1',
      [normalizedEmail, normalizedUsername]
    );

    if (existing.length > 0) {
      const field = existing[0].email === normalizedEmail ? 'อีเมล' : 'Username';
      return res.status(409).json({
        success: false,
        message: `${field}นี้ถูกใช้งานแล้ว`,
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const normalizedDisplayName = (display_name || normalizedUsername).trim();

    const [result] = await pool.execute(
      `INSERT INTO users (username, email, password_hash, display_name, role, commission_open)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        normalizedUsername,
        normalizedEmail,
        passwordHash,
        normalizedDisplayName,
        role,
        role === ROLES.ARTIST ? 1 : 0,
      ]
    );

    const [createdRows] = await pool.execute(
      `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
      [result.insertId]
    );

    const user = createdRows[0];
    const token = signToken(user);

    return res.status(201).json({
      success: true,
      message: 'สมัครสมาชิกสำเร็จ',
      data: { token, user },
    });
  } catch (err) {
    next(err);
  }
};

export const login = async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกอีเมลและรหัสผ่าน',
        errors: errors.array(),
      });
    }

    const { email, password } = req.body;
    const normalizedEmail = email.trim().toLowerCase();

    const [rows] = await pool.execute(
      `SELECT ${USER_PUBLIC_COLUMNS}, password_hash, ban_reason
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [normalizedEmail]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
      });
    }

    const userRecord = rows[0];
    const isPasswordValid = await bcrypt.compare(password, userRecord.password_hash);
    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
      });
    }

    if (!userRecord.is_active || userRecord.is_banned) {
      return res.status(403).json({
        success: false,
        message: userRecord.ban_reason
          ? `บัญชีถูกระงับ: ${userRecord.ban_reason}`
          : 'บัญชีถูกระงับการใช้งาน',
      });
    }

    const { password_hash: _p, ban_reason: _b, ...user } = userRecord;
    const token = signToken(user);

    return res.status(200).json({
      success: true,
      message: 'เข้าสู่ระบบสำเร็จ',
      data: { token, user },
    });
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res) => {
  return res.status(200).json({
    success: true,
    data: req.user,
  });
};

export const updateProfile = async (req, res, next) => {
  try {
    const { display_name, bio } = req.body;
    let avatarUrl;
    if (req.file) {
      await persistUploadedFile(`avatars/${req.file.filename}`, req.file);
      avatarUrl = `/uploads/avatars/${req.file.filename}`;
    }

    const updates = [];
    const params = [];

    if (display_name && display_name.trim()) {
      updates.push('display_name = ?');
      params.push(display_name.trim());
    }
    if (bio !== undefined) {
      updates.push('bio = ?');
      params.push(bio);
    }
    if (avatarUrl) {
      updates.push('avatar_url = ?');
      params.push(avatarUrl);
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'ไม่มีข้อมูลที่จะอัปเดต' });
    }

    params.push(req.user.id);
    await pool.execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);

    const [rows] = await pool.execute(
      `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
      [req.user.id]
    );

    res.json({
      success: true,
      message: 'อัปเดตโปรไฟล์สำเร็จ',
      data: rows[0],
    });
  } catch (err) {
    next(err);
  }
};

export const changePassword = async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ success: false, message: 'กรุณากรอกรหัสผ่านปัจจุบันและรหัสผ่านใหม่' });
    }
    if (String(new_password).length < 6) {
      return res.status(400).json({ success: false, message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร' });
    }

    const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    const valid = await bcrypt.compare(current_password, rows[0].password_hash);
    if (!valid) {
      return res.status(400).json({ success: false, message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
    }

    const newHash = await bcrypt.hash(new_password, 12);
    await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);
    res.json({ success: true, message: 'เปลี่ยนรหัสผ่านเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};

export const getPublicProfile = async (req, res, next) => {
  try {
    const userId = Number(req.params.id);
    if (!userId) {
      return res.status(400).json({ success: false, message: 'รหัสผู้ใช้ไม่ถูกต้อง' });
    }

    const [rows] = await pool.execute(
      `SELECT u.id, u.username, u.display_name, u.role, u.avatar_url, u.bio,
              u.commission_open, u.max_queue, u.commission_starting_price, u.turnaround_days,
              u.is_verified,
              (
                (SELECT COUNT(*) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.artist_id = u.id AND o.status IN ('paid', 'completed')) +
                (SELECT COUNT(*) FROM commissions c WHERE c.artist_id = u.id AND c.status = 'completed')
              ) AS total_sales,
              u.created_at,
              (SELECT COUNT(*) FROM commissions c WHERE c.artist_id = u.id AND c.status IN ('queued', 'in_progress', 'review')) AS active_queue
       FROM users u
       WHERE u.id = ? AND u.is_active = 1 AND u.is_banned = 0
       LIMIT 1`,
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งานนี้' });
    }

    const profile = rows[0];
    let artworks = [];
    let rates = [];

    if (profile.role === ROLES.ARTIST || profile.role === ROLES.ADMIN) {
      const [artRows] = await pool.execute(
        `SELECT a.*, ${ARTWORK_SALES_COUNT_SQL} AS sales_count,
                u.username AS artist_username, u.display_name AS artist_name,
                u.avatar_url AS artist_avatar, u.is_verified AS artist_verified, u.role AS artist_role
         FROM artworks a
         INNER JOIN users u ON u.id = a.artist_id
         WHERE a.artist_id = ? AND a.status = 'published'
         ORDER BY a.created_at DESC`,
        [userId]
      );
      const [rateRows] = await pool.execute(
        'SELECT * FROM commission_rates WHERE artist_id = ? AND is_active = 1 ORDER BY base_price ASC',
        [userId]
      );
      artworks = artRows;
      rates = rateRows;
    }

    res.json({
      success: true,
      data: {
        ...profile,
        available_slots: Math.max(Number(profile.max_queue || 0) - Number(profile.active_queue || 0), 0),
        artworks,
        rates,
      },
    });
  } catch (err) {
    next(err);
  }
};
