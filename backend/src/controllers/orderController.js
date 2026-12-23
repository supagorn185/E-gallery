import pool from '../config/db.js';
import { ROLES } from '../middleware/authMiddleware.js';
import { getPlatformFeeRate } from './settingsController.js';
import { processSlipSubmission } from './paymentController.js';
import { notifyAdminNewOrder } from '../utils/mailer.js';

export const listOrders = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === ROLES.ADMIN;
    const sql = isAdmin
      ? `SELECT o.*, u.display_name AS customer_name, u.email AS customer_email
         FROM orders o
         INNER JOIN users u ON u.id = o.customer_id
         ORDER BY o.created_at DESC`
      : `SELECT o.*
         FROM orders o
         WHERE o.customer_id = ?
         ORDER BY o.created_at DESC`;

    const [orders] = await pool.execute(sql, isAdmin ? [] : [req.user.id]);
    if (orders.length === 0) {
      return res.json({ success: true, data: [] });
    }

    const orderIds = orders.map((o) => o.id);
    const placeholders = orderIds.map(() => '?').join(',');

    const [items] = await pool.query(
      `SELECT oi.*, a.title, a.preview_url, a.license_type, u.display_name AS artist_name
       FROM order_items oi
       INNER JOIN artworks a ON a.id = oi.artwork_id
       INNER JOIN users u ON u.id = oi.artist_id
       WHERE oi.order_id IN (${placeholders})`,
      orderIds
    );

    const [txs] = await pool.query(
      `SELECT id, order_id, payment_method, status, slip_url, note
       FROM transactions
       WHERE order_id IN (${placeholders}) AND type = 'order_payment'`,
      orderIds
    );

    const itemsByOrder = new Map();
    for (const item of items) {
      if (!itemsByOrder.has(item.order_id)) itemsByOrder.set(item.order_id, []);
      itemsByOrder.get(item.order_id).push(item);
    }

    const txByOrder = new Map(txs.map((t) => [t.order_id, t]));

    const enriched = orders.map((o) => ({
      ...o,
      items: itemsByOrder.get(o.id) || [],
      transaction: txByOrder.get(o.id) || null,
    }));

    res.json({ success: true, data: enriched });
  } catch (err) {
    next(err);
  }
};

