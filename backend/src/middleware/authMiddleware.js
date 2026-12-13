import jwt from 'jsonwebtoken';
import pool from '../config/db.js';

export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  ARTIST: 'artist',
  ADMIN: 'admin',
});

export const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        success: false,
        message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Token ไม่ถูกต้อง',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return res.status(401).json({
        success: false,
        message: 'Token หมดอายุหรือไม่ถูกต้อง',
      });
    }

    const [rows] = await pool.execute(
      `SELECT id, username, email, display_name, role, avatar_url, bio,
              commission_open, max_queue, commission_starting_price, turnaround_days,
              is_verified, total_sales, wallet_balance, is_active, is_banned, ban_reason, created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [decoded.id]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'ไม่พบผู้ใช้งานในระบบ',
      });
    }

    const user = rows[0];
    if (!user.is_active || user.is_banned) {
      return res.status(403).json({
        success: false,
        message: user.ban_reason
          ? `บัญชีถูกระงับ: ${user.ban_reason}`
          : 'บัญชีถูกระงับการใช้งาน',
      });
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
};

export const authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'กรุณาเข้าสู่ระบบก่อนใช้งาน',
    });
  }

  if (!allowedRoles.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'คุณไม่มีสิทธิ์เข้าถึงส่วนนี้',
    });
  }

  next();
};
