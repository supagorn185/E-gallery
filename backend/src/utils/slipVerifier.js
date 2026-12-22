import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { Jimp } from 'jimp';
import jsQR from 'jsqr';
import { createWorker } from 'tesseract.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '../..');

const THAI_BANKS = {
  '002': 'ธนาคารกรุงเทพ (BBL)',
  '004': 'ธนาคารกสิกรไทย (KBANK)',
  '006': 'ธนาคารกรุงไทย (KTB)',
  '011': 'ธนาคารทหารไทยธนชาต (TTB)',
  '014': 'ธนาคารไทยพาณิชย์ (SCB)',
  '022': 'ธนาคารซีไอเอ็มบี ไทย (CIMBT)',
  '024': 'ธนาคารยูโอบี (UOB)',
  '025': 'ธนาคารกรุงศรีอยุธยา (BAY)',
  '030': 'ธนาคารออมสิน (GSB)',
  '033': 'ธนาคารอาคารสงเคราะห์ (GHB)',
  '034': 'ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร (BAAC)',
  '067': 'ธนาคารทิสโก้ (TISCO)',
  '069': 'ธนาคารเกียรตินาคินภัทร (KKP)',
  '071': 'ธนาคารไทยเครดิต (TCRB)',
  '073': 'ธนาคารแลนด์ แอนด์ เฮ้าส์ (LHBANK)',
};

const crc16Ccitt = (input) => {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};

const parseTlv = (str) => {
  const tags = {};
  let idx = 0;
  while (idx + 4 <= str.length) {
    const tag = str.slice(idx, idx + 2);
    const len = Number(str.slice(idx + 2, idx + 4));
    if (!Number.isFinite(len) || len < 0 || idx + 4 + len > str.length) {
      return null;
    }
    tags[tag] = str.slice(idx + 4, idx + 4 + len);
    idx += 4 + len;
  }
  return idx === str.length ? tags : null;
};

const scanBitmapWithJsQR = (bitmap) => {
  const data = new Uint8ClampedArray(bitmap.data.buffer, bitmap.data.byteOffset, bitmap.data.byteLength);
  const result = jsQR(data, bitmap.width, bitmap.height, { inversionAttempts: 'attemptBoth' });
  return result?.data || null;
};

const extractQrFromImage = async (filePath) => {
  const baseImage = await Jimp.read(filePath);
  const w = baseImage.bitmap.width;
  const h = baseImage.bitmap.height;

  const candidates = [];

  if (w > 1200) {
    candidates.push(baseImage.clone().resize({ w: 1200 }));
  } else {
    candidates.push(baseImage.clone());
  }

  if (w >= 160 && h >= 160) {
    const brX = Math.floor(w * 0.42);
    const brY = Math.floor(h * 0.42);
    const brCrop = baseImage.clone().crop({ x: brX, y: brY, w: w - brX, h: h - brY });
    const targetW = Math.max(brCrop.bitmap.width * 2, 700);
    candidates.push(brCrop.clone().resize({ w: Math.min(targetW, 1200) }).greyscale().contrast(0.35));
    candidates.push(brCrop.clone().resize({ w: Math.min(targetW, 1200) }));

    const bhY = Math.floor(h * 0.45);
    const bhCrop = baseImage.clone().crop({ x: 0, y: bhY, w, h: h - bhY });
    candidates.push(bhCrop.clone().resize({ w: Math.min(Math.max(w, 900), 1400) }).greyscale().contrast(0.3));

    const topCrop = baseImage.clone().crop({ x: 0, y: 0, w, h: Math.floor(h * 0.55) });
    candidates.push(topCrop.clone().greyscale().contrast(0.3));
  }

  candidates.push(baseImage.clone().greyscale().contrast(0.45));

  for (const img of candidates) {
    const decoded = scanBitmapWithJsQR(img.bitmap);
    if (decoded) return decoded;
  }
  return null;
};

