<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useCartStore } from '@/stores/cart';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import { formatCompactCount } from '@/data/mockShowcase';
import {
  FALLBACK_ARTWORK_IMAGE,
  toThumbnailUrl,
  toOptimizedImageUrl,
  isDemoShowcaseArtwork,
} from '@/utils/media';

const props = defineProps({
  artwork: {
    type: Object,
    required: true,
  },
});

const cart = useCartStore();
const auth = useAuthStore();
const locale = useLocaleStore();
const addedFeedback = ref(false);
const imgError = ref(false);
const avatarError = ref(false);
const showDetail = ref(false);
const isZoomOpen = ref(false);
const zoomScale = ref(1);

const thumbSrc = computed(() => {
  if (imgError.value || !props.artwork.preview_url) return FALLBACK_ARTWORK_IMAGE;
  return toThumbnailUrl(props.artwork.preview_url) || FALLBACK_ARTWORK_IMAGE;
});

const fullResSrc = computed(() => {
  if (imgError.value || !props.artwork.preview_url) return FALLBACK_ARTWORK_IMAGE;
  return toOptimizedImageUrl(props.artwork.preview_url) || FALLBACK_ARTWORK_IMAGE;
});

const isDemo = computed(() => isDemoShowcaseArtwork(props.artwork));

const altText = computed(() =>
  locale.t('card.artAlt', {
    title: props.artwork.title || 'Artwork',
    artist: props.artwork.artist_name || 'E-gallery',
  })
);

const openDetail = () => {
  showDetail.value = true;
};

const closeDetail = () => {
  isZoomOpen.value = false;
  zoomScale.value = 1;
  showDetail.value = false;
};

const openZoom = () => {
  zoomScale.value = 1;
  isZoomOpen.value = true;
};

const closeZoom = () => {
  isZoomOpen.value = false;
  zoomScale.value = 1;
};

const adjustZoom = (delta) => {
  zoomScale.value = Math.min(3.5, Math.max(0.75, Number((zoomScale.value + delta).toFixed(2))));
};

const onKeyDown = (e) => {
  if (e.key === 'Escape') {
    if (isZoomOpen.value) closeZoom();
    else if (showDetail.value) closeDetail();
  }
};

watch([showDetail, isZoomOpen], ([detail, zoom]) => {
  document.body.style.overflow = detail || zoom ? 'hidden' : '';
});

onMounted(() => {
  window.addEventListener('keydown', onKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown);
  if (showDetail.value || isZoomOpen.value) {
    document.body.style.overflow = '';
  }
});

const getWishlistKey = (userId) =>
  userId ? `egallery_wishlist_user_${userId}` : 'egallery_wishlist_guest';

const wishlistIds = ref(JSON.parse(localStorage.getItem(getWishlistKey(auth.user?.id)) || '[]'));

watch(
  () => auth.user?.id,
  (newUserId) => {
    wishlistIds.value = JSON.parse(localStorage.getItem(getWishlistKey(newUserId)) || '[]');
  }
);

const liked = computed(() => wishlistIds.value.includes(props.artwork.id));

const toggleLike = () => {
  const key = getWishlistKey(auth.user?.id);
  const current = JSON.parse(localStorage.getItem(key) || '[]');
  const isRemoving = current.includes(props.artwork.id);
  const next = isRemoving
    ? current.filter((id) => id !== props.artwork.id)
    : [...current, props.artwork.id];
  wishlistIds.value = next;
  localStorage.setItem(key, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('egallery-wishlist-updated'));
  cart.showToast(isRemoving ? locale.t('card.favRemovedToast') : locale.t('card.favAddedToast'));
};

const inCart = computed(() => cart.items.some((item) => item.id === props.artwork.id));

const isSoldOut = computed(() => {
  if (props.artwork.status && props.artwork.status !== 'published') return true;
  if (props.artwork.stock !== null && props.artwork.stock !== undefined && Number(props.artwork.stock) <= 0) {
    return true;
  }
  return false;
});

const remainingStock = computed(() => {
  if (props.artwork.stock === null || props.artwork.stock === undefined) return null;
  return Math.max(0, Number(props.artwork.stock));
});

const badgeLabel = (badge) => {
  if (isSoldOut.value) return { text: locale.t('card.soldOut'), cls: 'bg-rose-600/95 text-white' };
  if (badge === 'popular') return { text: locale.t('card.popular'), cls: 'bg-zinc-900/85 text-white' };
  if (badge === 'new') return { text: locale.t('card.new'), cls: 'bg-emerald-600/90 text-white' };
  if (badge === 'featured') return { text: locale.t('card.featured'), cls: 'bg-violet-700/90 text-white' };
  return null;
};