export const createOrder = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { artwork_ids, payment_method = 'promptpay' } = req.body;
    if (!Array.isArray(artwork_ids) || artwork_ids.length === 0) {
      return res.status(400).json({ success: false, message: 'กรุณาเลือกผลงานอย่างน้อย 1 ชิ้น' });
    }

    const uniqueIds = [...new Set(artwork_ids.map(Number).filter(Boolean))];
    if (uniqueIds.length === 0) {
      return res.status(400).json({ success: false, message: 'รหัสผลงานไม่ถูกต้อง' });
    }

    const feeRate = await getPlatformFeeRate();

    await conn.beginTransaction();

    const placeholders = uniqueIds.map(() => '?').join(',');
    const [artworks] = await conn.query(
      `SELECT id, artist_id, title, price, status, stock
       FROM artworks
       WHERE id IN (${placeholders})
       FOR UPDATE`,
      uniqueIds
    );

    if (artworks.length !== uniqueIds.length) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: 'ไม่พบผลงานบางรายการในระบบ',
      });
    }

    const unavailable = artworks.find((a) => a.status !== 'published');
    if (unavailable) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: `ผลงาน "${unavailable.title}" ไม่พร้อมจำหน่ายหรือถูกระงับแล้ว`,
      });
    }

    const outOfStock = artworks.find((a) => a.stock !== null && Number(a.stock) <= 0);
    if (outOfStock) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: `ผลงาน "${outOfStock.title}" สินค้าหมดแล้ว ไม่สามารถสั่งซื้อได้`,
      });
    }

    const subtotal = Number(artworks.reduce((sum, item) => sum + Number(item.price), 0).toFixed(2));
    const feeAmount = Number((subtotal * feeRate).toFixed(2));
    const totalAmount = subtotal;
    const totalArtistNet = Number((subtotal - feeAmount).toFixed(2));
    const orderNumber = `ORD-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const [orderRes] = await conn.execute(
      `INSERT INTO orders (customer_id, order_number, subtotal, fee_rate, fee_amount, total_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [req.user.id, orderNumber, subtotal, feeRate, feeAmount, totalAmount]
    );

    const orderId = orderRes.insertId;

    for (const art of artworks) {
      if (art.stock !== null) {
        const [decRes] = await conn.execute(
          'UPDATE artworks SET stock = stock - 1 WHERE id = ? AND stock > 0',
          [art.id]
        );
        if (decRes.affectedRows === 0) {
          await conn.rollback();
          return res.status(400).json({
            success: false,
            message: `ผลงาน "${art.title}" สินค้าหมดแล้ว ไม่สามารถสั่งซื้อได้`,
          });
        }
      }

      const itemPrice = Number(art.price);
      const itemFee = Number((itemPrice * feeRate).toFixed(2));
      const artistNet = Number((itemPrice - itemFee).toFixed(2));
      await conn.execute(
        `INSERT INTO order_items (order_id, artwork_id, artist_id, price, fee_amount, artist_net)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [orderId, art.id, art.artist_id, itemPrice, itemFee, artistNet]
      );
    }

    await conn.execute(
      `INSERT INTO transactions
        (user_id, order_id, type, amount, platform_fee, net_amount, payment_method, status)
       VALUES (?, ?, 'order_payment', ?, ?, ?, ?, 'pending')`,
      [req.user.id, orderId, totalAmount, feeAmount, totalArtistNet, payment_method]
    );

    await conn.commit();

    // Notify Admin email asynchronously so checkout response stays fast
    notifyAdminNewOrder({
      orderNumber,
      customerName: req.user.display_name || req.user.username,
      customerEmail: req.user.email,
      items: artworks,
      totalAmount,
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: 'สร้างคำสั่งซื้อสำเร็จ กรุณาแนบสลิปการโอนเงิน',
      data: {
        id: orderId,
        order_number: orderNumber,
        subtotal,
        fee_rate: feeRate,
        fee_amount: feeAmount,
        total_amount: totalAmount,
        status: 'pending',
        items: artworks,
      },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

export const uploadOrderSlip = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'กรุณาแนบไฟล์รูปภาพหลักฐานการโอนเงิน (PNG/JPG)' });
    }

    const [orders] = await pool.execute('SELECT * FROM orders WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (orders.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบคำสั่งซื้อ' });
    }

    const order = orders[0];
    if (order.customer_id !== req.user.id && req.user.role !== ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์อัปโหลดสลิปสำหรับคำสั่งซื้อนี้' });
    }

    const rawMethod = String(req.body?.payment_method || '').trim();
    const method = ['promptpay_qr', 'bank_transfer', 'promptpay'].includes(rawMethod)
      ? rawMethod
      : 'bank_transfer';
    const note = req.body?.note ? String(req.body.note).trim() : null;
    const manualEscalation = req.body?.manual === 'true' || req.body?.manual === true;

    const result = await processSlipSubmission({
      targetType: 'order',
      targetId: order.id,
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

export const cancelOrder = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [orders] = await conn.execute('SELECT * FROM orders WHERE id = ? LIMIT 1 FOR UPDATE', [
      req.params.id,
    ]);
    if (orders.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'ไม่พบคำสั่งซื้อ' });
    }

    const order = orders[0];
    if (order.customer_id !== req.user.id && req.user.role !== ROLES.ADMIN) {
      await conn.rollback();
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์ยกเลิกคำสั่งซื้อนี้' });
    }
    if (order.status !== 'pending') {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'ยกเลิกได้เฉพาะคำสั่งซื้อที่รอชำระเงินเท่านั้น' });
    }

    await conn.execute("UPDATE orders SET status = 'cancelled' WHERE id = ?", [order.id]);
    await conn.execute(
      "UPDATE transactions SET status = 'rejected', note = 'ลูกค้ายกเลิกคำสั่งซื้อ' WHERE order_id = ? AND type = 'order_payment'",
      [order.id]
    );

    const [orderItems] = await conn.execute('SELECT artwork_id FROM order_items WHERE order_id = ?', [
      order.id,
    ]);
    for (const item of orderItems) {
      await conn.execute(
        'UPDATE artworks SET stock = stock + 1 WHERE id = ? AND stock IS NOT NULL',
        [item.artwork_id]
      );
    }

    await conn.commit();
    res.json({ success: true, message: 'ยกเลิกคำสั่งซื้อและคืนสิทธิ์สินค้าเรียบร้อยแล้ว' });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};
