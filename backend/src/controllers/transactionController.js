import pool from '../config/db.js';
import { ROLES } from '../middleware/authMiddleware.js';

export const listTransactions = async (req, res, next) => {
  try {
    const isAdmin = req.user.role === ROLES.ADMIN;
    const sql = isAdmin
      ? `SELECT t.*, u.display_name AS user_name, u.email AS user_email,
                o.order_number, c.title AS commission_title
         FROM transactions t
         INNER JOIN users u ON u.id = t.user_id
         LEFT JOIN orders o ON o.id = t.order_id
         LEFT JOIN commissions c ON c.id = t.commission_id
         ORDER BY t.created_at DESC`
      : `SELECT t.*, o.order_number, c.title AS commission_title
         FROM transactions t
         LEFT JOIN orders o ON o.id = t.order_id
         LEFT JOIN commissions c ON c.id = t.commission_id
         WHERE t.user_id = ?
         ORDER BY t.created_at DESC`;

    const [rows] = await pool.execute(sql, isAdmin ? [] : [req.user.id]);
    res.json({ success: true, data: rows });
  } catch (err) {
    next(err);
  }
};

export const verifyTransaction = async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { status, note = null } = req.body;
    if (!['verified', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'สถานะต้องเป็น verified หรือ rejected' });
    }

    await conn.beginTransaction();

    const [rows] = await conn.execute('SELECT * FROM transactions WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'ไม่พบรายการธุรกรรม' });
    }

    const tx = rows[0];
    await conn.execute(
      `UPDATE transactions
       SET status = ?, verified_by = ?, verified_at = NOW(), note = COALESCE(?, note)
       WHERE id = ?`,
      [status, req.user.id, note, req.params.id]
    );

    if (tx.order_id) {
      if (status === 'verified' && tx.status !== 'verified') {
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
      } else if (status === 'rejected' && tx.status !== 'rejected') {
        await conn.execute("UPDATE orders SET status = 'cancelled' WHERE id = ?", [tx.order_id]);

        const [orderItems] = await conn.execute(
          'SELECT artwork_id FROM order_items WHERE order_id = ?',
          [tx.order_id]
        );
        for (const item of orderItems) {
          await conn.execute(
            'UPDATE artworks SET stock = stock + 1 WHERE id = ? AND stock IS NOT NULL',
            [item.artwork_id]
          );
        }
      }
    }

    await conn.commit();

    const [updated] = await pool.execute('SELECT * FROM transactions WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    res.json({ success: true, message: `อัปเดตธุรกรรมเป็น ${status} แล้ว`, data: updated[0] });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};
