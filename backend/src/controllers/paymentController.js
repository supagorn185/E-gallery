import QRCode from 'qrcode';
import pool from '../config/db.js';
import { ROLES } from '../middleware/authMiddleware.js';
import { verifyUploadedSlip } from '../utils/slipVerifier.js';

const OMISE_API_BASE = 'https://api.omise.co';
const DEFAULT_PROMPTPAY_NUMBER = process.env.PROMPTPAY_NUMBER || '0823247377';
const DEFAULT_BANK_ACCOUNT = process.env.BANK_ACCOUNT_NUMBER || '201366237';
const DEFAULT_BANK_NAME = process.env.BANK_NAME || 'ธนาคารกสิกรไทย';
const DEFAULT_BANK_ACCOUNT_NAME = process.env.BANK_ACCOUNT_NAME || 'นาย ศุภกร ศุภลา';

const hasOmiseKeys = () => {
  if (process.env.USE_OMISE_GATEWAY !== 'true') return false;
  const secretKey = process.env.OMISE_SECRET_KEY?.trim() || '';
  return Boolean(secretKey && !secretKey.includes('xxxx'));
};

const crc16Ccitt = (input) => {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

const tlv = (tag, value) => {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
};

const formatPromptPayTarget = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('0')) {
    return { subTag: '01', value: `0066${digits.slice(1)}` };
  }
  if (digits.length === 13) {
    return { subTag: '02', value: digits };
  }
  return { subTag: '03', value: digits };
};

const buildPromptPayPayload = (target, amount) => {
  const { subTag, value } = formatPromptPayTarget(target);
  const merchantInfo = tlv('00', 'A000000677010111') + tlv(subTag, value);
  const numAmount = Number(amount || 0);
  const amountTag = numAmount > 0 ? tlv('54', numAmount.toFixed(2)) : '';
  const body =
    tlv('00', '01') +
    tlv('01', numAmount > 0 ? '12' : '11') +
    tlv('29', merchantInfo) +
    tlv('53', '764') +
    amountTag +
    tlv('58', 'TH') +
    '6304';
  return `${body}${crc16Ccitt(body)}`;
};

const getOmiseAuthHeader = () => {
  const secretKey = process.env.OMISE_SECRET_KEY?.trim();
  if (!secretKey) {
    const err = new Error('ยังไม่ได้ตั้งค่า OMISE_SECRET_KEY ในไฟล์ .env');
    err.statusCode = 400;
    throw err;
  }
  return `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`;
};

