export const CATEGORIES = [
  { slug: 'anime', name: 'อนิเมะ', en: 'Anime', bg: 'from-pink-100 to-violet-100', color: 'text-violet-600' },
  { slug: 'game', name: 'เกม', en: 'Game', bg: 'from-indigo-100 to-blue-100', color: 'text-indigo-600' },
  { slug: 'character', name: 'ตัวละคร', en: 'Character', bg: 'from-purple-100 to-fuchsia-100', color: 'text-purple-600' },
  { slug: 'background', name: 'ภาพพื้นหลัง', en: 'Background', bg: 'from-sky-100 to-indigo-100', color: 'text-sky-600' },
  { slug: 'chibi', name: 'งานสไตล์จิ๋ว', en: 'Chibi', bg: 'from-amber-100 to-orange-100', color: 'text-amber-600' },
  { slug: 'illustration', name: 'ภาพประกอบ', en: 'Illustration', bg: 'from-rose-100 to-pink-100', color: 'text-rose-600' },
  { slug: 'other', name: 'อื่นๆ', en: 'Other', bg: 'from-violet-100 to-purple-100', color: 'text-violet-600' },
];

export const FALLBACK_ARTWORKS = [
  {
    id: 1,
    artist_id: 3,
    title: 'ภาพอนิเมะสาวน่ารัก สไตล์มินิมอล',
    category: 'anime',
    badge: 'popular',
    price: 750,
    preview_url: '/images/art-anime-violet.jpg',
    rating: 4.9,
    review_count: 2100,
    artist_name: 'Mikoto_Art',
    artist_verified: true,
    palette: 'from-violet-200 via-purple-200 to-pink-200',
    accent: '#8b5cf6',
  },
  {
    id: 2,
    artist_id: 4,
    title: 'ภาพวิวแฟนตาซี เมืองลอยฟ้า',
    category: 'background',
    badge: 'new',
    price: 1200,
    preview_url: '/images/art-fantasy-landscape.jpg',
    rating: 5.0,
    review_count: 892,
    artist_name: 'PixelDream',
    artist_verified: false,
    palette: 'from-sky-200 via-indigo-200 to-purple-200',
    accent: '#0ea5e9',
  },
  {
    id: 3,
    artist_id: 5,
    title: 'ภาพตัวละครชาย สไตล์อนิเมะเท่ๆ',
    category: 'character',
    badge: 'featured',
    price: 850,
    preview_url: '/images/art-dark-knight.jpg',
    rating: 4.9,
    review_count: 1500,
    artist_name: 'RyuArt',
    artist_verified: false,
    palette: 'from-slate-700 via-indigo-900 to-violet-800',
    accent: '#6366f1',
  },
  {
    id: 4,
    artist_id: 6,
    title: 'ภาพแมวนอนในห้องอบอุ่น',
    category: 'chibi',
    badge: 'none',
    price: 600,
    preview_url: '/images/art-coral-silk.jpg',
    rating: 4.8,
    review_count: 743,
    artist_name: 'NekoStudio',
    artist_verified: false,
    palette: 'from-amber-100 via-orange-200 to-rose-200',
    accent: '#f59e0b',
  },
  {
    id: 5,
    artist_id: 7,
    title: 'ภาพอนิเมะสาวใส่หูฟัง',
    category: 'illustration',
    badge: 'none',
    price: 700,
    preview_url: '/images/art-game-explorer.jpg',
    rating: 4.9,
    review_count: 1200,
    artist_name: 'Sakura_Art',
    artist_verified: true,
    palette: 'from-rose-200 via-pink-200 to-violet-200',
    accent: '#ec4899',
  },
];

export const FALLBACK_ARTISTS = [
  { id: 3, display_name: 'Mikoto_Art', total_sales: 12500, is_verified: true, commission_open: true, commission_starting_price: 750, gradient: 'from-violet-400 to-purple-600' },
  { id: 5, display_name: 'RyuArt', total_sales: 10200, is_verified: false, commission_open: true, commission_starting_price: 850, gradient: 'from-slate-700 to-indigo-800' },
  { id: 7, display_name: 'Sakura_Art', total_sales: 8700, is_verified: true, commission_open: true, commission_starting_price: 700, gradient: 'from-pink-400 to-rose-500' },
  { id: 4, display_name: 'PixelDream', total_sales: 7900, is_verified: true, commission_open: true, commission_starting_price: 1200, gradient: 'from-sky-400 to-indigo-500' },
  { id: 6, display_name: 'NekoStudio', total_sales: 6300, is_verified: false, commission_open: true, commission_starting_price: 600, gradient: 'from-amber-400 to-orange-500' },
];

export const formatCompactCount = (num) => {
  const value = Number(num) || 0;
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return String(value);
};
