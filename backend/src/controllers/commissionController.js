import pool from '../config/db.js';
import { ROLES } from '../middleware/authMiddleware.js';
import { getPlatformFeeRate } from './settingsController.js';
import { processSlipSubmission } from './paymentController.js';
import { persistUploadedFile, sendProtectedDownload } from '../utils/fileStorage.js';

export const listCommissions = async (req, res, next) => {
  try {
    let query = `
      SELECT c.*,
             cu.display_name AS customer_name, cu.username AS customer_username, cu.is_verified AS customer_verified, cu.role AS customer_role,
             ar.display_name AS artist_name, ar.username AS artist_username, ar.is_verified AS artist_verified, ar.role AS artist_role,
             t.id AS transaction_id, t.status AS payment_status, t.payment_method, t.slip_url, t.note AS payment_note
      FROM commissions c
      INNER JOIN users cu ON cu.id = c.customer_id
      INNER JOIN users ar ON ar.id = c.artist_id
      LEFT JOIN transactions t ON t.commission_id = c.id AND t.type = 'commission_payment'
    `;
    const params = [];

    if (req.user.role === ROLES.CUSTOMER) {
      query += ' WHERE c.customer_id = ?';
      params.push(req.user.id);
    } else if (req.user.role === ROLES.ARTIST) {
      query += ' WHERE c.artist_id = ?';
      params.push(req.user.id);
    }

    query += ' ORDER BY c.created_at DESC';
    const [rows] = await pool.execute(query, params);
    const parsed = rows.map((row) => ({
      ...row,
      reference_urls:
        typeof row.reference_urls === 'string'
          ? JSON.parse(row.reference_urls || '[]')
          : row.reference_urls || [],
    }));
    res.json({ success: true, data: parsed });
  } catch (err) {
    next(err);
  }
};

