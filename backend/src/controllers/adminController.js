import pool from '../config/db.js';
import { persistUploadedFile } from '../utils/fileStorage.js';
import { getEmailConfigSummary, sendAdminEmail } from '../utils/mailer.js';

// ── 3.1.14 & 3.1.15 Stats + Fee Reports ──────────────────────
export const getDashboardStats = async (_req, res, next) => {
  try {
    const [[usersCount]] = await pool.query('SELECT COUNT(*) AS total FROM users');
    const [[artistsCount]] = await pool.query(
      "SELECT COUNT(*) AS total FROM users WHERE role = 'artist'"
    );
    const [[artworksCount]] = await pool.query('SELECT COUNT(*) AS total FROM artworks');
    const [[ordersCount]] = await pool.query('SELECT COUNT(*) AS total FROM orders');
    const [[commissionsCount]] = await pool.query('SELECT COUNT(*) AS total FROM commissions');
    const [[disputesCount]] = await pool.query(
      "SELECT COUNT(*) AS total FROM commissions WHERE status = 'disputed'"
    );
    const [[revenueRow]] = await pool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_revenue,
              COALESCE(SUM(platform_fee), 0) AS total_fees,
              COALESCE(SUM(net_amount), 0) AS total_artist_revenue
       FROM transactions
       WHERE status = 'verified' AND type IN ('order_payment', 'commission_payment')`
    );

    res.json({
      success: true,
      data: {
        users: usersCount.total,
        artists: artistsCount.total,
        artworks: artworksCount.total,
        orders: ordersCount.total,
        commissions: commissionsCount.total,
        disputes: disputesCount.total,
        total_revenue: Number(revenueRow.total_revenue),
        total_fees: Number(revenueRow.total_fees),
        total_artist_revenue: Number(revenueRow.total_artist_revenue),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getArtistRevenues = async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id AS artist_id, u.display_name, u.email,
              COALESCE(art.sales_count, 0) + COALESCE(comm.comm_count, 0) AS total_sales_count,
              COALESCE(art.gross_amount, 0) + COALESCE(comm.gross_amount, 0) AS gross_amount,
              COALESCE(art.admin_fee, 0) + COALESCE(comm.admin_fee, 0) AS admin_fee,
              COALESCE(art.artist_net, 0) + COALESCE(comm.artist_net, 0) AS artist_net
       FROM users u
       LEFT JOIN (
         SELECT oi.artist_id, COUNT(*) AS sales_count,
                SUM(oi.price) AS gross_amount,
                SUM(oi.fee_amount) AS admin_fee,
                SUM(oi.artist_net) AS artist_net
         FROM order_items oi
         INNER JOIN orders o ON o.id = oi.order_id
         WHERE o.status IN ('paid', 'completed')
         GROUP BY oi.artist_id
       ) art ON art.artist_id = u.id
       LEFT JOIN (
         SELECT c.artist_id, COUNT(*) AS comm_count,
                SUM(c.total_amount) AS gross_amount,
                SUM(c.fee_amount) AS admin_fee,
                SUM(c.artist_net) AS artist_net
         FROM commissions c
         WHERE c.status = 'completed'
         GROUP BY c.artist_id
       ) comm ON comm.artist_id = u.id
       WHERE u.role = 'artist' OR (u.role = 'admin' AND (COALESCE(art.sales_count, 0) + COALESCE(comm.comm_count, 0)) > 0)
       ORDER BY artist_net DESC, u.display_name ASC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const getFeeReports = async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT t.id, t.type, t.amount, t.platform_fee, t.net_amount, t.status, t.created_at,
              u.display_name AS user_name, o.order_number, c.title AS commission_title
       FROM transactions t
       INNER JOIN users u ON u.id = t.user_id
       LEFT JOIN orders o ON o.id = t.order_id
       LEFT JOIN commissions c ON c.id = t.commission_id
       WHERE t.type IN ('order_payment', 'commission_payment')
       ORDER BY t.created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

// ── 3.1.8 Categories CRUD ─────────────────────────────────────
export const listCategories = async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categories ORDER BY sort_order ASC, id ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const createCategory = async (req, res, next) => {
  try {
    const { slug, name, name_en, sort_order = 0 } = req.body;
    if (!slug || !name || !name_en) {
      return res.status(400).json({ success: false, message: 'กรุณากรอก slug ชื่อภาษาไทย และภาษาอังกฤษ' });
    }
    const [result] = await pool.execute(
      'INSERT INTO categories (slug, name, name_en, sort_order) VALUES (?, ?, ?, ?)',
      [slug.trim().toLowerCase(), name.trim(), name_en.trim(), Number(sort_order)]
    );
    const [rows] = await pool.execute('SELECT * FROM categories WHERE id = ? LIMIT 1', [result.insertId]);
    res.status(201).json({ success: true, message: 'เพิ่มหมวดหมู่แล้ว', data: rows[0] });
  } catch (err) {
    next(err);
  }
};

export const updateCategory = async (req, res, next) => {
  try {
    const { name, name_en, sort_order, is_active } = req.body;
    await pool.execute(
      `UPDATE categories
       SET name = COALESCE(?, name),
           name_en = COALESCE(?, name_en),
           sort_order = COALESCE(?, sort_order),
           is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [name ?? null, name_en ?? null, sort_order ?? null, is_active ?? null, req.params.id]
    );
    res.json({ success: true, message: 'อัปเดตหมวดหมู่แล้ว' });
  } catch (err) {
    next(err);
  }
};

