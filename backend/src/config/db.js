import mysql from 'mysql2/promise';
import dotenv from 'dotenv';

dotenv.config();

const host = process.env.DB_HOST || 'localhost';
const useSsl =
  process.env.DB_SSL === 'true' ||
  host.includes('tidbcloud.com');

const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT) || 3306,
  database: process.env.DB_NAME || 'egallery',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD ?? '',
  ...(useSsl
    ? {
        ssl: {
          minVersion: 'TLSv1.2',
          rejectUnauthorized: true,
        },
      }
    : {}),
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  timezone: '+07:00',
});

export const testConnection = async () => {
  try {
    const connection = await pool.getConnection();
    await connection.ping();
    // Ensure artworks.stock column exists (default 1 = unique artwork; 0 = sold out after purchase)
    try {
      const [cols] = await connection.query("SHOW COLUMNS FROM artworks LIKE 'stock'");
      if (cols.length === 0) {
        await connection.query('ALTER TABLE artworks ADD COLUMN stock INT NULL DEFAULT 1 AFTER price');
      } else {
        await connection.query('ALTER TABLE artworks MODIFY COLUMN stock INT NULL DEFAULT 1');
      }

      const [migRows] = await connection.query(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'migration_artwork_stock_v1' LIMIT 1"
      );
      if (migRows.length === 0) {
        await connection.query(`
          UPDATE artworks a
          SET a.stock = CASE
            WHEN EXISTS (
              SELECT 1
              FROM order_items oi
              INNER JOIN orders o ON o.id = oi.order_id
              WHERE oi.artwork_id = a.id
                AND o.status IN ('pending', 'payment_uploaded', 'paid', 'completed')
            ) THEN 0
            ELSE 1
          END
          WHERE a.stock IS NULL
        `);
        await connection.query(
          "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('migration_artwork_stock_v1', 'done') ON DUPLICATE KEY UPDATE setting_value = 'done'"
        );
      }
    } catch (migErr) {
      console.warn('Stock column check skipped:', migErr.message);
    }

    // Ensure orders with verified payment and artwork sales_count stay synchronized
    try {
      await connection.query(`
        UPDATE orders o
        INNER JOIN transactions t ON t.order_id = o.id AND t.type = 'order_payment'
        SET o.status = 'completed'
        WHERE t.status = 'verified' AND o.status IN ('pending', 'payment_uploaded')
      `);
      await connection.query(`
        UPDATE artworks a
        SET a.sales_count = (
          SELECT COUNT(*)
          FROM order_items oi
          INNER JOIN orders o ON o.id = oi.order_id
          WHERE oi.artwork_id = a.id AND o.status IN ('paid', 'completed')
        )
      `);
    } catch (syncErr) {
      console.warn('Sales sync skipped:', syncErr.message);
    }

    // One-time cleanup of obvious test artworks, unrealistic seeded counters, and Admin-as-artist flag
    try {
      const [cleanRows] = await connection.query(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'migration_prod_cleanup_v1' LIMIT 1"
      );
      if (cleanRows.length === 0) {
        await connection.query(`
          DELETE FROM artworks
          WHERE (
            CHAR_LENGTH(TRIM(title)) < 3
            OR LOWER(TRIM(title)) IN ('hh', '้้hh', 'god', 'ลูฟี่', 'พสก', 'test', 'demo')
            OR price < 50
          )
          AND id NOT IN (SELECT DISTINCT artwork_id FROM order_items)
        `);
        await connection.query(`
          UPDATE artworks
          SET status = 'archived', stock = 0
          WHERE (
            CHAR_LENGTH(TRIM(title)) < 3
            OR LOWER(TRIM(title)) IN ('hh', '้้hh', 'god', 'ลูฟี่', 'พสก', 'test', 'demo')
            OR price < 50
          )
        `);
        await connection.query('UPDATE artworks SET review_count = 0');
        await connection.query(`
          UPDATE users u
          SET u.total_sales = (
            (SELECT COUNT(*) FROM order_items oi INNER JOIN orders o ON o.id = oi.order_id WHERE oi.artist_id = u.id AND o.status IN ('paid', 'completed')) +
            (SELECT COUNT(*) FROM commissions c WHERE c.artist_id = u.id AND c.status = 'completed')
          )
        `);
        await connection.query("UPDATE users SET commission_open = 0 WHERE role = 'admin'");
        await connection.query(
          "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('migration_prod_cleanup_v1', 'done') ON DUPLICATE KEY UPDATE setting_value = 'done'"
        );
      }
    } catch (cleanErr) {
      console.warn('Prod cleanup migration skipped:', cleanErr.message);
    }
    // Migrate demo @egallery.test addresses to real Gmail accounts (idempotent, one-time)
    try {
      const [emailMigRows] = await connection.query(
        "SELECT setting_value FROM platform_settings WHERE setting_key = 'migration_real_emails_v1' LIMIT 1"
      );
      if (emailMigRows.length === 0) {
        const emailMigrations = [
          ['admin@egallery.test', 'bbom0903@gmail.com', 'admin'],
          ['customer@egallery.test', 'b3064135@gmail.com', 'customer1'],
          ['mikoto@egallery.test', 'kam099019@gmail.com', 'mikoto_art'],
          ['pixeldream@egallery.test', 'sohi3682@gmail.com', 'pixeldream'],
          ['ryuart@egallery.test', 'supagorn377@gmail.com', 'ryuart'],
          ['nekostudio@egallery.test', 'bommbomm223o@gmail.com', 'nekostudio'],
          ['sakura@egallery.test', 'doggun2234@gmail.com', 'sakura_art'],
        ];
        for (const [oldEmail, newEmail, username] of emailMigrations) {
          const [dup] = await connection.query('SELECT id FROM users WHERE email = ? LIMIT 1', [
            newEmail,
          ]);
          if (dup.length === 0) {
            await connection.query(
              'UPDATE users SET email = ? WHERE email = ? OR (username = ? AND email LIKE ?)',
              [newEmail, oldEmail, username, '%@egallery.test']
            );
          }
        }
        await connection.query(
          "INSERT INTO platform_settings (setting_key, setting_value) VALUES ('migration_real_emails_v1', 'done') ON DUPLICATE KEY UPDATE setting_value = 'done'"
        );
      }
    } catch (emailMigErr) {
      console.warn('Email migration skipped:', emailMigErr.message);
    }

    connection.release();
    console.log('MySQL connected successfully');
  } catch (err) {
    const detail = err.message || err.code || (Array.isArray(err.errors) ? err.errors.map((e) => e.message || e.code).join(', ') : 'Unknown error');
    console.error(`MySQL connection failed: ${detail}`);
    process.exit(1);
  }
};

export default pool;