const omisePost = async (endpoint, paramsObj) => {
  const res = await fetch(`${OMISE_API_BASE}${endpoint}`, {
    method: 'POST',
    headers: {
      Authorization: getOmiseAuthHeader(),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(paramsObj).toString(),
  });
  const data = await res.json();
  if (!res.ok || data.object === 'error') {
    const err = new Error(data.message || 'เชื่อมต่อ Payment Gateway ไม่สำเร็จ');
    err.statusCode = 502;
    throw err;
  }
  return data;
};

const omiseGet = async (endpoint) => {
  const res = await fetch(`${OMISE_API_BASE}${endpoint}`, {
    method: 'GET',
    headers: {
      Authorization: getOmiseAuthHeader(),
    },
  });
  const data = await res.json();
  if (!res.ok || data.object === 'error') {
    const err = new Error(data.message || 'ตรวจสอบสถานะจาก Payment Gateway ไม่สำเร็จ');
    err.statusCode = 502;
    throw err;
  }
  return data;
};

/**
 * Shared helper: marks a transaction as verified/paid and splits revenue
 * Admin 5% / Artist 95% inside a MySQL transaction (idempotent).
 */
export const finalizeVerifiedTransaction = async (conn, tx, noteText) => {
  if (tx.status === 'verified') {
    return tx;
  }

  await conn.execute(
    "UPDATE transactions SET status = 'verified', paid_at = NOW(), verified_at = NOW(), note = COALESCE(?, note) WHERE id = ?",
    [noteText || null, tx.id]
  );

  if (tx.order_id) {
    await conn.execute("UPDATE orders SET status = 'completed' WHERE id = ?", [tx.order_id]);

    const [orderItems] = await conn.execute(
      'SELECT artwork_id, artist_id, artist_net FROM order_items WHERE order_id = ?',
      [tx.order_id]
    );
    for (const item of orderItems) {
      await conn.execute('UPDATE artworks SET sales_count = sales_count + 1 WHERE id = ?', [
        item.artwork_id,
      ]);
      await conn.execute(
        'UPDATE users SET wallet_balance = wallet_balance + ?, total_sales = total_sales + 1 WHERE id = ?',
        [Number(item.artist_net || 0), item.artist_id]
      );
    }
  }

  return { ...tx, status: 'verified' };
};

export const markTransactionAsPaid = async (chargeId) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [txRows] = await conn.execute(
      'SELECT * FROM transactions WHERE gateway_charge_id = ? LIMIT 1 FOR UPDATE',
      [chargeId]
    );
    if (txRows.length === 0) {
      await conn.rollback();
      return null;
    }

    const updated = await finalizeVerifiedTransaction(
      conn,
      txRows[0],
      'ชำระเงินผ่าน PromptPay QR สำเร็จ'
    );

    await conn.commit();
    return updated;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

/**
 * Shared handler for automatic slip verification on both orders and commissions.
 */
export const processSlipSubmission = async ({
  targetType,
  targetId,
  file,
  paymentMethod,
  userNote,
  manualEscalation,
}) => {
  const slipUrl = `/uploads/slips/${file.filename}`;
  const txType = targetType === 'commission' ? 'commission_payment' : 'order_payment';
  const txColumn = targetType === 'commission' ? 'commission_id' : 'order_id';

  const [txRows] = await pool.execute(
    `SELECT * FROM transactions WHERE ${txColumn} = ? AND type = ? LIMIT 1`,
    [targetId, txType]
  );
  if (txRows.length === 0) {
    const err = new Error('ไม่พบรายการธุรกรรม');
    err.statusCode = 404;
    throw err;
  }

  const tx = txRows[0];
  if (tx.status === 'verified') {
    return {
      verified: true,
      manual_review: false,
      slip_url: tx.slip_url || slipUrl,
      message: 'รายการนี้ชำระเงินสำเร็จเรียบร้อยแล้ว',
    };
  }

  // If user explicitly requests Admin manual verification after auto-check failed
  if (manualEscalation) {
    const escalateNote = [
      'ส่งให้ Admin ตรวจสอบเพิ่มเติม',
      userNote ? `หมายเหตุลูกค้า: ${userNote}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    await pool.execute(
      `UPDATE transactions SET slip_url = ?, payment_method = ?, note = ?, status = 'pending' WHERE id = ?`,
      [slipUrl, paymentMethod, escalateNote, tx.id]
    );
    if (targetType === 'order') {
      await pool.execute("UPDATE orders SET status = 'payment_uploaded' WHERE id = ?", [targetId]);
    }
    return {
      verified: false,
      manual_review: true,
      slip_url: slipUrl,
      message: 'ส่งสลิปให้ Admin ตรวจสอบแล้ว กรุณาติดต่อ Admin เพื่อยืนยันการชำระเงิน',
    };
  }

  // Run automatic Thai Bank Slip QR verification
  const verification = await verifyUploadedSlip(file.path, tx.amount);
  if (!verification.valid) {
    return {
      verified: false,
      manual_review: false,
      can_contact_admin: true,
      slip_url: slipUrl,
      message: `ชำระเงินไม่สำเร็จ: ${verification.reason}`,
    };
  }

  // Prevent reusing the exact same bank slip across orders
  const [dupRows] = await pool.execute(
    "SELECT id FROM transactions WHERE gateway_charge_id = ? AND status = 'verified' AND id <> ? LIMIT 1",
    [verification.uniqueKey, tx.id]
  );
  if (dupRows.length > 0) {
    return {
      verified: false,
      manual_review: false,
      can_contact_admin: true,
      slip_url: slipUrl,
      message: 'ชำระเงินไม่สำเร็จ: สลิปนี้ถูกใช้งานไปแล้ว ไม่สามารถใช้ซ้ำได้ กรุณาติดต่อ Admin หากมีข้อสงสัย',
    };
  }

  // Slip is valid -> automatically verify & complete inside a transaction
  const autoNote = [
    `ตรวจสลิปอัตโนมัติสำเร็จ (${verification.bankName} · Ref: ${verification.txRef})`,
    userNote ? `หมายเหตุ: ${userNote}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [lockedRows] = await conn.execute('SELECT * FROM transactions WHERE id = ? LIMIT 1 FOR UPDATE', [
      tx.id,
    ]);
    await conn.execute(
      'UPDATE transactions SET slip_url = ?, payment_method = ?, gateway_charge_id = ? WHERE id = ?',
      [slipUrl, paymentMethod, verification.uniqueKey, tx.id]
    );
    await finalizeVerifiedTransaction(conn, lockedRows[0], autoNote);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return {
    verified: true,
    manual_review: false,
    slip_url: slipUrl,
    bank_name: verification.bankName,
    tx_ref: verification.txRef,
    message: `ชำระเงินสำเร็จ! ตรวจสอบสลิป ${verification.bankName} เรียบร้อยแล้ว`,
  };
};

/**
 * GET /api/payments/config
 * Returns platform payment channels (PromptPay QR number, Bank account, COD).
 */
export const getPaymentConfig = (_req, res) => {
  res.json({
    success: true,
    data: {
      promptpay_number: DEFAULT_PROMPTPAY_NUMBER,
      bank_name: DEFAULT_BANK_NAME,
      bank_account_number: DEFAULT_BANK_ACCOUNT,
      bank_account_name: DEFAULT_BANK_ACCOUNT_NAME,
      admin_email: process.env.ADMIN_CONTACT_EMAIL || 'admin@egallery.test',
      admin_phone: DEFAULT_PROMPTPAY_NUMBER,
      cod_enabled: true,
      gateway_enabled: hasOmiseKeys(),
    },
  });
};

/**
 * POST /api/payments/qr
 * Creates a PromptPay QR (uses Omise Gateway if configured, otherwise generates Thai PromptPay EMVCo QR).
 */
export const createPromptPayQR = async (req, res, next) => {
  try {
    const { type = 'order', id } = req.body;
    const targetId = Number(id);
    if (!targetId || !['order', 'commission'].includes(type)) {
      return res.status(400).json({ success: false, message: 'ข้อมูลคำสั่งซื้อไม่ถูกต้อง' });
    }

    const txColumn = type === 'commission' ? 'commission_id' : 'order_id';
    const [txRows] = await pool.execute(
      `SELECT t.*
       FROM transactions t
       WHERE t.${txColumn} = ? AND t.type = ?
       LIMIT 1`,
      [targetId, type === 'commission' ? 'commission_payment' : 'order_payment']
    );

    if (txRows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบรายการชำระเงิน' });
    }

    const tx = txRows[0];
    if (tx.user_id !== req.user.id && req.user.role !== ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงรายการชำระเงินนี้' });
    }

    if (tx.status === 'verified') {
      return res.json({
        success: true,
        data: {
          mode: hasOmiseKeys() ? 'gateway' : 'promptpay_direct',
          charge_id: tx.gateway_charge_id,
          qr_image_url: tx.gateway_charge_id ? `/api/payments/qr-image/${tx.gateway_charge_id}` : null,
          promptpay_number: DEFAULT_PROMPTPAY_NUMBER,
          bank_account_number: DEFAULT_BANK_ACCOUNT,
          amount: Number(tx.amount),
          platform_fee: Number(tx.platform_fee),
          net_amount: Number(tx.net_amount),
          status: 'verified',
          paid: true,
        },
      });
    }

    // Built-in Thai PromptPay EMVCo QR (always works without Omise activation)
    const sendDirectPromptPayQR = async () => {
      const payload = buildPromptPayPayload(DEFAULT_PROMPTPAY_NUMBER, tx.amount);
      const qrDataUrl = await QRCode.toDataURL(payload, {
        width: 360,
        margin: 2,
        color: { dark: '#18181b', light: '#ffffff' },
      });

      return res.json({
        success: true,
        data: {
          mode: 'promptpay_direct',
          charge_id: null,
          qr_image_url: qrDataUrl,
          qr_payload: payload,
          promptpay_number: DEFAULT_PROMPTPAY_NUMBER,
          bank_account_number: DEFAULT_BANK_ACCOUNT,
          amount: Number(tx.amount),
          platform_fee: Number(tx.platform_fee),
          net_amount: Number(tx.net_amount),
          status: tx.status,
          paid: false,
        },
      });
    };

    if (!hasOmiseKeys()) {
      return await sendDirectPromptPayQR();
    }

    // Reuse existing pending charge if already generated
    if (tx.gateway_charge_id && tx.qr_image_url) {
      return res.json({
        success: true,
        data: {
          mode: 'gateway',
          charge_id: tx.gateway_charge_id,
          qr_image_url: `/api/payments/qr-image/${tx.gateway_charge_id}`,
          promptpay_number: DEFAULT_PROMPTPAY_NUMBER,
          bank_account_number: DEFAULT_BANK_ACCOUNT,
          amount: Number(tx.amount),
          platform_fee: Number(tx.platform_fee),
          net_amount: Number(tx.net_amount),
          status: tx.status,
          paid: false,
        },
      });
    }

    const amountSatang = Math.round(Number(tx.amount) * 100);
    if (amountSatang < 2000) {
      return await sendDirectPromptPayQR();
    }

    try {
      const source = await omisePost('/sources', {
        type: 'promptpay',
        amount: String(amountSatang),
        currency: 'thb',
      });

      const charge = await omisePost('/charges', {
        amount: String(amountSatang),
        currency: 'thb',
        source: source.id,
        'metadata[transaction_id]': String(tx.id),
        'metadata[type]': type,
        'metadata[target_id]': String(targetId),
      });

      const downloadUri = charge.source?.scannable_code?.image?.download_uri || null;
      if (!downloadUri) {
        return await sendDirectPromptPayQR();
      }

      await pool.execute(
        "UPDATE transactions SET gateway_charge_id = ?, qr_image_url = ?, payment_method = 'promptpay_qr' WHERE id = ?",
        [charge.id, downloadUri, tx.id]
      );

      res.json({
        success: true,
        data: {
          mode: 'gateway',
          charge_id: charge.id,
          qr_image_url: `/api/payments/qr-image/${charge.id}`,
          promptpay_number: DEFAULT_PROMPTPAY_NUMBER,
          bank_account_number: DEFAULT_BANK_ACCOUNT,
          amount: Number(tx.amount),
          platform_fee: Number(tx.platform_fee),
          net_amount: Number(tx.net_amount),
          status: 'pending',
          paid: false,
        },
      });
    } catch {
      return await sendDirectPromptPayQR();
    }
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/payments/cod
 * Confirms Cash on Delivery (เก็บเงินปลายทาง) for an order or commission.
 */
export const confirmCOD = async (req, res, next) => {
  try {
    const {
      type = 'order',
      id,
      recipient_name = '',
      phone = '',
      address = '',
      note = '',
    } = req.body;
    const targetId = Number(id);
    if (!targetId || !['order', 'commission'].includes(type)) {
      return res.status(400).json({ success: false, message: 'ข้อมูลคำสั่งซื้อไม่ถูกต้อง' });
    }
    if (!String(phone).trim() || !String(address).trim()) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกเบอร์โทรศัพท์และที่อยู่/ช่องทางติดต่อสำหรับเก็บปลายทาง',
      });
    }

    const txColumn = type === 'commission' ? 'commission_id' : 'order_id';
    const [txRows] = await pool.execute(
      `SELECT * FROM transactions WHERE ${txColumn} = ? AND type = ? LIMIT 1`,
      [targetId, type === 'commission' ? 'commission_payment' : 'order_payment']
    );

    if (txRows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบรายการชำระเงิน' });
    }

    const tx = txRows[0];
    if (tx.user_id !== req.user.id && req.user.role !== ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์จัดการรายการชำระเงินนี้' });
    }
    if (tx.status === 'verified') {
      return res.status(400).json({ success: false, message: 'รายการนี้ชำระเงินเรียบร้อยแล้ว' });
    }

    const details = [
      'เก็บเงินปลายทาง (COD)',
      recipient_name.trim() ? `ผู้รับ: ${recipient_name.trim()}` : '',
      `โทร: ${phone.trim()}`,
      `ที่อยู่/ช่องทาง: ${address.trim()}`,
      note.trim() ? `หมายเหตุ: ${note.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    await pool.execute(
      "UPDATE transactions SET payment_method = 'cod', status = 'pending', note = ? WHERE id = ?",
      [details, tx.id]
    );

    if (type === 'order') {
      await pool.execute("UPDATE orders SET status = 'payment_uploaded' WHERE id = ?", [targetId]);
    }

    res.json({
      success: true,
      message: 'บันทึกคำสั่งซื้อแบบเก็บเงินปลายทาง (COD) เรียบร้อยแล้ว',
      data: {
        payment_method: 'cod',
        status: 'pending',
        note: details,
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/payments/qr-image/:chargeId
 * Proxies the Omise scannable QR image safely to the frontend <img>.
 */
export const getQRImage = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT qr_image_url FROM transactions WHERE gateway_charge_id = ? LIMIT 1',
      [req.params.chargeId]
    );
    if (rows.length === 0 || !rows[0].qr_image_url) {
      return res.status(404).json({ success: false, message: 'ไม่พบรูป QR Code' });
    }

    const imgRes = await fetch(rows[0].qr_image_url, {
      headers: { Authorization: getOmiseAuthHeader() },
    });
    if (!imgRes.ok) {
      return res.status(502).json({ success: false, message: 'โหลดรูป QR Code ไม่สำเร็จ' });
    }

    const contentType = imgRes.headers.get('content-type') || 'image/svg+xml';
    const buffer = Buffer.from(await imgRes.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/payments/status/:chargeId
 * Checks the live charge status directly from Payment Gateway API.
 */
export const checkPaymentStatus = async (req, res, next) => {
  try {
    const { chargeId } = req.params;
    const [rows] = await pool.execute(
      'SELECT id, user_id, status FROM transactions WHERE gateway_charge_id = ? LIMIT 1',
      [chargeId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบรายการชำระเงิน' });
    }
    if (rows[0].user_id !== req.user.id && req.user.role !== ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงรายการนี้' });
    }

    if (rows[0].status === 'verified') {
      return res.json({
        success: true,
        data: { charge_id: chargeId, charge_status: 'successful', paid: true },
      });
    }

    const charge = await omiseGet(`/charges/${encodeURIComponent(chargeId)}`);
    if (charge.status === 'successful') {
      await markTransactionAsPaid(chargeId);
    } else if (charge.status === 'failed' || charge.status === 'expired') {
      await pool.execute(
        "UPDATE transactions SET status = 'rejected', note = ? WHERE gateway_charge_id = ?",
        [`สถานะจาก Gateway: ${charge.status}`, chargeId]
      );
    }

    res.json({
      success: true,
      data: {
        charge_id: chargeId,
        charge_status: charge.status,
        paid: charge.status === 'successful',
      },
    });
  } catch (err) {
    next(err);
  }
};

/**
 * POST /api/payments/webhook
 * Receives charge.complete events from Payment Gateway and verifies with Gateway API.
 */
export const handleWebhook = async (req, res, next) => {
  try {
    const webhookSecret = process.env.OMISE_WEBHOOK_SECRET?.trim();
    if (webhookSecret && req.headers['x-webhook-secret'] !== webhookSecret) {
      return res.status(401).json({ success: false, message: 'Invalid webhook secret' });
    }

    const eventKey = req.body?.key;
    const chargeId = req.body?.data?.id;
    if (!chargeId) {
      return res.status(400).json({ success: false, message: 'Missing charge id' });
    }

    if (eventKey === 'charge.complete' || req.body?.data?.object === 'charge') {
      const verifiedCharge = await omiseGet(`/charges/${encodeURIComponent(chargeId)}`);
      if (verifiedCharge.status === 'successful') {
        await markTransactionAsPaid(chargeId);
      } else if (verifiedCharge.status === 'failed' || verifiedCharge.status === 'expired') {
        await pool.execute(
          "UPDATE transactions SET status = 'rejected', note = ? WHERE gateway_charge_id = ?",
          [`Webhook status: ${verifiedCharge.status}`, chargeId]
        );
      }
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
};
