const SITE_URL = 'https://e-gallery-one.vercel.app';
const DEFAULT_IMAGE = `${SITE_URL}/images/hero-purple-3d.webp`;

const upsertMeta = (attr, key, content) => {
  if (typeof document === 'undefined' || !content) return;
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
};

const upsertCanonical = (url) => {
  if (typeof document === 'undefined' || !url) return;
  let link = document.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
};

export const toAbsoluteUrl = (pathOrUrl = '/') => {
  if (!pathOrUrl) return SITE_URL;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const clean = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${SITE_URL}${clean}`;
};

export const ROUTE_SEO = {
  th: {
    home: {
      title: 'E-gallery — ตลาดงานศิลปะดิจิทัลและรับจ้างวาดภาพ',
      description:
        'E-gallery แพลตฟอร์มซื้อขายผลงานศิลปะดิจิทัลและจ้างวาดภาพ Commission จากศิลปินไทย พร้อมระบบชำระเงิน ติดตามงาน และส่งมอบไฟล์อย่างเป็นระบบ',
    },
    marketplace: {
      title: 'ร้านค้าผลงานศิลปะดิจิทัล | E-gallery',
      description:
        'เลือกชมและสั่งซื้อผลงานศิลปะดิจิทัลไฟล์ความละเอียดสูงจากศิลปินไทย แยกสิทธิ์ใช้ส่วนตัวและเชิงพาณิชย์ พร้อมระบบดาวน์โหลดหลังอนุมัติ',
    },
    artists: {
      title: 'ทำเนียบศิลปินและนักวาดภาพ | E-gallery',
      description:
        'ค้นหาศิลปินและนักวาดภาพประกอบดิจิทัล ตรวจสอบคิวว่าง เรตราคา และพอร์ตโฟลิโอก่อนส่งคำขอจ้างวาดภาพบน E-gallery',
    },
    commissions: {
      title: 'จ้างวาดภาพคอมมิชชัน (Commission) | E-gallery',
      description:
        'ดูรายชื่อศิลปินที่เปิดรับงาน ราคาเริ่มต้น จำนวนคิวที่เหลือ ขั้นตอนการจ้าง และส่งคำขอจ้างวาดภาพพร้อมระบบติดตามงาน 4 ขั้นตอน',
    },
    terms: {
      title: 'ข้อตกลงการใช้งาน นโยบายคืนเงิน และค่าธรรมเนียม 5% | E-gallery',
      description:
        'อ่านรายละเอียดสิทธิ์การใช้งานส่วนตัวและเชิงพาณิชย์ นโยบายคืนเงิน การยื่นข้อพิพาท ความเป็นส่วนตัว และโครงสร้างค่าธรรมเนียมแพลตฟอร์ม 5%',
    },
    cart: {
      title: 'ตะกร้าสินค้าและคำสั่งซื้อ | E-gallery',
      description: 'ตรวจสอบรายการผลงานในตะกร้า ส่วนแบ่งศิลปิน 95% ค่าธรรมเนียม 5% และดาวน์โหลดไฟล์งานความละเอียดสูง',
    },
    login: {
      title: 'เข้าสู่ระบบ | E-gallery',
      description: 'ลงชื่อเข้าใช้ E-gallery เพื่อสั่งซื้อผลงานศิลปะดิจิทัล จ้างวาดภาพ หรือจัดการสตูดิโอศิลปิน',
    },
    register: {
      title: 'สมัครสมาชิก | E-gallery',
      description: 'สร้างบัญชีผู้ซื้อหรือนักวาดบนแพลตฟอร์ม E-gallery เพื่อเริ่มต้นซื้อขายงานศิลปะดิจิทัลและรับงานคอมมิชชัน',
    },
  },
  en: {
    home: {
      title: 'E-gallery — Digital Art Marketplace & Commissions',
      description:
        'E-gallery connects digital artists and collectors in Thailand with licensed artwork downloads, custom art commissions, PromptPay QR payment, and milestone tracking.',
    },
    marketplace: {
      title: 'Digital Art Marketplace | E-gallery',
      description:
        'Browse and buy high-resolution digital illustrations with Personal or Commercial licenses and verified download delivery.',
    },
    artists: {
      title: 'Artists & Illustrators Directory | E-gallery',
      description:
        'Discover digital illustrators, inspect live commission slots, starting prices, and curated portfolios on E-gallery.',
    },
    commissions: {
      title: 'Custom Art Commissions | E-gallery',
      description:
        'View open artists, base rate packages, remaining queue slots, how commissioning works, and track custom illustration orders.',
    },
    terms: {
      title: 'Terms, Refund Policy & 5% Platform Fee | E-gallery',
      description:
        'Clear terms for buyers and artists covering licensing, no-AI policy, refund protection, dispute resolution, privacy, and transparent 5% platform fee.',
    },
    cart: {
      title: 'Shopping Cart & Orders | E-gallery',
      description: 'Review your cart, 95% artist / 5% platform fee breakdown, and download approved high-resolution artworks.',
    },
    login: {
      title: 'Sign in | E-gallery',
      description: 'Sign in to E-gallery to purchase artworks, book commissions, or manage your artist studio.',
    },
    register: {
      title: 'Sign up | E-gallery',
      description: 'Create an E-gallery buyer or artist account to buy digital illustrations or accept commissions.',
    },
  },
};

export const applySeoMeta = ({
  title,
  description,
  path = '/',
  image = DEFAULT_IMAGE,
  type = 'website',
  lang = 'th',
} = {}) => {
  if (typeof document === 'undefined') return;
  const fallback = ROUTE_SEO[lang === 'en' ? 'en' : 'th'].home;
  const finalTitle = title || fallback.title;
  const finalDescription = description || fallback.description;
  const canonical = toAbsoluteUrl(path);
  const ogImage = toAbsoluteUrl(image || DEFAULT_IMAGE);

  document.documentElement.lang = lang === 'en' ? 'en' : 'th';
  document.title = finalTitle;

  upsertCanonical(canonical);
  upsertMeta('name', 'description', finalDescription);

  upsertMeta('property', 'og:type', type);
  upsertMeta('property', 'og:site_name', 'E-gallery');
  upsertMeta('property', 'og:locale', lang === 'en' ? 'en_US' : 'th_TH');
  upsertMeta('property', 'og:title', finalTitle);
  upsertMeta('property', 'og:description', finalDescription);
  upsertMeta('property', 'og:url', canonical);
  upsertMeta('property', 'og:image', ogImage);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', finalTitle);
  upsertMeta('name', 'twitter:description', finalDescription);
  upsertMeta('name', 'twitter:image', ogImage);
};
