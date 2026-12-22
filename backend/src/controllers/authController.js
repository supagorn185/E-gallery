import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { validationResult } from 'express-validator';
import pool from '../config/db.js';
import { ROLES } from '../middleware/authMiddleware.js';
import { ARTWORK_SALES_COUNT_SQL } from './artworkController.js';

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
    const avatarUrl = req.file ? `/uploads/avatars/${req.file.filename}` : undefined;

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

const ensurePasswordResetsTable = async () => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
      user_id BIGINT UNSIGNED NOT NULL,
      email VARCHAR(255) NOT NULL,
      otp_hash VARCHAR(255) NOT NULL,
      attempts INT UNSIGNED NOT NULL DEFAULT 0,
      expires_at DATETIME NOT NULL,
      used_at DATETIME DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_password_resets_email (email),
      KEY idx_password_resets_user (user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
};

export const forgotPassword = async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const username = String(req.body?.username || '').trim();

    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'กรุณากรอกอีเมลให้ถูกต้อง' });
    }

    await ensurePasswordResetsTable();

    const [rows] = await pool.execute(
      'SELECT id, username, email, display_name, is_active, is_banned FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบบัญชีผู้ใช้ที่ใช้อีเมลนี้' });
    }

    const user = rows[0];
    if (!user.is_active || user.is_banned) {
      return res.status(403).json({ success: false, message: 'บัญชีนี้ถูกระงับการใช้งาน ไม่สามารถรีเซ็ตรหัสผ่านได้' });
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    if (!resendKey) {
      if (!username) {
        return res.status(400).json({
          success: false,
          message: 'กรุณากรอก Username ของบัญชีเพื่อยืนยันตัวตนก่อนรับรหัส OTP',
        });
      }
      if (username.toLowerCase() !== String(user.username || '').toLowerCase()) {
        return res.status(400).json({
          success: false,
          message: 'อีเมลหรือ Username ไม่ตรงกับข้อมูลในระบบ',
        });
      }
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await pool.execute(
      'UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
      [user.id]
    );
    await pool.execute(
      'INSERT INTO password_resets (user_id, email, otp_hash, expires_at) VALUES (?, ?, ?, ?)',
      [user.id, user.email, otpHash, expiresAt]
    );

    if (resendKey) {
      const fromEmail = process.env.MAIL_FROM || 'E-gallery <onboarding@resend.dev>';
      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [user.email],
          subject: 'รหัส OTP สำหรับตั้งรหัสผ่านใหม่ - E-gallery',
          html: `<p>สวัสดีคุณ ${user.display_name || user.username}</p><p>รหัส OTP สำหรับตั้งรหัสผ่านใหม่ของคุณคือ: <strong style="font-size:20px;letter-spacing:2px">${otp}</strong></p><p>รหัสนี้มีอายุ 15 นาที หากคุณไม่ได้เป็นผู้ร้องขอ กรุณาเพิกเฉยอีเมลนี้</p>`,
        }),
      });
      if (!emailRes.ok) {
        return res.status(502).json({
          success: false,
          message: 'ส่งอีเมล OTP ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
        });
      }
      return res.json({
        success: true,
        delivery: 'email',
        expires_in_minutes: 15,
        message: 'ส่งรหัส OTP ไปยังอีเมลของคุณเรียบร้อยแล้ว (มีอายุ 15 นาที)',
      });
    }

    return res.json({
      success: true,
      delivery: 'screen',
      otp_preview: otp,
      expires_in_minutes: 15,
      message: 'สร้างรหัส OTP ยืนยันตัวตนเรียบร้อยแล้ว (มีอายุ 15 นาที)',
    });
  } catch (err) {
    next(err);
  }
};

export const resetPassword = async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const otp = String(req.body?.otp || '').trim();
    const newPassword = String(req.body?.new_password || '');

    if (!email || !otp || !newPassword) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกอีเมล รหัส OTP และรหัสผ่านใหม่ให้ครบถ้วน',
      });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร',
      });
    }

    await ensurePasswordResetsTable();

    const [resetRows] = await pool.execute(
      `SELECT * FROM password_resets
       WHERE email = ? AND used_at IS NULL
       ORDER BY id DESC
       LIMIT 1`,
      [email]
    );

    if (resetRows.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'ไม่พบคำขอรีเซ็ตรหัสผ่าน กรุณาขอรหัส OTP ใหม่อีกครั้ง',
      });
    }

    const resetRec = resetRows[0];
    if (new Date(resetRec.expires_at).getTime() < Date.now()) {
      return res.status(400).json({
        success: false,
        message: 'รหัส OTP หมดอายุแล้ว กรุณาขอรหัสใหม่อีกครั้ง',
      });
    }
    if (Number(resetRec.attempts || 0) >= 5) {
      return res.status(400).json({
        success: false,
        message: 'กรอกรหัส OTP ผิดเกินจำนวนครั้งที่กำหนด กรุณาขอรหัสใหม่',
      });
    }

    const otpValid = await bcrypt.compare(otp, resetRec.otp_hash);
    if (!otpValid) {
      await pool.execute('UPDATE password_resets SET attempts = attempts + 1 WHERE id = ?', [
        resetRec.id,
      ]);
      return res.status(400).json({
        success: false,
        message: 'รหัส OTP ไม่ถูกต้อง',
      });
    }

    const newHash = await bcrypt.hash(newPassword, 12);
    await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, resetRec.user_id]);
    await pool.execute('UPDATE password_resets SET used_at = NOW() WHERE id = ?', [resetRec.id]);

    return res.json({
      success: true,
      message: 'ตั้งรหัสผ่านใหม่เรียบร้อยแล้ว สามารถเข้าสู่ระบบด้วยรหัสผ่านใหม่ได้ทันที',
    });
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
