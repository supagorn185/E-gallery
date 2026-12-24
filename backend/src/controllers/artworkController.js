import pool from '../config/db.js';
import { ROLES } from '../middleware/authMiddleware.js';
import { persistUploadedFile, sendProtectedDownload } from '../utils/fileStorage.js';

export const MIN_ARTWORK_PRICE = 50;

export const ARTWORK_SALES_COUNT_SQL = `(SELECT COUNT(*)
   FROM order_items oi
   INNER JOIN orders o ON o.id = oi.order_id
   WHERE oi.artwork_id = a.id
     AND (
       o.status IN ('paid', 'completed')
       OR EXISTS (
         SELECT 1 FROM transactions t
         WHERE t.order_id = o.id AND t.type = 'order_payment' AND t.status = 'verified'
       )
     ))`;

export const listArtworks = async (req, res, next) => {
  try {
    const {
      category,
      license_type,
      search,
      sort = 'newest',
      page = 1,
      limit = 12,
      artist_id,
      include_all,
    } = req.query;
    const safeLimit = Math.min(Math.max(Number(limit) || 12, 1), 50);
    const safePage = Math.max(Number(page) || 1, 1);
    const offset = (safePage - 1) * safeLimit;

    const conditions = [];
    const params = [];

    if (!include_all) {
      conditions.push("a.status = 'published'");
      conditions.push('u.is_active = 1 AND u.is_banned = 0');
      conditions.push('CHAR_LENGTH(TRIM(a.title)) >= 3');
      conditions.push('a.price > 0');
    }

    if (category && category !== 'all') {
      conditions.push('a.category = ?');
      params.push(category);
    }

    if (license_type && ['personal', 'commercial'].includes(license_type)) {
      conditions.push('a.license_type = ?');
      params.push(license_type);
    }

    if (artist_id) {
      conditions.push('a.artist_id = ?');
      params.push(Number(artist_id));
    }

    if (search && search.trim()) {
      conditions.push('(a.title LIKE ? OR a.description LIKE ? OR u.display_name LIKE ? OR u.username LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    const sortMap = {
      popular: 'sales_count DESC, a.created_at DESC',
      sales_desc: 'sales_count DESC, a.created_at DESC',
      newest: 'a.created_at DESC, a.id DESC',
      price_asc: 'a.price ASC, a.created_at DESC',
      price_desc: 'a.price DESC, a.created_at DESC',
      rating: 'a.rating DESC, a.created_at DESC',
    };
    const orderBy = sortMap[sort] || sortMap.popular;
    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await pool.query(
      `SELECT a.id, a.artist_id, a.category_id, a.category, a.title, a.description, a.badge,
              a.price, a.stock, a.preview_url, a.license_type, a.rating, a.review_count,
              ${ARTWORK_SALES_COUNT_SQL} AS sales_count,
              a.status, a.created_at,
              u.username AS artist_username, u.display_name AS artist_name,
              u.avatar_url AS artist_avatar, u.is_verified AS artist_verified, u.role AS artist_role
       FROM artworks a
       INNER JOIN users u ON u.id = a.artist_id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT ? OFFSET ?`,
      [...params, safeLimit, offset]
    );

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM artworks a
       INNER JOIN users u ON u.id = a.artist_id
       ${whereClause}`,
      params
    );

    res.json({
      success: true,
      data: rows,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    });
  } catch (err) {
    next(err);
  }
};

export const getArtworkById = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT a.id, a.artist_id, a.category_id, a.category, a.title, a.description, a.badge,
              a.price, a.stock, a.preview_url, a.license_type, a.rating, a.review_count,
              ${ARTWORK_SALES_COUNT_SQL} AS sales_count,
              a.status, a.created_at,
              u.username AS artist_username, u.display_name AS artist_name,
              u.avatar_url AS artist_avatar, u.is_verified AS artist_verified, u.role AS artist_role,
              u.commission_open, u.commission_starting_price
       FROM artworks a
       INNER JOIN users u ON u.id = a.artist_id
       WHERE a.id = ?
       LIMIT 1`,
      [req.params.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบผลงาน' });
    }

    res.json({ success: true, data: rows[0] });
  } catch (err) {
    next(err);
  }
};

export const createArtwork = async (req, res, next) => {
  try {
    const {
      title,
      description = '',
      category = 'anime',
      badge = 'new',
      price,
      stock = 1,
      license_type = 'personal',
      status = 'published',
    } = req.body;

    const cleanTitle = String(title || '').trim();
    if (cleanTitle.length < 3) {
      return res.status(400).json({
        success: false,
        message: 'ชื่อผลงานต้องมีความยาวอย่างน้อย 3 ตัวอักษร',
      });
    }

    const parsedPrice = Number(price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < MIN_ARTWORK_PRICE) {
      return res.status(400).json({
        success: false,
        message: `ราคาผลงานต้องมากกว่า 0 และไม่ต่ำกว่า ฿${MIN_ARTWORK_PRICE}`,
      });
    }

    const parsedStock =
      stock === '' || stock === null || stock === undefined ? 1 : Math.max(0, Math.floor(Number(stock)));

    const previewFile = req.files?.preview?.[0];
    const highResFile = req.files?.artwork_file?.[0];

    const rawPreviewUrl = previewFile
      ? `/uploads/artworks/${previewFile.filename}`
      : String(req.body.preview_url || '').trim();

    if (status === 'published' && !rawPreviewUrl) {
      return res.status(400).json({
        success: false,
        message: 'กรุณาอัปโหลดรูปภาพตัวอย่างผลงานก่อนเผยแพร่',
      });
    }

    if (previewFile) {
      await persistUploadedFile(`artworks/${previewFile.filename}`, previewFile);
    }
    if (highResFile) {
      await persistUploadedFile(`files/${highResFile.filename}`, highResFile);
    }

    const preview_url = rawPreviewUrl;
    const file_url = highResFile
      ? `files/${highResFile.filename}`
      : req.body.file_url || (previewFile ? `artworks/${previewFile.filename}` : '');

    const [catRows] = await pool.execute('SELECT id FROM categories WHERE slug = ? LIMIT 1', [
      category,
    ]);
    const category_id = catRows[0]?.id || null;

    const [result] = await pool.execute(
      `INSERT INTO artworks
        (artist_id, category_id, category, title, description, badge, price, stock, preview_url, file_url, license_type, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        category_id,
        category,
        cleanTitle,
        description,
        badge,
        parsedPrice,
        Number.isFinite(parsedStock) ? parsedStock : 1,
        preview_url,
        file_url,
        license_type,
        status,
      ]
    );

    const [created] = await pool.execute('SELECT * FROM artworks WHERE id = ? LIMIT 1', [
      result.insertId,
    ]);

    res.status(201).json({
      success: true,
      message: 'เพิ่มผลงานเรียบร้อยแล้ว',
      data: created[0],
    });
  } catch (err) {
    next(err);
  }
};

export const updateArtwork = async (req, res, next) => {
  try {
    const [existing] = await pool.execute('SELECT * FROM artworks WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบผลงาน' });
    }

    const artwork = existing[0];
    if (req.user.role !== ROLES.ADMIN && artwork.artist_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์แก้ไขผลงานนี้' });
    }

    const updates = [];
    const values = [];
    const allowedFields = ['title', 'description', 'category', 'badge', 'price', 'license_type', 'status'];

    if (req.body.title !== undefined) {
      const cleanTitle = String(req.body.title || '').trim();
      if (cleanTitle.length < 3) {
        return res.status(400).json({
          success: false,
          message: 'ชื่อผลงานต้องมีความยาวอย่างน้อย 3 ตัวอักษร',
        });
      }
      req.body.title = cleanTitle;
    }

    if (req.body.price !== undefined) {
      const parsedPrice = Number(req.body.price);
      if (!Number.isFinite(parsedPrice) || parsedPrice < MIN_ARTWORK_PRICE) {
        return res.status(400).json({
          success: false,
          message: `ราคาผลงานต้องมากกว่า 0 และไม่ต่ำกว่า ฿${MIN_ARTWORK_PRICE}`,
        });
      }
    }

    const targetStatus = req.body.status !== undefined ? req.body.status : artwork.status;
    if (targetStatus === 'published' && !req.files?.preview?.[0] && !artwork.preview_url) {
      return res.status(400).json({
        success: false,
        message: 'กรุณาอัปโหลดรูปภาพตัวอย่างผลงานก่อนเผยแพร่',
      });
    }

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(field === 'price' ? Number(req.body[field]) : req.body[field]);
      }
    }

    if (req.body.stock !== undefined) {
      const rawStock = req.body.stock;
      const parsedStock =
        rawStock === '' || rawStock === null ? null : Math.max(0, Math.floor(Number(rawStock)));
      updates.push('stock = ?');
      values.push(Number.isFinite(parsedStock) ? parsedStock : null);
    }

    if (req.body.category) {
      const [catRows] = await pool.execute('SELECT id FROM categories WHERE slug = ? LIMIT 1', [
        req.body.category,
      ]);
      updates.push('category_id = ?');
      values.push(catRows[0]?.id || null);
    }

    if (req.files?.preview?.[0]) {
      await persistUploadedFile(`artworks/${req.files.preview[0].filename}`, req.files.preview[0]);
      updates.push('preview_url = ?');
      values.push(`/uploads/artworks/${req.files.preview[0].filename}`);
    }
    if (req.files?.artwork_file?.[0]) {
      await persistUploadedFile(`files/${req.files.artwork_file[0].filename}`, req.files.artwork_file[0]);
      updates.push('file_url = ?');
      values.push(`files/${req.files.artwork_file[0].filename}`);
    }

    if (updates.length === 0) {
      return res.status(400).json({ success: false, message: 'ไม่มีข้อมูลที่จะอัปเดต' });
    }

    values.push(req.params.id);
    await pool.execute(`UPDATE artworks SET ${updates.join(', ')} WHERE id = ?`, values);

    const [updated] = await pool.execute('SELECT * FROM artworks WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    res.json({ success: true, message: 'อัปเดตผลงานเรียบร้อยแล้ว', data: updated[0] });
  } catch (err) {
    next(err);
  }
};

export const deleteArtwork = async (req, res, next) => {
  try {
    const [existing] = await pool.execute('SELECT artist_id FROM artworks WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบผลงาน' });
    }
    if (req.user.role !== ROLES.ADMIN && existing[0].artist_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์ลบผลงานนี้' });
    }

    await pool.execute('DELETE FROM artworks WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'ลบผลงานเรียบร้อยแล้ว' });
  } catch (err) {
    next(err);
  }
};

export const downloadArtwork = async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT * FROM artworks WHERE id = ? LIMIT 1', [
      req.params.id,
    ]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'ไม่พบผลงาน' });
    }

    const artwork = rows[0];
    const isOwnerOrAdmin =
      req.user.role === ROLES.ADMIN || artwork.artist_id === req.user.id;

    if (!isOwnerOrAdmin) {
      const [paidOrders] = await pool.execute(
        `SELECT o.id
         FROM orders o
         INNER JOIN order_items oi ON oi.order_id = o.id
         WHERE o.customer_id = ? AND oi.artwork_id = ? AND o.status IN ('paid', 'completed')
         LIMIT 1`,
        [req.user.id, artwork.id]
      );
      if (paidOrders.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'กรุณารอผู้ดูแลระบบอนุมัติการชำระเงินก่อนดาวน์โหลดผลงาน',
        });
      }
    }

    const safeBaseName = artwork.title.replace(/[^\w\u0E00-\u0E7F-]+/g, '_') || `artwork-${artwork.id}`;
    return await sendProtectedDownload(res, artwork.file_url, safeBaseName, 'ไม่พบไฟล์ผลงานต้นฉบับ');
  } catch (err) {
    next(err);
  }
};
