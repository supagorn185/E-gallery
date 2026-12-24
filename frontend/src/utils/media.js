export const FALLBACK_ARTWORK_IMAGE = '/images/fallback-artwork.webp';
export const FALLBACK_AVATAR_IMAGE = '/images/fallback-avatar.webp';

const LOCAL_WEBP_FILES = new Set([
  'art-anime-violet',
  'art-coral-silk',
  'art-dark-knight',
  'art-fantasy-landscape',
  'art-game-explorer',
  'banner-pearl-spiral',
  'hero-purple-3d',
]);

/**
 * Returns an optimized WebP URL for local showcase images, or full path for uploads.
 */
export const toOptimizedImageUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const match = rawUrl.match(/^\/images\/([a-z0-9-]+)\.(jpg|jpeg|png)$/i);
  if (match && LOCAL_WEBP_FILES.has(match[1])) {
    return `/images/${match[1]}.webp`;
  }
  return rawUrl;
};

/**
 * Returns a lightweight thumbnail URL for marketplace/home grids.
 * High-resolution detail views and fullscreen zoom continue using toOptimizedImageUrl().
 */
export const toThumbnailUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const localMatch = rawUrl.match(/^\/images\/([a-z0-9-]+)\.(jpg|jpeg|png|webp)$/i);
  if (localMatch && LOCAL_WEBP_FILES.has(localMatch[1])) {
    return `/images/thumbs/${localMatch[1]}.webp`;
  }
  if (rawUrl.includes('/uploads/artworks/') && !rawUrl.includes('thumb=')) {
    const sep = rawUrl.includes('?') ? '&' : '?';
    return `${rawUrl}${sep}thumb=1`;
  }
  return rawUrl;
};

export const isDemoShowcaseArtwork = (artwork) => {
  if (!artwork) return false;
  if (artwork.is_demo) return true;
  const url = String(artwork.preview_url || '');
  return (
    /^\/images\/(art-|banner-|hero-)/.test(url) ||
    /\/uploads\/artworks\/art-\d+\./.test(url)
  );
};
