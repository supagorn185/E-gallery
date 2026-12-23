import nodemailer from 'nodemailer';
import pool from '../config/db.js';

const escapeHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const getMailSettings = async () => {
  try {
    const [rows] = await pool.query(
      "SELECT setting_key, setting_value FROM platform_settings WHERE setting_key IN ('admin_notify_email', 'admin_mail_webhook_url', 'resend_api_key', 'brevo_api_key')"
    );
    return Object.fromEntries(rows.map((r) => [r.setting_key, r.setting_value]));
  } catch {
    return {};
  }
};

export const getAdminRecipients = async (settingsMap = null) => {
  try {
    const settings = settingsMap || (await getMailSettings());
    const customEmail = String(settings.admin_notify_email || '').trim().toLowerCase();
    const list = [];

    if (customEmail && customEmail.includes('@')) {
      list.push(customEmail);
    }

    const [rows] = await pool.query(
      "SELECT email FROM users WHERE role = 'admin' AND is_active = 1 AND is_banned = 0 AND email IS NOT NULL"
    );
    for (const r of rows) {
      const e = String(r.email || '').trim().toLowerCase();
      if (e && e.includes('@') && !e.endsWith('.test') && !list.includes(e)) {
        list.push(e);
      }
    }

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

export const getEmailConfigSummary = async () => {
  const settings = await getMailSettings();
  const recipients = await getAdminRecipients(settings);

  const webhookUrl = String(process.env.MAIL_WEBHOOK_URL || settings.admin_mail_webhook_url || '').trim();
  const resendKey = String(process.env.RESEND_API_KEY || settings.resend_api_key || '').trim();
  const brevoKey = String(process.env.BREVO_API_KEY || settings.brevo_api_key || '').trim();
  const smtpPass = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();

  let provider = null;
  if (webhookUrl) provider = 'webhook';
  else if (resendKey) provider = 'resend';
  else if (brevoKey) provider = 'brevo';
  else if (smtpPass) provider = 'smtp';

  return {
    configured: Boolean(provider),
    provider,
    recipients,
    admin_notify_email: settings.admin_notify_email || recipients[0] || 'bbom0903@gmail.com',
    admin_mail_webhook_url: webhookUrl,
    has_resend_key: Boolean(resendKey),
    has_brevo_key: Boolean(brevoKey),
  };
};

const DEFAULT_FRONTEND_URL = 'https://e-gallery-one.vercel.app';

export const getPrimaryFrontendUrl = () => {
  const candidates = [
    process.env.PUBLIC_FRONTEND_URL || '',
    ...String(process.env.FRONTEND_URL || '').split(','),
  ]
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter((u) => /^https?:\/\//i.test(u));

  const publicHttps = candidates.find((u) => /^https:\/\//i.test(u) && !u.includes('localhost'));
  return publicHttps || candidates[0] || DEFAULT_FRONTEND_URL;
};

export const sendAdminEmail = async ({ subject, html, text = '' }) => {
  const settings = await getMailSettings();
  const recipients = await getAdminRecipients(settings);
  if (recipients.length === 0) return { sent: false, reason: 'no_recipients' };

  const fromEmail =
    process.env.MAIL_FROM?.trim() ||
    process.env.SMTP_USER?.trim() ||
    process.env.GMAIL_USER?.trim() ||
    'bbom0903@gmail.com';

  // 1) Port-443 Google Apps Script / Custom HTTPS Webhook (works reliably on Render Free)
  const webhookUrl = String(process.env.MAIL_WEBHOOK_URL || settings.admin_mail_webhook_url || '').trim();
  if (webhookUrl) {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: recipients.join(', '),
        subject,
        html,
        text: text || subject,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Webhook error ${res.status}: ${errBody.slice(0, 120)}`);
    }
    return { sent: true, provider: 'webhook', recipients };
  }

  // 2) Port-443 Resend HTTP API
  const resendKey = String(process.env.RESEND_API_KEY || settings.resend_api_key || '').trim();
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
      const errBody = await res.text().catch(() => '');
      throw new Error(`Resend error ${res.status}: ${errBody.slice(0, 150)}`);
    }
    return { sent: true, provider: 'resend', recipients };
  }

  // 3) Port-443 Brevo HTTP API
  const brevoKey = String(process.env.BREVO_API_KEY || settings.brevo_api_key || '').trim();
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
      const errBody = await res.text().catch(() => '');
      throw new Error(`Brevo error ${res.status}: ${errBody.slice(0, 150)}`);
    }
    return { sent: true, provider: 'brevo', recipients };
  }

  // 4) SMTP / Gmail App Password (note: Render Free blocks ports 25/465/587; works on local/paid hosts)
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
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
    });
    await transporter.sendMail({
      from: process.env.MAIL_FROM?.trim() || `"E-gallery" <${smtpUser}>`,
      to: recipients.join(', '),
      subject,
      html,
    });
    return { sent: true, provider: 'smtp', recipients };
  }

  return { sent: false, reason: 'mail_not_configured', recipients };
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