export const createCommission = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const {
      artist_id,
      rate_id = null,
      title,
      brief,
      category = 'character',
      size_label = 'Standard',
      budget,
      deadline = null,
    } = req.body;

    if (!artist_id || !title || !brief) {
      return res.status(400).json({
        success: false,
        message: 'กรุณาระบุศิลปิน หัวข้องาน และรายละเอียดบรีฟงาน',
      });
    }
    if (String(title).trim().length < 3) {
      return res.status(400).json({
        success: false,
        message: 'หัวข้องานต้องมีความยาวอย่างน้อย 3 ตัวอักษร',
      });
    }
    if (String(brief).trim().length < 5) {
      return res.status(400).json({
        success: false,
        message: 'กรุณาระบุรายละเอียดบรีฟงานอย่างน้อย 5 ตัวอักษร',
      });
    }
    if (budget !== undefined && budget !== '' && (!Number.isFinite(Number(budget)) || Number(budget) < 100)) {
      return res.status(400).json({
        success: false,
        message: 'ราคาค่าจ้างขั้นต่ำต้องไม่น้อยกว่า 100 บาท',
      });
    }

    const [[artistRow]] = await conn.execute(
      `SELECT id, commission_open, max_queue, commission_starting_price
       FROM users
       WHERE id = ? AND role = 'artist' AND is_active = 1 AND is_banned = 0
       LIMIT 1`,
      [Number(artist_id)]
    );

    if (!artistRow) {
      return res.status(404).json({ success: false, message: 'ไม่พบศิลปินในระบบ' });
    }
    if (!artistRow.commission_open) {
      return res.status(400).json({ success: false, message: 'ขณะนี้ศิลปินปิดรับงานคอมมิชชัน' });
    }

    const [[queueRow]] = await conn.execute(
      "SELECT COUNT(*) AS active_queue FROM commissions WHERE artist_id = ? AND status IN ('queued', 'in_progress', 'review')",
      [Number(artist_id)]
    );
    if (Number(queueRow.active_queue) >= Number(artistRow.max_queue)) {
      return res.status(400).json({ success: false, message: 'คิวงานของศิลปินเต็มแล้ว' });
    }

    let subtotal = Number(budget) || Number(artistRow.commission_starting_price) || 500;
    let resolvedSize = size_label;

    if (rate_id) {
      const [[rateRow]] = await conn.execute(
        'SELECT id, base_price, size_label FROM commission_rates WHERE id = ? AND artist_id = ? LIMIT 1',
        [Number(rate_id), Number(artist_id)]
      );
      if (rateRow) {
        subtotal = Number(budget) >= Number(rateRow.base_price) ? Number(budget) : Number(rateRow.base_price);
        resolvedSize = rateRow.size_label;
      }
    }

    const feeRate = await getPlatformFeeRate();
    const feeAmount = Number((subtotal * feeRate).toFixed(2));
    const totalAmount = subtotal;
    const artistNet = Number((subtotal - feeAmount).toFixed(2));

    const uploadedRefs = [];
    for (const f of req.files || []) {
      await persistUploadedFile(`refs/${f.filename}`, f);
      uploadedRefs.push(`/uploads/refs/${f.filename}`);
    }

    await conn.beginTransaction();

    const [result] = await conn.execute(
      `INSERT INTO commissions
        (customer_id, artist_id, rate_id, title, brief, category, size_label, reference_urls,
         budget, subtotal, fee_rate, fee_amount, total_amount, artist_net, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')`,
      [
        req.user.id,
        Number(artist_id),
        rate_id ? Number(rate_id) : null,
        title.trim(),
        brief.trim(),
        category,
        resolvedSize,
        JSON.stringify(uploadedRefs),
        subtotal,
        subtotal,
        feeRate,
        feeAmount,
        totalAmount,
        artistNet,
        deadline || null,
      ]
    );

    const commissionId = result.insertId;

    await conn.execute(
      `INSERT INTO transactions
        (user_id, commission_id, type, amount, platform_fee, net_amount, payment_method, status)
       VALUES (?, ?, 'commission_payment', ?, ?, ?, 'promptpay', 'pending')`,
      [req.user.id, commissionId, totalAmount, feeAmount, artistNet]
    );

    await conn.commit();

    const [created] = await pool.execute('SELECT * FROM commissions WHERE id = ? LIMIT 1', [
      commissionId,
    ]);

    res.status(201).json({
      success: true,
      message: 'ส่งคำขอจ้างวาดภาพเข้าสู่คิวเรียบร้อยแล้ว',
      data: created[0],
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

export const uploadCommissionSlip = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'กรุณาแนบสลิปการโอนเงิน (PNG/JPG)' });
    }

    const [rows] = await pool.execute('SELECT * FROM commissions WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบงานคอมมิชชัน' });
    }

    const comm = rows[0];
    if (comm.customer_id !== req.user.id && req.user.role !== ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์อัปโหลดสลิปสำหรับงานนี้' });
    }

    const rawMethod = String(req.body?.payment_method || '').trim();
    const method = ['promptpay_qr', 'bank_transfer', 'promptpay'].includes(rawMethod)
      ? rawMethod
      : 'bank_transfer';
    const note = req.body?.note ? String(req.body.note).trim() : null;
    const manualEscalation = req.body?.manual === 'true' || req.body?.manual === true;

    const result = await processSlipSubmission({
      targetType: 'commission',
      targetId: comm.id,
      file: req.file,
      paymentMethod: method,
      userNote: note,
      manualEscalation,
    });

    if (!result.verified && !result.manual_review) {
      return res.status(400).json({
        success: false,
        verified: false,
        can_contact_admin: true,
        message: result.message,
        data: result,
      });
    }

    res.json({
      success: true,
      verified: result.verified,
      manual_review: result.manual_review,
      message: result.message,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

export const updateCommissionStatus = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { status, draft_note = null } = req.body;
    const [rows] = await conn.execute('SELECT * FROM commissions WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบงานคอมมิชชัน' });
    }

    const comm = rows[0];
    const isAdmin = req.user.role === ROLES.ADMIN;
    const isArtist = comm.artist_id === req.user.id;
    const isCustomer = comm.customer_id === req.user.id;

    if (!isAdmin && !isArtist && !isCustomer) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์จัดการงานนี้' });
    }

    const validStatuses = ['queued', 'in_progress', 'review', 'completed', 'rejected', 'cancelled'];
    if (status && !validStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'สถานะไม่ถูกต้อง' });
    }

    const draftFile = req.files?.draft_file?.[0];
    const finalFile = req.files?.final_file?.[0];

    if (draftFile) {
      await persistUploadedFile(`drafts/${draftFile.filename}`, draftFile);
    }
    if (finalFile) {
      await persistUploadedFile(`finals/${finalFile.filename}`, finalFile);
    }

    const draftUrl = draftFile ? `/uploads/drafts/${draftFile.filename}` : null;
    const finalFileUrl = finalFile ? `finals/${finalFile.filename}` : null;

    await conn.beginTransaction();

    await conn.execute(
      `UPDATE commissions
       SET status = COALESCE(?, status),
           draft_url = COALESCE(?, draft_url),
           draft_note = COALESCE(?, draft_note),
           final_file_url = COALESCE(?, final_file_url)
       WHERE id = ?`,
      [status || null, draftUrl, draft_note, finalFileUrl, comm.id]
    );

    if (status === 'completed' && comm.status !== 'completed') {
      await conn.execute(
        'UPDATE users SET wallet_balance = wallet_balance + ?, total_sales = total_sales + 1 WHERE id = ?',
        [Number(comm.artist_net || 0), comm.artist_id]
      );
    }

    await conn.commit();

    const [updated] = await pool.execute('SELECT * FROM commissions WHERE id = ? LIMIT 1', [comm.id]);
    res.json({
      success: true,
      message: 'อัปเดตสถานะงานคอมมิชชันเรียบร้อยแล้ว',
      data: updated[0],
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

export const downloadCommissionFinal = async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM commissions WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบงานคอมมิชชัน' });
    }

    const comm = rows[0];
    const allowed =
      req.user.role === ROLES.ADMIN ||
      comm.artist_id === req.user.id ||
      comm.customer_id === req.user.id;

    if (!allowed) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์ดาวน์โหลดไฟล์งานนี้' });
    }

    if (!comm.final_file_url) {
      return res.status(404).json({ success: false, message: 'ศิลปินยังไม่ได้อัปโหลดไฟล์งานฉบับสมบูรณ์' });
    }

    if (comm.customer_id === req.user.id && comm.status !== 'completed') {
      return res.status(403).json({ success: false, message: 'ดาวน์โหลดได้เมื่อสถานะเป็นเสร็จสมบูรณ์แล้วเท่านั้น' });
    }

    return await sendProtectedDownload(
      res,
      comm.final_file_url,
      `commission-${comm.id}-final`,
      'ไม่พบไฟล์งานบนเซิร์ฟเวอร์'
    );
  } catch (err) {
    next(err);
  }
};

export const raiseDispute = async (req, res, next) => {
  try {
    const { reason } = req.body;
    if (!reason || !reason.trim()) {
      return res.status(400).json({ success: false, message: 'กรุณาระบุเหตุผลข้อพิพาท' });
    }

    const [rows] = await pool.execute('SELECT * FROM commissions WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบงานคอมมิชชัน' });
    }

    const comm = rows[0];
    if (comm.customer_id !== req.user.id && comm.artist_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์แจ้งข้อพิพาทงานนี้' });
    }

    await pool.execute(
      "UPDATE commissions SET status = 'disputed', dispute_reason = ? WHERE id = ?",
      [reason.trim(), comm.id]
    );

    res.json({ success: true, message: 'แจ้งข้อพิพาทถึงผู้ดูแลระบบเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};