export const deleteCategory = async (req, res, next) => {
  try {
    await pool.execute('DELETE FROM categories WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'ลบหมวดหมู่แล้ว' });
  } catch (err) {
    next(err);
  }
};

// ── 3.1.9 User Management (View, Ban/Unban, Delete) ───────────
export const listUsers = async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, username, email, display_name, role, avatar_url, is_verified, is_active, is_banned, ban_reason, total_sales, wallet_balance, created_at
       FROM users
       ORDER BY created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const verifyUser = async (req, res, next) => {
  try {
    const { is_verified } = req.body;
    const [rows] = await pool.execute('SELECT id, is_verified FROM users WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้' });
    }

    const nextVerified = is_verified !== undefined ? (is_verified ? 1 : 0) : rows[0].is_verified ? 0 : 1;
    await pool.execute('UPDATE users SET is_verified = ? WHERE id = ?', [nextVerified, req.params.id]);
    res.json({
      success: true,
      message: nextVerified ? 'มอบเครื่องหมายยืนยันตัวตน (คนดัง) เรียบร้อยแล้ว' : 'ถอดเครื่องหมายยืนยันตัวตนเรียบร้อยแล้ว',
      data: { id: Number(req.params.id), is_verified: Boolean(nextVerified) },
    });
  } catch (err) {
    next(err);
  }
};

export const banUser = async (req, res, next) => {
  try {
    const { is_banned, ban_reason = null } = req.body;
    const [rows] = await pool.execute('SELECT id, role, is_banned FROM users WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้' });
    }
    if (rows[0].role === 'admin') {
      return res.status(400).json({ success: false, message: 'ไม่สามารถระงับบัญชี Admin ได้' });
    }

    const nextBan = is_banned !== undefined ? (is_banned ? 1 : 0) : rows[0].is_banned ? 0 : 1;
    await pool.execute(
      'UPDATE users SET is_banned = ?, is_active = ?, ban_reason = ? WHERE id = ?',
      [nextBan, nextBan ? 0 : 1, nextBan ? ban_reason : null, req.params.id]
    );
    res.json({ success: true, message: nextBan ? 'ระงับบัญชีเรียบร้อยแล้ว' : 'ปลดระงับบัญชีเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};

export const deleteUser = async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT role FROM users WHERE id = ? LIMIT 1', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้' });
    if (rows[0].role === 'admin') {
      return res.status(400).json({ success: false, message: 'ไม่สามารถลบบัญชี Admin ได้' });
    }
    await pool.execute('DELETE FROM users WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'ลบบัญชีผู้ใช้เรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};