// Local bundled Tesseract traineddata folder (no external CDN dependency)
let preparedTessDir = null;
const getTessDataDir = () => {
  if (preparedTessDir && fs.existsSync(path.join(preparedTessDir, 'tha.traineddata.gz'))) {
    return preparedTessDir;
  }
  const dir = path.join(os.tmpdir(), 'egallery-tessdata');
  fs.mkdirSync(dir, { recursive: true });
  const engSrc = path.join(BACKEND_ROOT, 'node_modules/@tesseract.js-data/eng/4.0.0/eng.traineddata.gz');
  const thaSrc = path.join(BACKEND_ROOT, 'node_modules/@tesseract.js-data/tha/4.0.0/tha.traineddata.gz');
  const engDst = path.join(dir, 'eng.traineddata.gz');
  const thaDst = path.join(dir, 'tha.traineddata.gz');
  if (!fs.existsSync(engDst) && fs.existsSync(engSrc)) fs.copyFileSync(engSrc, engDst);
  if (!fs.existsSync(thaDst) && fs.existsSync(thaSrc)) fs.copyFileSync(thaSrc, thaDst);
  preparedTessDir = dir;
  return dir;
};

// Single-worker mutex queue to keep RAM safely below 512MB on Render Free
let ocrQueue = Promise.resolve();
const runSlipOcr = (filePath) => {
  const job = ocrQueue.then(async () => {
    const baseImage = await Jimp.read(filePath);
    const maxW = 1000;
    const processed =
      baseImage.bitmap.width > maxW
        ? baseImage.clone().resize({ w: maxW }).greyscale().contrast(0.25)
        : baseImage.clone().greyscale().contrast(0.25);

    const pngBuffer = await processed.getBuffer('image/png');
    const langPath = getTessDataDir();
    const worker = await createWorker(['eng', 'tha'], 1, {
      langPath,
      cacheMethod: 'none',
    });

    try {
      const {
        data: { text },
      } = await worker.recognize(pngBuffer);
      return text || '';
    } finally {
      await worker.terminate();
    }
  });

  ocrQueue = job.catch(() => '');
  return job;
};

/**
 * Extracts decimal currency amounts from OCR text while ignoring timestamps like 14.20 น.
 */
export const extractSlipAmounts = (rawText) => {
  const normalized = String(rawText || '').replace(/(\d),(\d{2})(?!\d)/g, '$1.$2');
  const amounts = [];
  const regex = /(?:^|[^\d.])(\d{1,3}(?:,\d{3})*\.\d{2}|\d+\.\d{2})(?!\d)/g;
  let match;
  while ((match = regex.exec(normalized)) !== null) {
    const after = normalized.slice(match.index + match[0].length, match.index + match[0].length + 6).trim();
    if (/^(น\.?|hr|am|pm)/i.test(after)) continue;
    const val = Number(match[1].replace(/,/g, ''));
    if (Number.isFinite(val)) amounts.push(val);
  }
  return amounts;
};

/**
 * Checks whether OCR text contains our recipient name or account/PromptPay digits
 * in the recipient section (after "ไปยัง/เข้าบัญชี/ผู้รับ/To" when present).
 */
