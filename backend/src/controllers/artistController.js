import pool from '../config/db.js';
import { ARTWORK_SALES_COUNT_SQL } from './artworkController.js';

export const listArtists = async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
    const commissionOnly = req.query.commission_open === 'true';

    // Show Admin in directory only while Admin has commissions open with available slots
    const where = [
      `(u.role = 'artist' OR (u.role = 'admin' AND u.commission_open = 1 AND u.max_queue > (SELECT COUNT(*) FROM commissions c WHERE c.artist_id = u.id AND c.status IN ('queued', 'in_progress', 'review'))))`,
      'u.is_active = 1',
      'u.is_banned = 0',
    ];
    if (commissionOnly) {
      where.push('u.commission_open = 1');
    }

    const [rows] = await pool.query(
      `SELECT u.id, u.username, u.display_name, u.role, u.avatar_url, u.bio,
              u.commission_open, u.max_queue, u.commission_starting_price, u.turnaround_days,
              u.is_verified,
              (
                (SELECT COUNT(*) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.artist_id = u.id AND o.status IN ('paid', 'completed')) +
                (SELECT COUNT(*) FROM commissions c WHERE c.artist_id = u.id AND c.status = 'completed')
              ) AS total_sales,
              (SELECT COUNT(*) FROM artworks a WHERE a.artist_id = u.id AND a.status = 'published') AS artwork_count,
              (SELECT COUNT(*) FROM commissions c WHERE c.artist_id = u.id AND c.status IN ('queued', 'in_progress', 'review')) AS active_queue
       FROM users u
       WHERE ${where.join(' AND ')}
       ORDER BY total_sales DESC, u.id ASC
       LIMIT ?`,
      [limit]
    );

    const [rates] = await pool.query(
      'SELECT * FROM commission_rates WHERE is_active = 1 ORDER BY base_price ASC'
    );

    const ratesByArtist = new Map();
    for (const r of rates) {
      if (!ratesByArtist.has(r.artist_id)) ratesByArtist.set(r.artist_id, []);
      ratesByArtist.get(r.artist_id).push(r);
    }

    const enriched = rows.map((artist) => ({
      ...artist,
      available_slots: Math.max(Number(artist.max_queue) - Number(artist.active_queue), 0),
      rates: ratesByArtist.get(artist.id) || [],
    }));

    res.json({
      success: true,
      data: enriched,
    });
  } catch (err) {
    next(err);
  }
};

