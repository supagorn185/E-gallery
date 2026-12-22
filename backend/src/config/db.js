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
    connection.release();
    console.log('MySQL connected successfully');
  } catch (err) {
    const detail = err.message || err.code || (Array.isArray(err.errors) ? err.errors.map((e) => e.message || e.code).join(', ') : 'Unknown error');
    console.error(`MySQL connection failed: ${detail}`);
    process.exit(1);
  }
};

export default pool;
