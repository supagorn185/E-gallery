import nodemailer from 'nodemailer';

const escapeHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const sendPasswordResetOtpEmail = async ({ to, displayName, otp }) => {
  const safeName = escapeHtml(displayName || 'สมาชิก E-gallery');
  const fromEmail = process.env.MAIL_FROM?.trim() || process.env.SMTP_USER?.trim() || process.env.GMAIL_USER?.trim() || 'bbom0903@gmail.com';
  const subject = 'รหัส OTP สำหรับตั้งรหัสผ่านใหม่ - E-gallery';
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
      <h2 style="color:#6d28d9;margin-top:0;">E-gallery</h2>
      <p>สวัสดีคุณ <strong>${safeName}</strong>,</p>
      <p>รหัส OTP สำหรับตั้งรหัสผ่านใหม่ของคุณคือ:</p>
      <div style="font-size:28px;font-weight:bold;letter-spacing:6px;text-align:center;padding:16px;background:#f5f3ff;color:#5b21b6;border-radius:8px;margin:16px 0;">
        ${escapeHtml(otp)}
      </div>
      <p style="font-size:13px;color:#52525b;">รหัสนี้มีอายุ 15 นาที หากคุณไม่ได้เป็นผู้ร้องขอ กรุณาเพิกเฉยอีเมลนี้</p>
    </div>
  `;

  // 1) SMTP / Gmail (supports sending to any email address using Gmail App Password)
  const smtpPass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  const smtpUser = (process.env.SMTP_USER || process.env.GMAIL_USER || (smtpPass ? 'bbom0903@gmail.com' : '')).trim();
  if (smtpUser && smtpPass) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim() || 'smtp.gmail.com',
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    await transporter.sendMail({
      from: process.env.MAIL_FROM?.trim() || `"E-gallery" <${smtpUser}>`,
      to,
      subject,
      html,
    });
    return { provider: 'smtp' };
  }

  // 2) Brevo HTTP API (optional fallback over HTTPS)
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'E-gallery', email: fromEmail },
        to: [{ email: to, name: displayName || to }],
        subject,
        htmlContent: html,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Brevo error ${res.status}: ${errBody}`);
    }
    return { provider: 'brevo' };
  }

  // 3) Resend HTTP API (optional fallback over HTTPS)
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
        to: [to],
        subject,
        html,
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Resend error ${res.status}: ${errBody}`);
    }
    return { provider: 'resend' };
  }

  const err = new Error('ระบบยังไม่ได้ตั้งค่าบัญชีส่งอีเมล (GMAIL_APP_PASSWORD / SMTP_PASS) บนเซิร์ฟเวอร์');
  err.code = 'MAIL_NOT_CONFIGURED';
  throw err;
};