// ── 3.1.10 Content Moderation ─────────────────────────────────
export const listAllArtworks = async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT a.*, u.display_name AS artist_name
       FROM artworks a
       INNER JOIN users u ON u.id = a.artist_id
       ORDER BY a.created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const moderateArtwork = async (req, res, next) => {
  try {
    const { status } = req.body;
    if (!['published', 'suspended', 'archived'].includes(status)) {
      return res.status(400).json({ success: false, message: 'สถานะไม่ถูกต้อง' });
    }
    await pool.execute('UPDATE artworks SET status = ? WHERE id = ?', [status, req.params.id]);
    res.json({ success: true, message: `อัปเดตสถานะผลงานเป็น ${status} แล้ว` });
  } catch (err) {
    next(err);
  }
};

// ── 3.1.11 Withdrawals Management ─────────────────────────────
export const listWithdrawals = async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT w.*, u.display_name AS artist_name, u.email AS artist_email
       FROM withdrawals w
       INNER JOIN users u ON u.id = w.artist_id
       ORDER BY w.created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const reviewWithdrawal = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { status, note = null } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'สถานะต้องเป็น approved หรือ rejected' });
    }

    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT * FROM withdrawals WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'ไม่พบคำขอถอนเงิน' });
    }

    const w = rows[0];
    if (w.status !== 'pending') {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'คำขอนี้ถูกดำเนินการไปแล้ว' });
    }

    await conn.execute(
      'UPDATE withdrawals SET status = ?, reviewed_by = ?, reviewed_at = NOW(), note = ? WHERE id = ?',
      [status, req.user.id, note, w.id]
    );

    if (status === 'rejected') {
      await conn.execute('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?', [
        Number(w.amount),
        w.artist_id,
      ]);
    } else {
      await conn.execute(
        `INSERT INTO transactions (user_id, type, amount, platform_fee, net_amount, payment_method, status, verified_by, verified_at, note)
         VALUES (?, 'artist_payout', ?, 0.00, ?, 'bank_transfer', 'verified', ?, NOW(), ?)`,
        [w.artist_id, Number(w.amount), Number(w.amount), req.user.id, `โอนเข้า ${w.bank_name} ${w.account_number}`]
      );
    }

    await conn.commit();
    res.json({ success: true, message: status === 'approved' ? 'อนุมัติการถอนเงินแล้ว' : 'ปฏิเสธคำขอและคืนยอดเข้ากระเป๋าแล้ว' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

// ── 3.1.12 Platform Settings & Banners ────────────────────────
export const getSettings = async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT setting_key, setting_value FROM platform_settings');
    const raw = Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
    const emailConfig = await getEmailConfigSummary();

    res.json({
      success: true,
      data: {
        platform_fee_rate: raw.platform_fee_rate ?? '0.05',
        terms_of_service: raw.terms_of_service ?? '',
        admin_notify_email: emailConfig.admin_notify_email,
        admin_mail_webhook_url: emailConfig.admin_mail_webhook_url,
        has_resend_key: emailConfig.has_resend_key,
        has_brevo_key: emailConfig.has_brevo_key,
        email_configured: emailConfig.configured,
        email_provider: emailConfig.provider,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const updateSettings = async (req, res, next) => {
  try {
    const {
      platform_fee_rate,
      terms_of_service,
      admin_notify_email,
      admin_mail_webhook_url,
      resend_api_key,
      brevo_api_key,
    } = req.body;
    if (platform_fee_rate !== undefined) {
      const rate = Number(platform_fee_rate);
      if (Number.isNaN(rate) || rate < 0 || rate >= 1) {
        return res.status(400).json({ success: false, message: 'อัตราค่าธรรมเนียมต้องอยู่ระหว่าง 0 ถึง 0.99' });
      }
      await pool.execute(
        "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('platform_fee_rate', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [String(rate)]
      );
    }
    if (terms_of_service !== undefined) {
      await pool.execute(
        "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('terms_of_service', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [String(terms_of_service)]
      );
    }
    if (admin_notify_email !== undefined) {
      const cleanEmail = String(admin_notify_email || '').trim().toLowerCase();
      if (cleanEmail && !cleanEmail.includes('@')) {
        return res.status(400).json({ success: false, message: 'รูปแบบอีเมลแจ้งเตือน Admin ไม่ถูกต้อง' });
      }
      await pool.execute(
        "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('admin_notify_email', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [cleanEmail]
      );
    }
    if (admin_mail_webhook_url !== undefined) {
      await pool.execute(
        "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('admin_mail_webhook_url', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [String(admin_mail_webhook_url || '').trim()]
      );
    }
    if (resend_api_key !== undefined && String(resend_api_key).trim() !== '') {
      await pool.execute(
        "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('resend_api_key', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [String(resend_api_key).trim()]
      );
    }
    if (brevo_api_key !== undefined && String(brevo_api_key).trim() !== '') {
      await pool.execute(
        "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('brevo_api_key', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)",
        [String(brevo_api_key).trim()]
      );
    }
    res.json({ success: true, message: 'บันทึกการตั้งค่าระบบเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};

export const getAdminNotifications = async (_req, res, next) => {
  try {
    const [pendingTxs] = await pool.query(
      `SELECT t.id, t.amount, t.payment_method, t.slip_url, t.created_at, t.updated_at,
              u.display_name AS user_name, o.order_number, o.status AS order_status, c.title AS commission_title
       FROM transactions t
       INNER JOIN users u ON u.id = t.user_id
       LEFT JOIN orders o ON o.id = t.order_id
       LEFT JOIN commissions c ON c.id = t.commission_id
       WHERE t.status = 'pending' AND t.type IN ('order_payment', 'commission_payment')
       ORDER BY COALESCE(t.updated_at, t.created_at) DESC
       LIMIT 15`
    );
    const [[wdRow]] = await pool.query("SELECT COUNT(*) AS total FROM withdrawals WHERE status = 'pending'");
    const [[dispRow]] = await pool.query("SELECT COUNT(*) AS total FROM commissions WHERE status = 'disputed'");
    const emailConfig = await getEmailConfigSummary();

    const slipsUploaded = pendingTxs.filter((t) => Boolean(t.slip_url)).length;
    res.json({
      success: true,
      data: {
        pending_transactions: pendingTxs.length,
        pending_slips: slipsUploaded,
        pending_withdrawals: Number(wdRow?.total || 0),
        disputes: Number(dispRow?.total || 0),
        recent_items: pendingTxs.slice(0, 6),
        email_configured: emailConfig.configured,
        email_provider: emailConfig.provider,
        email_recipients: emailConfig.recipients,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const testAdminEmail = async (_req, res) => {
  try {
    const result = await sendAdminEmail({
      subject: '[E-gallery] ทดสอบการส่งอีเมลแจ้งเตือน Admin สำเร็จ',
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
          <h2 style="color:#6d28d9;margin-top:0;">E-gallery</h2>
          <p>ระบบแจ้งเตือนคำสั่งซื้อและสลิปทางอีเมลพร้อมใช้งานแล้ว!</p>
          <p style="font-size:13px;color:#52525b;">ส่งทดสอบเมื่อ: ${new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok' })}</p>
        </div>
      `,
    });
    if (!result.sent) {
      return res.status(400).json({
        success: false,
        message:
          'ยังไม่ได้ตั้งค่าช่องทางส่งอีเมล (แนะนำวาง Google Apps Script Webhook URL หรือ Resend API Key ด้านล่าง เพราะ Render Free บล็อกพอร์ตอีเมล SMTP)',
      });
    }
    return res.json({
      success: true,
      message: `ส่งอีเมลทดสอบผ่าน ${result.provider} ไปยัง ${result.recipients.join(', ')} เรียบร้อยแล้ว`,
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      message: `ส่งอีเมลทดสอบไม่สำเร็จ: ${err.message}`,
    });
  }
};

export const listBanners = async (_req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT * FROM banners ORDER BY sort_order ASC, id ASC');
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const createBanner = async (req, res, next) => {
  try {
    const { title, subtitle = '', link_url = '/marketplace', sort_order = 0 } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'กรุณาระบุหัวข้อแบนเนอร์' });
    let imageUrl = null;
    if (req.file) {
      await persistUploadedFile(`banners/${req.file.filename}`, req.file);
      imageUrl = `/uploads/banners/${req.file.filename}`;
    }
    const [result] = await pool.execute(
      'INSERT INTO banners (title, subtitle, image_url, link_url, sort_order) VALUES (?, ?, ?, ?, ?)',
      [title.trim(), subtitle.trim(), imageUrl, link_url.trim(), Number(sort_order)]
    );
    const [rows] = await pool.execute('SELECT * FROM banners WHERE id = ? LIMIT 1', [result.insertId]);
    res.status(201).json({ success: true, message: 'เพิ่มแบนเนอร์เรียบร้อยแล้ว', data: rows[0] });
  } catch (err) {
    next(err);
  }
};

export const deleteBanner = async (req, res, next) => {
  try {
    await pool.execute('DELETE FROM banners WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'ลบแบนเนอร์แล้ว' });
  } catch (err) {
    next(err);
  }
};

// ── 3.1.13 Dispute Resolution ─────────────────────────────────
export const listDisputes = async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, cu.display_name AS customer_name, ar.display_name AS artist_name
       FROM commissions c
       INNER JOIN users cu ON cu.id = c.customer_id
       INNER JOIN users ar ON ar.id = c.artist_id
       WHERE c.status = 'disputed'
       ORDER BY c.updated_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const resolveDispute = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { action, resolution = '' } = req.body; // 'cancel_refund' | 'resume_complete'
    if (!['cancel_refund', 'resume_complete'].includes(action)) {
      return res.status(400).json({ success: false, message: 'รูปแบบการตัดสินไม่ถูกต้อง' });
    }

    await conn.beginTransaction();
    const [rows] = await conn.execute('SELECT * FROM commissions WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'ไม่พบงานคอมมิชชัน' });
    }

    const comm = rows[0];
    if (action === 'cancel_refund') {
      await conn.execute(
        "UPDATE commissions SET status = 'cancelled', dispute_resolution = ? WHERE id = ?",
        [resolution || 'แอดมินยกเลิกงานและดำเนินการคืนเงินให้ลูกค้า', comm.id]
      );
      await conn.execute(
        `INSERT INTO transactions (user_id, commission_id, type, amount, platform_fee, net_amount, payment_method, status, verified_by, verified_at, note)
         VALUES (?, ?, 'refund', ?, 0.00, ?, 'system_refund', 'verified', ?, NOW(), ?)`,
        [comm.customer_id, comm.id, Number(comm.total_amount), Number(comm.total_amount), req.user.id, resolution || 'คืนเงินจากข้อพิพาท']
      );
    } else {
      await conn.execute(
        "UPDATE commissions SET status = 'completed', dispute_resolution = ? WHERE id = ?",
        [resolution || 'แอดมินตัดสินให้งานเสร็จสมบูรณ์', comm.id]
      );
      await conn.execute(
        'UPDATE users SET wallet_balance = wallet_balance + ?, total_sales = total_sales + 1 WHERE id = ?',
        [Number(comm.artist_net || 0), comm.artist_id]
      );
    }

    await conn.commit();
    res.json({ success: true, message: 'ตัดสินข้อพิพาทเรียบร้อยแล้ว' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};