export const checkSlipRecipient = (rawText) => {
  const text = String(rawText || '');
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Isolate recipient section if a "To / ไปยัง / เข้าบัญชี" marker is detected so sender name isn't matched
  const markerIdx = lines.findIndex((l) => /(ไปยัง|เข้าบัญชี|ผู้รับ|บัญชีผู้รับ|\bto\s*:|\bto$)/i.test(l));
  const recipientSection = markerIdx !== -1 ? lines.slice(markerIdx).join(' ') : text;

  const compact = recipientSection.replace(/[\s\-_]/g, '').toLowerCase();
  const rawLower = recipientSection.toLowerCase();

  const bankDigits = String(process.env.BANK_ACCOUNT_NUMBER || '201366237').replace(/\D/g, '');
  const promptPayDigits = String(process.env.PROMPTPAY_NUMBER || '0823247377').replace(/\D/g, '');

  const bankLast4 = bankDigits.slice(-4);     // 6237
  const bankLast5 = bankDigits.slice(-5);     // 66237
  const ppLast4 = promptPayDigits.slice(-4);  // 7377
  const ppLast7 = promptPayDigits.slice(-7);  // 3247377

  const checks = [
    // Thai & English owner names (including slight OCR missing vowel variants)
    () => /(ศุภกร|ศภกร|ศุภลา|ศภลา|supakorn|supala)/i.test(recipientSection),
    // Full or partial bank account number
    () => compact.includes(bankDigits) || compact.includes(bankLast5),
    // Masked bank account e.g. xxx-x-x6237-x or ***6237
    () => new RegExp(`[x*•]{2,}[x*•\\s-]*${bankLast4}`, 'i').test(rawLower),
    // Full or partial PromptPay number
    () => compact.includes(promptPayDigits) || compact.includes(ppLast7),
    // Masked PromptPay e.g. xxx-xxx-7377 or xxx-xxx7377
    () => new RegExp(`[x*•]{2,}[x*•\\s-]*${ppLast4}`, 'i').test(rawLower),
  ];

  return checks.some((fn) => fn());
};

/**
 * Validates whether a decoded QR payload matches the Thai BOT/ITMX Bank Slip Verification format.
 */
export const parseThaiBankSlipQr = (qrText) => {
  if (!qrText || typeof qrText !== 'string' || qrText.length < 24) {
    return { valid: false, reason: 'QR Code ในภาพไม่ถูกต้อง' };
  }

  const rootTags = parseTlv(qrText);
  if (!rootTags) {
    return { valid: false, reason: 'โครงสร้างข้อมูล QR ในสลิปไม่สมบูรณ์' };
  }

  // Tag 29/30 = PromptPay / Bill Payment request QR, NOT a transfer slip
  if (rootTags['29'] || rootTags['30']) {
    return { valid: false, reason: 'รูปที่แนบเป็น QR รับเงิน ไม่ใช่สลิปยืนยันการโอนเงิน' };
  }

  // Thai e-Slip Mini-QR uses tag 91 (length 04) or 63 (length 04) at the end for CRC-16/CCITT
  const tailTag = qrText.slice(-8, -4);
  if (tailTag !== '9104' && tailTag !== '6304') {
    return { valid: false, reason: 'QR Code ในภาพไม่ใช่รูปแบบสลิปธนาคารไทย' };
  }

  const bodyWithCrcTag = qrText.slice(0, -4);
  const providedCrc = qrText.slice(-4).toUpperCase();
  if (crc16Ccitt(bodyWithCrcTag) !== providedCrc) {
    return { valid: false, reason: 'ค่าตรวจสอบความปลอดภัย (CRC) ของ QR สลิปไม่ถูกต้อง' };
  }

  const slipBlock = rootTags['00'];
  if (!slipBlock) {
    return { valid: false, reason: 'ไม่พบข้อมูลยืนยันสลิปธนาคารใน QR Code' };
  }

  const inner = parseTlv(slipBlock);
  if (!inner || !/^00000[12]$/.test(inner['00'] || '')) {
    return { valid: false, reason: 'QR Code นี้ไม่ใช่สลิปโอนเงินของธนาคารไทย' };
  }

  const bankCode = inner['01'] || '';
  const txRef = (inner['02'] || '').trim();
  if (!/^\d{3}$/.test(bankCode) || txRef.length < 6) {
    return { valid: false, reason: 'รหัสธนาคารหรือเลขอ้างอิงในสลิปไม่ถูกต้อง' };
  }

  const bankName = THAI_BANKS[bankCode] || `ธนาคารรหัส ${bankCode}`;
  const uniqueKey = `SLIP:${bankCode}:${txRef}`.slice(0, 100);

  return {
    valid: true,
    bankCode,
    bankName,
    txRef,
    uniqueKey,
    country: rootTags['51'] || 'TH',
  };
};

