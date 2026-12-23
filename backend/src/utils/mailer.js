import nodemailer from 'nodemailer';
import pool from '../config/db.js';

const escapeHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const getAdminRecipients = async () => {
  try {
    const [rows] = await pool.query(
      "SELECT email FROM users WHERE role = 'admin' AND is_active = 1 AND is_banned = 0 AND email IS NOT NULL"
    );
    const list = rows
      .map((r) => String(r.email || '').trim().toLowerCase())
      .filter((e) => e && e.includes('@') && !e.endsWith('.test'));

    const fallback = String(process.env.ADMIN_CONTACT_EMAIL || 'bbom0903@gmail.com')
      .trim()
      .toLowerCase();
    if (fallback && !list.includes(fallback)) {
      list.push(fallback);
    }
    return list;
  } catch {
    return [process.env.ADMIN_CONTACT_EMAIL || 'bbom0903@gmail.com'];
  }
};

const getPrimaryFrontendUrl = () => {
  const raw = String(process.env.FRONTEND_URL || 'https://e-gallery-one.vercel.app')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');
  return raw || 'https://e-gallery-one.vercel.app';
};

export const sendAdminEmail = async ({ subject, html }) => {
  const recipients = await getAdminRecipients();
  if (recipients.length === 0) return { sent: false, reason: 'no_recipients' };

  const fromEmail =
    process.env.MAIL_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    process.env.GMAIL_USER?.trim() ||
    'bbom0903@gmail.com';

  // 1) SMTP / Gmail App Password
  const smtpPass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const smtpUser = (
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    (smtpPass ? 'bbom0903@gmail.com' : '')
  ).trim();

  if (smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth: { user: smtpUser, pass: smtpPass },
    });
    await transporter.sendMail({
      from: process.env.MAIL_FROM?.trim() || `"E-gallery" <${smtpUser}>`,
      to: recipients.join(', '),
      subject,
      html,
    });
    return { sent: true, provider: 'smtp', recipients };
  }

  // 2) Brevo HTTP API fallback
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': brevoKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'E-gallery', email: fromEmail },
        to: recipients.map((email) => ({ email })),
        subject,
        htmlContent: html,
      }),
    });
    if (!res.ok) {
      throw new Error(`Brevo error ${res.status}`);
    }
    return { sent: true, provider: 'brevo', recipients };
  }

  // 3) Resend HTTP API fallback
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM?.trim() || 'E-gallery <onboarding@resend.dev>',
        to: recipients,
        subject,
        html,
      }),
    });
    if (!res.ok) {
      throw new Error(`Resend error ${res.status}`);
    }
    return { sent: true, provider: 'resend', recipients };
  }

  return { sent: false, reason: 'mail_not_configured' };
};

export const notifyAdminNewOrder = async ({
  orderNumber,
  customerName,
  customerEmail,
  items,
  totalAmount,
}) => {
  try {
    const adminUrl = `${getPrimaryFrontendUrl()}/admin?tab=finance`;
    const itemsList = (items || [])
      .map((i) => `<li>${escapeHtml(i.title)} — ฿${Number(i.price || 0).toLocaleString()}</li>`)
      .join('');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
        <h2 style="color:#6d28d9;margin-top:0;">แจ้งเตือนคำสั่งซื้อใหม่ — E-gallery</h2>
        <p>มีคำสั่งซื้อใหม่เข้ามาในระบบ กรุณารอตรวจสอบสลิปการโอนเงินจากลูกค้า:</p>
        <div style="background:#faf9f7;border:1px solid #e7e5e4;border-radius:8px;padding:14px;margin:14px 0;">
          <p style="margin:4px 0;"><strong>เลขที่คำสั่งซื้อ:</strong> ${escapeHtml(orderNumber)}</p>
          <p style="margin:4px 0;"><strong>ผู้สั่งซื้อ:</strong> ${escapeHtml(customerName)} (${escapeHtml(customerEmail)})</p>
          <p style="margin:4px 0;"><strong>ยอดชำระทั้งหมด:</strong> ฿${Number(totalAmount || 0).toLocaleString()}</p>
          <p style="margin:8px 0 4px;"><strong>รายการผลงาน:</strong></p>
          <ul style="margin:0;padding-left:20px;">${itemsList}</ul>
        </div>
        <p><a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:10px 18px;background:#6d28d9;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;">เปิดหน้าตรวจสอบสลิป (Admin)</a></p>
      </div>
    `;

    return await sendAdminEmail({
      subject: `[E-gallery] มีคำสั่งซื้อใหม่ ${orderNumber} (฿${Number(totalAmount || 0).toLocaleString()})`,
      html,
    });
  } catch (err) {
    console.warn('Admin new-order email notification error:', err.message);
    return { sent: false, reason: err.message };
  }
};

export const notifyAdminSlipUploaded = async ({
  targetType,
  refCode,
  payerName,
  payerEmail,
  amount,
  paymentMethod,
  note,
}) => {
  try {
    const adminUrl = `${getPrimaryFrontendUrl()}/admin?tab=finance`;
    const typeLabel = targetType === 'commission' ? 'จ้างวาดภาพ (Commission)' : 'สั่งซื้อผลงาน (Order)';

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
        <h2 style="color:#6d28d9;margin-top:0;">แจ้งเตือน: ลูกค้าแนบสลิปรอ Admin ตรวจสอบ</h2>
        <p>มีรายการแนบสลิปการโอนเงินใหม่ กรุณาตรวจสอบสลิปก่อนกดอนุมัติ:</p>
        <div style="background:#faf9f7;border:1px solid #e7e5e4;border-radius:8px;padding:14px;margin:14px 0;">
          <p style="margin:4px 0;"><strong>ประเภท:</strong> ${escapeHtml(typeLabel)}</p>
          <p style="margin:4px 0;"><strong>รหัสรายการ:</strong> ${escapeHtml(refCode)}</p>
          <p style="margin:4px 0;"><strong>ผู้ชำระเงิน:</strong> ${escapeHtml(payerName)} (${escapeHtml(payerEmail)})</p>
          <p style="margin:4px 0;"><strong>ยอดเงิน:</strong> ฿${Number(amount || 0).toLocaleString()}</p>
          <p style="margin:4px 0;"><strong>ช่องทาง:</strong> ${escapeHtml(paymentMethod)}</p>
          ${note ? `<p style="margin:4px 0;"><strong>หมายเหตุ:</strong> ${escapeHtml(note)}</p>` : ''}
        </div>
        <p><a href="${escapeHtml(adminUrl)}" style="display:inline-block;padding:10px 18px;background:#6d28d9;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;">ตรวจสอบสลิปและอนุมัติใน Admin Panel</a></p>
      </div>
    `;

    return await sendAdminEmail({
      subject: `[E-gallery] รอตรวจสอบสลิป ${refCode} (฿${Number(amount || 0).toLocaleString()})`,
      html,
    });
  } catch (err) {
    console.warn('Admin slip email notification error:', err.message);
    return { sent: false, reason: err.message };
  }
};