export const getArtistById = async (req, res, next) => {
  try {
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
       WHERE u.id = ? AND (u.role = 'artist' OR (u.role = 'admin' AND u.commission_open = 1)) AND u.is_active = 1 AND u.is_banned = 0
       LIMIT 1`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบศิลปิน' });
    }

    const [artworks] = await pool.execute(
      `SELECT a.*, ${ARTWORK_SALES_COUNT_SQL} AS sales_count,
              u.role AS artist_role, u.is_verified AS artist_verified
       FROM artworks a
       INNER JOIN users u ON u.id = a.artist_id
       WHERE a.artist_id = ? AND a.status = 'published'
       ORDER BY a.created_at DESC`,
      [req.params.id]
    );
    const [rates] = await pool.execute(
      'SELECT * FROM commission_rates WHERE artist_id = ? AND is_active = 1 ORDER BY base_price ASC',
      [req.params.id]
    );

    const artist = rows[0];
    res.json({
      success: true,
      data: {
        ...artist,
        available_slots: Math.max(Number(artist.max_queue) - Number(artist.active_queue), 0),
        artworks,
        rates,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getMyDashboard = async (req, res, next) => {
  try {
    const artistId = req.user.id;

    const [[orderStats]] = await pool.execute(
      `SELECT COUNT(DISTINCT oi.order_id) AS total_orders,
              COALESCE(SUM(oi.artist_net), 0) AS artwork_earnings
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       WHERE oi.artist_id = ? AND o.status IN ('paid', 'completed')`,
      [artistId]
    );

    const [[commStats]] = await pool.execute(
      `SELECT COUNT(*) AS total_commissions,
              SUM(CASE WHEN status IN ('queued', 'in_progress', 'review') THEN 1 ELSE 0 END) AS active_queue,
              COALESCE(SUM(CASE WHEN status = 'completed' THEN artist_net ELSE 0 END), 0) AS commission_earnings
       FROM commissions
       WHERE artist_id = ?`,
      [artistId]
    );

    const [[artCount]] = await pool.execute(
      'SELECT COUNT(*) AS total_artworks, COALESCE(SUM(sales_count), 0) AS total_units_sold FROM artworks WHERE artist_id = ?',
      [artistId]
    );

    const [rates] = await pool.execute(
      'SELECT * FROM commission_rates WHERE artist_id = ? ORDER BY base_price ASC',
      [artistId]
    );

    const [withdrawals] = await pool.execute(
      'SELECT * FROM withdrawals WHERE artist_id = ? ORDER BY created_at DESC',
      [artistId]
    );

    const [artworkSales] = await pool.execute(
      `SELECT oi.id, o.order_number AS ref_code, a.title, 'artwork' AS source_type,
              oi.price AS gross_amount, oi.fee_amount AS admin_fee, oi.artist_net,
              o.status, o.updated_at AS paid_at
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id
       INNER JOIN artworks a ON a.id = oi.artwork_id
       WHERE oi.artist_id = ? AND o.status IN ('paid', 'completed')
       ORDER BY o.updated_at DESC`,
      [artistId]
    );

    const [commissionSales] = await pool.execute(
      `SELECT c.id, CONCAT('COMM-', c.id) AS ref_code, c.title, 'commission' AS source_type,
              c.total_amount AS gross_amount, c.fee_amount AS admin_fee, c.artist_net,
              c.status, c.updated_at AS paid_at
       FROM commissions c
       WHERE c.artist_id = ? AND c.status = 'completed'
       ORDER BY c.updated_at DESC`,
      [artistId]
    );

    const sales_history = [...artworkSales, ...commissionSales].sort(
      (a, b) => new Date(b.paid_at) - new Date(a.paid_at)
    );

    const totalArtistRevenue = Number(orderStats.artwork_earnings || 0) + Number(commStats.commission_earnings || 0);

    res.json({
      success: true,
      data: {
        wallet_balance: Number(req.user.wallet_balance || 0),
        commission_open: Boolean(req.user.commission_open),
        max_queue: Number(req.user.max_queue || 5),
        commission_starting_price: Number(req.user.commission_starting_price || 500),
        turnaround_days: Number(req.user.turnaround_days || 7),
        total_orders: Number(orderStats.total_orders || 0),
        total_units_sold: Number(artCount.total_units_sold || 0),
        total_artworks: Number(artCount.total_artworks || 0),
        active_queue: Number(commStats.active_queue || 0),
        total_commissions: Number(commStats.total_commissions || 0),
        total_earnings: totalArtistRevenue,
        total_artist_revenue: totalArtistRevenue,
        sales_history,
        rates,
        withdrawals,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const updateCommissionSettings = async (req, res, next) => {
  try {
    const { commission_open, max_queue, commission_starting_price, turnaround_days } = req.body;
    const openingCommission =
      commission_open === true || commission_open === 'true' || commission_open === 1 || commission_open === '1';

    let resolvedMaxQueue = max_queue !== undefined ? Math.max(1, Number(max_queue)) : null;
    if (openingCommission && resolvedMaxQueue === null && Number(req.user.max_queue || 0) <= 0) {
      resolvedMaxQueue = 5;
    }

    await pool.execute(
      `UPDATE users
       SET commission_open = COALESCE(?, commission_open),
           max_queue = COALESCE(?, max_queue),
           commission_starting_price = COALESCE(?, commission_starting_price),
           turnaround_days = COALESCE(?, turnaround_days)
       WHERE id = ?`,
      [
        commission_open !== undefined ? (openingCommission ? 1 : 0) : null,
        resolvedMaxQueue,
        commission_starting_price !== undefined ? Math.max(0, Number(commission_starting_price)) : null,
        turnaround_days !== undefined ? Math.max(1, Number(turnaround_days)) : null,
        req.user.id,
      ]
    );

    const [[updated]] = await pool.execute(
      'SELECT commission_open, max_queue FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );

    res.json({
      success: true,
      message: 'บันทึกการตั้งค่ารับงานเรียบร้อยแล้ว',
      data: {
        commission_open: Boolean(updated?.commission_open),
        max_queue: Number(updated?.max_queue || 0),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const createCommissionRate = async (req, res, next) => {
  try {
    const { title, size_label, base_price, description = '' } = req.body;
    if (!title || !size_label || base_price === undefined) {
      return res.status(400).json({ success: false, message: 'กรุณากรอกชื่อแพ็กเกจ ขนาด และราคา' });
    }

    const [result] = await pool.execute(
      `INSERT INTO commission_rates (artist_id, title, size_label, base_price, description)
       VALUES (?, ?, ?, ?, ?)`,
      [req.user.id, title.trim(), size_label.trim(), Number(base_price), description.trim()]
    );

    const [rows] = await pool.execute('SELECT * FROM commission_rates WHERE id = ? LIMIT 1', [
      result.insertId,
    ]);
    res.status(201).json({ success: true, message: 'เพิ่มอัตราค่าบริการเรียบร้อยแล้ว', data: rows[0] });
  } catch (err) {
    next(err);
  }
};

export const deleteCommissionRate = async (req, res, next) => {
  try {
    await pool.execute('DELETE FROM commission_rates WHERE id = ? AND artist_id = ?', [
      req.params.id,
      req.user.id,
    ]);
    res.json({ success: true, message: 'ลบอัตราค่าบริการเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};

export const requestWithdrawal = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { amount, bank_name, account_number, account_name } = req.body;
    const withdrawAmount = Number(amount);

    if (!withdrawAmount || withdrawAmount < 100 || !bank_name || !account_number || !account_name) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกข้อมูลบัญชีธนาคารและยอดถอนขั้นต่ำ 100 บาท',
      });
    }

    await conn.beginTransaction();
    const [[userRow]] = await conn.execute('SELECT wallet_balance FROM users WHERE id = ? FOR UPDATE', [
      req.user.id,
    ]);

    if (Number(userRow.wallet_balance) < withdrawAmount) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'ยอดเงินคงเหลือไม่เพียงพอ' });
    }

    await conn.execute('UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ?', [
      withdrawAmount,
      req.user.id,
    ]);

    const [result] = await conn.execute(
      `INSERT INTO withdrawals (artist_id, amount, bank_name, account_number, account_name, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [req.user.id, withdrawAmount, bank_name.trim(), account_number.trim(), account_name.trim()]
    );

    await conn.commit();
    res.status(201).json({
      success: true,
      message: 'ส่งคำขอถอนเงินเรียบร้อยแล้ว รอแอดมินตรวจสอบ',
      data: { id: result.insertId },
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};