/**
 * Verifies an uploaded slip image:
 * 1) Decodes & validates Thai e-Slip Mini-QR + CRC16
 * 2) Uses external SlipOK API if configured, OR local OCR (eng+tha) to verify recipient & amount
 */
export const verifyUploadedSlip = async (filePath, expectedAmount) => {
  const qrPayload = await extractQrFromImage(filePath);
  if (!qrPayload) {
    return {
      valid: false,
      reason: 'ไม่พบ QR Code ยืนยันสลิปธนาคารในรูปภาพที่แนบ กรุณาแนบสลิปตัวจริงจากแอปธนาคารที่เห็น QR ชัดเจน',
    };
  }

  const parsed = parseThaiBankSlipQr(qrPayload);
  if (!parsed.valid) {
    return parsed;
  }

  // Optional external SlipOK bank API verification when configured
  const slipOkUrl = process.env.SLIPOK_API_URL?.trim();
  const slipOkKey = process.env.SLIPOK_API_KEY?.trim();
  if (slipOkUrl && slipOkKey) {
    try {
      const res = await fetch(slipOkUrl, {
        method: 'POST',
        headers: {
          'x-authorization': slipOkKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          data: qrPayload,
          amount: Number(expectedAmount),
          log: true,
        }),
      });
      const apiData = await res.json();
      if (!res.ok || !apiData?.success) {
        return {
          valid: false,
          reason: apiData?.message || 'ตรวจสอบยอดเงินกับธนาคารไม่ผ่าน',
        };
      }
      const receivedAmt = Number(apiData?.data?.amount || 0);
      if (receivedAmt > 0 && receivedAmt + 0.01 < Number(expectedAmount)) {
        return {
          valid: false,
          reason: `ยอดเงินในสลิป (฿${receivedAmt.toLocaleString()}) น้อยกว่ายอดที่ต้องชำระ (฿${Number(expectedAmount).toLocaleString()})`,
        };
      }
      return parsed;
    } catch {
      return {
        valid: false,
        reason: 'ไม่สามารถเชื่อมต่อระบบตรวจสลิปธนาคารได้ชั่วคราว',
      };
    }
  }

  // Local OCR check on slip text: verify recipient account/name AND transfer amount
  let ocrText = '';
  try {
    ocrText = await runSlipOcr(filePath);
  } catch (err) {
    console.warn('Slip OCR error:', err.message);
    return {
      valid: false,
      reason: 'ไม่สามารถอ่านข้อมูลตัวอักษรบนสลิปได้ กรุณาใช้สลิปที่คมชัดหรือติดต่อ Admin',
    };
  }

  const expected = Number(expectedAmount);
  const detectedAmounts = extractSlipAmounts(ocrText);
  const amountMatched = detectedAmounts.some((amt) => Math.abs(amt - expected) <= 0.01);
  if (!amountMatched) {
    const foundText =
      detectedAmounts.length > 0
        ? ` (พบยอด ${detectedAmounts.map((a) => `฿${a.toLocaleString()}`).join(', ')})`
        : '';
    return {
      valid: false,
      reason: `ยอดเงินในสลิปไม่ตรงกับยอดที่ต้องชำระ ฿${expected.toLocaleString()}${foundText}`,
    };
  }

  const recipientMatched = checkSlipRecipient(ocrText);
  if (!recipientMatched) {
    return {
      valid: false,
      reason: 'ชื่อหรือเลขบัญชีผู้รับโอนในสลิปไม่ตรงกับบัญชีร้าน (นาย ศุภกร ศุภลา / 201366237 / 0823247377)',
    };
  }

  return parsed;
};
