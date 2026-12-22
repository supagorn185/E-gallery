import pool from '../config/db.js';

export const getPlatformFeeRate = async () => {
  const [rows] = await pool.execute(
    "SELECT setting_value FROM platform_settings WHERE setting_key = 'platform_fee_rate' LIMIT 1"
  );
  const parsed = Number(rows[0]?.setting_value);
  return Number.isFinite(parsed) && parsed >= 0 && parsed < 1 ? parsed : 0.05;
};

export const getShowAdminInArtists = async () => {
  const [rows] = await pool.execute(
    "SELECT setting_value FROM platform_settings WHERE setting_key = 'show_admin_in_artists' LIMIT 1"
  );
  return rows[0]?.setting_value !== 'false';
};

export const getPublicSettings = async (_req, res, next) => {
  try {
    const [settingsRows] = await pool.query('SELECT setting_key, setting_value FROM platform_settings');
    const settings = Object.fromEntries(settingsRows.map((r) => [r.setting_key, r.setting_value]));
    const showAdminInArtists = settings.show_admin_in_artists !== 'false';

    const [categories] = await pool.query(
      'SELECT id, slug, name, name_en, sort_order FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    );

    const [banners] = await pool.query(
      'SELECT id, title, subtitle, image_url, link_url, sort_order FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    );

    const [[artRow]] = await pool.query("SELECT COUNT(*) AS total FROM artworks WHERE status = 'published'");
    const [[artistRow]] = await pool.query(
      `SELECT COUNT(*) AS total FROM users WHERE ${
        showAdminInArtists ? "role IN ('artist', 'admin')" : "role = 'artist'"
      } AND is_active = 1 AND is_banned = 0`
    );
    const [[completedRow]] = await pool.query(
      `SELECT (
         (SELECT COUNT(*) FROM orders WHERE status IN ('paid', 'completed')) +
         (SELECT COUNT(*) FROM commissions WHERE status = 'completed')
       ) AS total`
    );
    const [[customerRow]] = await pool.query(
      "SELECT COUNT(*) AS total FROM users WHERE role = 'customer' AND is_active = 1 AND is_banned = 0"
    );

    res.json({
      success: true,
      data: {
        fee_rate: Number(settings.platform_fee_rate ?? 0.05),
        terms_of_service: settings.terms_of_service || '',
        show_admin_in_artists: showAdminInArtists,
        categories,
        banners,
        stats: {
          artworks: Number(artRow.total || 0),
          artists: Number(artistRow.total || 0),
          completed_orders: Number(completedRow.total || 0),
          customers: Number(customerRow.total || 0),
        },
      },
    });
  } catch (err) {
    next(err);
  }
};

export const subscribeNewsletter = async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ success: false, message: 'กรุณากรอกอีเมลให้ถูกต้อง' });
    }
    await pool.query(
      `CREATE TABLE IF NOT EXISTS newsletter_subscribers (
         id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
         email VARCHAR(255) NOT NULL UNIQUE,
         created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
    );
    await pool.execute('INSERT IGNORE INTO newsletter_subscribers (email) VALUES (?)', [email]);
    res.json({ success: true, message: 'บันทึกการติดตามข่าวสารเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};