const handleAddToCart = () => {
  if (isSoldOut.value) {
    cart.showToast(locale.t('card.soldOutToast', { title: props.artwork.title }));
    return;
  }
  const added = cart.addItem(props.artwork);
  addedFeedback.value = true;
  if (added) {
    cart.showToast(
      locale.t('card.addedToast', { title: props.artwork.title }),
      locale.t('card.viewCartBtn'),
      '/cart'
    );
  } else {
    cart.showToast(
      locale.t('card.alreadyInCartToast', { title: props.artwork.title }),
      locale.t('card.viewCartBtn'),
      '/cart'
    );
  }
  setTimeout(() => {
    addedFeedback.value = false;
  }, 1200);
};
</script>

<template>
  <article class="group bg-white/95 backdrop-blur-sm rounded-xl border border-stone-200/90 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-300/80 hover:shadow-card">
    <div
      role="button"
      tabindex="0"
      @click="openDetail"
      @keydown.enter.prevent="openDetail"
      @keydown.space.prevent="openDetail"
      :aria-label="`${locale.t('card.quickView')}: ${artwork.title}`"
      class="relative aspect-[4/3] overflow-hidden bg-stone-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600"
    >
      <img
        :src="thumbSrc"
        :alt="altText"
        loading="lazy"
        decoding="async"
        @error="imgError = true"
        class="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
        :class="isSoldOut ? 'opacity-60 grayscale-[35%]' : ''"
      />

      <span
        v-if="badgeLabel(artwork.badge)"
        class="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 text-[10px] sm:text-[11px] font-semibold px-2 sm:px-2.5 py-0.5 rounded-md backdrop-blur-sm"
        :class="badgeLabel(artwork.badge).cls"
      >
        {{ badgeLabel(artwork.badge).text }}
      </span>

      <span
        v-if="isDemo"
        class="absolute bottom-2.5 left-2.5 sm:hidden text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/95 text-white"
      >
        {{ locale.t('card.demoBadge') }}
      </span>

      <button
        type="button"
        @click.stop="toggleLike"
        class="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/95 backdrop-blur-sm flex items-center justify-center text-zinc-700 hover:text-rose-600 transition shadow-sm"
        :aria-label="liked ? locale.t('card.removeFavAria', { title: artwork.title }) : locale.t('card.addFavAria', { title: artwork.title })"
        :aria-pressed="liked"
        :title="liked ? locale.t('card.removeFav') : locale.t('card.addFav')"
      >
        <svg class="w-4 h-4" :fill="liked ? '#e11d48' : 'none'" :class="liked ? 'text-rose-600' : ''" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
        </svg>
      </button>

      <span class="hidden sm:inline-flex items-center gap-1 absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-md bg-zinc-900/80 text-white text-[10px] font-semibold backdrop-blur-sm opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 pointer-events-none">
        {{ locale.t('card.quickView') }}
      </span>

      <span
        v-if="!isSoldOut && remainingStock !== null"
        class="absolute bottom-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/95 text-zinc-800 backdrop-blur-sm border border-stone-200"
      >
        {{ locale.t('card.stockLeft', { count: remainingStock }) }}
      </span>
    </div>

    <div class="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-3">
      <div>
        <div class="flex items-center justify-between gap-1.5 mb-1.5">
          <router-link
            :to="{ name: 'user-profile', params: { id: artwork.artist_id } }"
            @click.stop
            class="flex items-center gap-1 sm:gap-1.5 min-w-0 hover:text-violet-700 transition"
          >
            <img
              v-if="artwork.artist_avatar && !avatarError"
              :src="artwork.artist_avatar"
              @error="avatarError = true"
              loading="lazy"
              decoding="async"
              class="w-4 h-4 sm:w-5 sm:h-5 rounded-full object-cover border border-stone-200 shrink-0"
              :alt="locale.t('card.avatarAlt', { name: artwork.artist_name || 'Artist' })"
            />
            <div v-else class="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-zinc-900 text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center shrink-0">
              {{ (artwork.artist_name || 'A').charAt(0) }}
            </div>
            <span class="text-[11px] sm:text-xs font-medium text-zinc-600 truncate hover:underline">{{ artwork.artist_name }}</span>
            <svg
              v-if="artwork.artist_verified || artwork.artist_role === 'admin'"
              class="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0"
              :class="artwork.artist_role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
              viewBox="0 0 20 20"
              fill="currentColor"
            >
              <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
            </svg>
            <span
              v-if="artwork.artist_role === 'admin'"
              class="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 font-bold uppercase leading-none"
            >
              Admin
            </span>
          </router-link>
          <span class="hidden sm:inline-block shrink-0 text-[10px] px-2 py-0.5 rounded bg-stone-100 text-zinc-600 font-medium">
            {{ artwork.license_type === 'commercial' ? locale.t('card.commercial') : locale.t('card.personal') }}
          </span>
        </div>

        <div class="flex items-start justify-between gap-1.5">
          <h3
            role="button"
            tabindex="0"
            @click="openDetail"
            @keydown.enter.prevent="openDetail"
            @keydown.space.prevent="openDetail"
            class="text-xs sm:text-sm font-bold text-zinc-900 line-clamp-1 cursor-pointer hover:text-violet-700 transition focus-visible:outline-none focus-visible:text-violet-700"
          >
            {{ artwork.title }}
          </h3>
          <span
            v-if="isDemo"
            class="hidden sm:inline-block shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200"
          >
            {{ locale.t('card.demoBadge') }}
          </span>
        </div>
      </div>

      <div class="flex items-center justify-between gap-1.5 pt-2 border-t border-stone-100">
        <div class="min-w-0">
          <p class="text-sm sm:text-base font-extrabold text-zinc-900 leading-tight truncate">
            ฿{{ Number(artwork.price).toLocaleString() }}
          </p>
          <p class="sm:hidden text-[10px] text-zinc-600 font-medium leading-tight mt-0.5">
            {{ locale.t('card.sold') }} {{ formatCompactCount(artwork.sales_count || 0) }}
          </p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="hidden sm:inline text-xs text-zinc-600 font-medium">
            {{ locale.t('card.sold') }} {{ formatCompactCount(artwork.sales_count || 0) }}
          </span>
          <button
            type="button"
            @click="handleAddToCart"
            :disabled="isSoldOut"
            :aria-label="isSoldOut ? `${artwork.title} — ${locale.t('card.soldOut')}` : locale.t('card.addToCartAria', { title: artwork.title })"
            class="h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
            :class="
              isSoldOut
                ? 'bg-stone-200 text-zinc-500 border border-stone-300'
                : addedFeedback || inCart
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-violet-700 text-white hover:bg-violet-800'
            "
            :title="isSoldOut ? locale.t('card.soldOut') : inCart ? locale.t('card.inCartLong') : locale.t('card.addToCart')"
          >
            <svg v-if="isSoldOut" class="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
            <svg v-else-if="!addedFeedback && !inCart" class="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272" />
            </svg>
            <svg v-else class="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
            </svg>
            <span>{{ isSoldOut ? locale.t('card.soldOut') : addedFeedback ? locale.t('card.added') : inCart ? locale.t('card.inCart') : locale.t('card.buy') }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Quick View Modal (Teleported to body so card transforms never clip it) -->
    <Teleport to="body">
      <div
        v-if="showDetail"
        role="dialog"
        aria-modal="true"
        :aria-label="artwork.title"
        @click.self="closeDetail"
        class="fixed inset-0 z-50 bg-zinc-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <div class="bg-white rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden border border-stone-200 shadow-2xl">
          <!-- High-Res Preview Image with Zoom Trigger (loaded only on Product Detail open) -->
          <div class="bg-zinc-950 relative flex items-center justify-center shrink-0 h-[38vh] sm:h-[420px] overflow-hidden">
            <img
              :src="fullResSrc"
              :alt="altText"
              @error="imgError = true"
              @click="openZoom"
              class="w-full h-full object-contain cursor-zoom-in transition-transform duration-200 hover:scale-[1.02]"
            />

            <button
              type="button"
              @click="openZoom"
              :aria-label="locale.t('card.zoomHint')"
              class="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black/90 text-white text-xs font-semibold backdrop-blur-sm border border-white/15 transition"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.35-4.35M11 8v6m-3-3h6m4 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
              </svg>
              <span>{{ locale.t('card.zoomHint') }}</span>
            </button>

            <span
              v-if="isDemo"
              class="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-amber-500 text-white text-[11px] font-bold shadow"
            >
              {{ locale.t('card.demoBadge') }}
            </span>

            <button
              type="button"
              @click="closeDetail"
              :aria-label="locale.t('common.close')"
              class="absolute top-3 right-3 w-9 h-9 rounded-full bg-white/95 text-zinc-800 hover:bg-white flex items-center justify-center shadow-lg transition"
            >
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Scrollable Details Body -->
          <div class="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
            <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-xs font-bold text-violet-700 uppercase">{{ artwork.category }}</span>
                  <span v-if="isSoldOut" class="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">
                    {{ locale.t('card.soldOut') }}
                  </span>
                  <span v-else-if="remainingStock !== null" class="text-[11px] font-bold px-2 py-0.5 rounded bg-stone-100 text-zinc-700">
                    {{ locale.t('card.stockLeft', { count: remainingStock }) }}
                  </span>
                </div>
                <h3 class="text-lg sm:text-xl font-extrabold text-zinc-900 mt-1 break-words leading-snug">
                  {{ artwork.title }}
                </h3>
                <p class="text-xs text-zinc-500 mt-1 flex flex-wrap items-center gap-1">
                  <span>{{ locale.t('card.by') }}</span>
                  <router-link :to="{ name: 'user-profile', params: { id: artwork.artist_id } }" @click="closeDetail" class="font-bold text-violet-700 hover:underline">
                    {{ artwork.artist_name }}
                  </router-link>
                  <svg
                    v-if="artwork.artist_verified || artwork.artist_role === 'admin'"
                    class="w-3.5 h-3.5 shrink-0"
                    :class="artwork.artist_role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                  </svg>
                  <span
                    v-if="artwork.artist_role === 'admin'"
                    class="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 font-bold uppercase leading-none"
                  >
                    Admin
                  </span>
                  <span>· {{ locale.t('card.licenseLabel') }} {{ artwork.license_type === 'commercial' ? locale.t('card.commercial') : locale.t('card.personal') }}</span>
                </p>
              </div>
              <p class="text-xl sm:text-2xl font-extrabold text-violet-700 shrink-0">฿{{ Number(artwork.price).toLocaleString() }}</p>
            </div>

            <p class="text-sm text-zinc-600 leading-relaxed whitespace-pre-line break-words">
              {{ artwork.description || locale.t('card.defaultDesc') }}
            </p>
          </div>

          <!-- Sticky Bottom Actions -->
          <div class="px-4 py-3.5 sm:px-6 sm:py-4 bg-stone-50/90 border-t border-stone-200 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
            <router-link
              v-if="artwork.id && !isDemo"
              :to="{ name: 'artwork-detail', params: { id: artwork.id } }"
              @click="closeDetail"
              class="text-xs font-bold text-violet-700 hover:underline text-center sm:text-left py-1"
            >
              {{ locale.t('card.viewFullPage') }} →
            </router-link>
            <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:ml-auto">
              <button type="button" @click="closeDetail" class="btn-secondary">{{ locale.t('common.close') }}</button>
              <button
                type="button"
                @click="handleAddToCart(); if (!isSoldOut) closeDetail()"
                :disabled="isSoldOut"
                class="btn-primary"
              >
                {{ isSoldOut ? locale.t('card.soldOut') : inCart ? locale.t('card.inCartLong') : locale.t('card.addToCartLong') }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Fullscreen Zoom Lightbox -->
      <div
        v-if="isZoomOpen"
        role="dialog"
        aria-modal="true"
        :aria-label="artwork.title"
        @click.self="closeZoom"
        class="fixed inset-0 z-[60] bg-black/95 flex flex-col"
      >
        <div class="flex items-center justify-between gap-3 px-4 py-3 bg-zinc-950/80 border-b border-white/10 text-white shrink-0">
          <p class="text-sm font-bold truncate">{{ artwork.title }}</p>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              @click="adjustZoom(-0.5)"
              class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
              :aria-label="locale.t('card.zoomOut')"
              :title="locale.t('card.zoomOut')"
            >
              −
            </button>
            <span class="text-xs font-mono w-12 text-center">{{ Math.round(zoomScale * 100) }}%</span>
            <button
              type="button"
              @click="adjustZoom(0.5)"
              class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
              :aria-label="locale.t('card.zoomIn')"
              :title="locale.t('card.zoomIn')"
            >
              +
            </button>
            <button
              type="button"
              @click="zoomScale = 1"
              :aria-label="locale.t('card.zoomReset')"
              class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold hidden sm:inline-flex"
            >
              {{ locale.t('card.zoomReset') }}
            </button>
            <button
              type="button"
              @click="closeZoom"
              :aria-label="locale.t('common.close')"
              class="ml-2 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white flex items-center gap-1"
            >
              <span>✕</span>
              <span>{{ locale.t('common.close') }}</span>
            </button>
          </div>
        </div>

        <div
          @click.self="closeZoom"
          class="flex-1 overflow-auto flex items-center justify-center p-4 touch-pan-x touch-pan-y touch-pinch-zoom"
        >
          <img
            :src="fullResSrc"
            :alt="altText"
            @error="imgError = true"
            @click="zoomScale = zoomScale > 1 ? 1 : 2"
            class="max-w-full max-h-full object-contain transition-transform duration-200 select-none"
            :class="zoomScale > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'"
            :style="{ transform: `scale(${zoomScale})`, transformOrigin: 'center center' }"
          />
        </div>
      </div>
    </Teleport>
  </article>
</template>
