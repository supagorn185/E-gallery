import { Jimp } from 'jimp';
import jsQR from 'jsqr';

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

  // 1) Original / scaled full image
  if (w > 1200) {
    candidates.push(baseImage.clone().resize({ w: 1200 }));
  } else {
    candidates.push(baseImage.clone());
  }

  // 2) Bottom-right quadrant upscaled (standard position on Thai bank slips)
  if (w >= 160 && h >= 160) {
    const brX = Math.floor(w * 0.42);
    const brY = Math.floor(h * 0.42);
    const brCrop = baseImage.clone().crop({ x: brX, y: brY, w: w - brX, h: h - brY });
    const targetW = Math.max(brCrop.bitmap.width * 2, 700);
    candidates.push(brCrop.clone().resize({ w: Math.min(targetW, 1200) }).greyscale().contrast(0.35));
    candidates.push(brCrop.clone().resize({ w: Math.min(targetW, 1200) }));

    // 3) Bottom half (handles center-bottom QR layouts)
    const bhY = Math.floor(h * 0.45);
    const bhCrop = baseImage.clone().crop({ x: 0, y: bhY, w, h: h - bhY });
    candidates.push(bhCrop.clone().resize({ w: Math.min(Math.max(w, 900), 1400) }).greyscale().contrast(0.3));

    // 4) Top-right / upper half fallback
    const topCrop = baseImage.clone().crop({ x: 0, y: 0, w, h: Math.floor(h * 0.55) });
    candidates.push(topCrop.clone().greyscale().contrast(0.3));
  }

  // 5) Full image grayscale high-contrast fallback
  candidates.push(baseImage.clone().greyscale().contrast(0.45));

  for (const img of candidates) {
    const decoded = scanBitmapWithJsQR(img.bitmap);
    if (decoded) return decoded;
  }
  return null;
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
 * Verifies an uploaded slip image.
 * Uses optional external SlipOK API if configured; otherwise verifies Thai Bank Slip Mini-QR + CRC16.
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
    } catch {
      return {
        valid: false,
        reason: 'ไม่สามารถเชื่อมต่อระบบตรวจสลิปธนาคารได้ชั่วคราว',
      };
    }
  }

  return parsed;
};
