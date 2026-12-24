<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import { applySeoMeta } from '@/utils/seo';
import {
  FALLBACK_ARTWORK_IMAGE,
  toOptimizedImageUrl,
  isDemoShowcaseArtwork,
} from '@/utils/media';
import { formatCompactCount } from '@/data/mockShowcase';

const route = useRoute();
const router = useRouter();
const cart = useCartStore();
const auth = useAuthStore();
const locale = useLocaleStore();

const artwork = ref(null);
const loading = ref(true);
const errorMsg = ref('');
const feeRate = ref(0.05);
const imgSrc = ref('');
const isZoomOpen = ref(false);
const zoomScale = ref(1);

const isSoldOut = computed(() => {
  if (!artwork.value) return false;
  if (artwork.value.status && artwork.value.status !== 'published') return true;
  if (
    artwork.value.stock !== null &&
    artwork.value.stock !== undefined &&
    Number(artwork.value.stock) <= 0
  ) {
    return true;
  }
  return false;
});

const remainingStock = computed(() => {
  if (!artwork.value || artwork.value.stock === null || artwork.value.stock === undefined) return null;
  return Math.max(0, Number(artwork.value.stock));
});

const inCart = computed(() =>
  artwork.value ? cart.items.some((item) => item.id === artwork.value.id) : false
);

const isDemo = computed(() => isDemoShowcaseArtwork(artwork.value));

const feeAmount = computed(() =>
  artwork.value ? Number((Number(artwork.value.price || 0) * feeRate.value).toFixed(2)) : 0
);
const artistNetAmount = computed(() =>
  artwork.value ? Number((Number(artwork.value.price || 0) - feeAmount.value).toFixed(2)) : 0
);

const updateArtworkSeo = () => {
  if (!artwork.value) return;
  const priceText = `฿${Number(artwork.value.price || 0).toLocaleString()}`;
  const artistName = artwork.value.artist_name || 'E-gallery Artist';
  const licenseText =
    artwork.value.license_type === 'commercial'
      ? locale.lang === 'en'
        ? 'Commercial License'
        : 'สิทธิ์เชิงพาณิชย์'
      : locale.lang === 'en'
      ? 'Personal License'
      : 'สิทธิ์ใช้งานส่วนตัว';

  applySeoMeta({
    title: `${artwork.value.title} (${priceText}) โดย ${artistName} | E-gallery`,
    description: `${artwork.value.title} โดย ${artistName} · ราคา ${priceText} · ${licenseText} — ${
      artwork.value.description || locale.t('card.defaultDesc')
    }`,
    path: `/artworks/${artwork.value.id}`,
    image: toOptimizedImageUrl(artwork.value.preview_url) || FALLBACK_ARTWORK_IMAGE,
    type: 'product',
    lang: locale.lang,
  });
};

const loadArtwork = async () => {
  loading.value = true;
  errorMsg.value = '';
  try {
    const [artRes, setRes] = await Promise.all([
      api.get(`/artworks/${route.params.id}`),
      api.get('/settings/public').catch(() => null),
    ]);
    artwork.value = artRes.data?.data || null;
    if (setRes?.data?.data?.fee_rate !== undefined) {
      feeRate.value = Number(setRes.data.data.fee_rate);
    }
    imgSrc.value =
      toOptimizedImageUrl(artwork.value?.preview_url) || FALLBACK_ARTWORK_IMAGE;
    updateArtworkSeo();
  } catch (err) {
    errorMsg.value =
      err.response?.data?.message ||
      (locale.lang === 'en' ? 'Artwork not found' : 'ไม่พบผลงานศิลปะนี้');
    artwork.value = null;
  } finally {
    loading.value = false;
  }
};

const handleAddToCart = () => {
  if (!artwork.value || isSoldOut.value) return;
  const added = cart.addItem(artwork.value);
  if (added) {
    cart.showToast(
      locale.t('card.addedToast', { title: artwork.value.title }),
      locale.t('card.viewCartBtn'),
      '/cart'
    );
  } else {
    cart.showToast(
      locale.t('card.alreadyInCartToast', { title: artwork.value.title }),
      locale.t('card.viewCartBtn'),
      '/cart'
    );
  }
};

const onKeyDown = (e) => {
  if (e.key === 'Escape' && isZoomOpen.value) {
    isZoomOpen.value = false;
    zoomScale.value = 1;
  }
};

watch(() => route.params.id, loadArtwork);
watch(() => locale.lang, updateArtworkSeo);

onMounted(() => {
  loadArtwork();
  window.addEventListener('keydown', onKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown);
});
</script>

<template>
  <main class="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5">
    <nav aria-label="Breadcrumb" class="flex items-center gap-2 text-xs text-zinc-600">
      <router-link to="/" class="hover:text-violet-700 font-medium">{{ locale.t('nav.home') }}</router-link>
      <span>/</span>
      <router-link to="/marketplace" class="hover:text-violet-700 font-medium">{{ locale.t('nav.marketplace') }}</router-link>
      <template v-if="artwork">
        <span>/</span>
        <span class="font-bold text-zinc-900 truncate">{{ artwork.title }}</span>
      </template>
    </nav>

    <div v-if="loading" class="surface-panel p-8 sm:p-12 text-center text-sm text-zinc-600">
      {{ locale.t('common.loading') }}
    </div>

    <div v-else-if="!artwork" class="surface-panel p-8 sm:p-12 text-center space-y-3">
      <p class="text-sm font-bold text-rose-700">{{ errorMsg }}</p>
      <button type="button" @click="router.push('/marketplace')" class="btn-secondary text-xs">
        {{ locale.t('marketplace.showAll') }}
      </button>
    </div>

    <article v-else class="surface-panel overflow-hidden grid grid-cols-1 lg:grid-cols-12">
      <!-- High-Res Preview Column -->
      <div class="lg:col-span-7 bg-zinc-950 relative flex items-center justify-center min-h-[280px] sm:min-h-[420px] lg:min-h-[500px] p-4">
        <img
          :src="imgSrc"
          :alt="locale.t('card.artAlt', { title: artwork.title, artist: artwork.artist_name || 'E-gallery' })"
          @error="imgSrc = FALLBACK_ARTWORK_IMAGE"
          @click="isZoomOpen = true; zoomScale = 1"
          decoding="async"
          class="max-h-[460px] w-auto object-contain rounded-lg cursor-zoom-in transition-transform duration-200 hover:scale-[1.01]"
        />
        <button
          type="button"
          @click="isZoomOpen = true; zoomScale = 1"
          :aria-label="locale.t('card.zoomHint')"
          class="absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/75 hover:bg-black text-white text-xs font-semibold backdrop-blur-sm border border-white/15 transition"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.35-4.35M11 8v6m-3-3h6m4 0a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z" />
          </svg>
          <span>{{ locale.t('card.zoomHint') }}</span>
        </button>

        <span
          v-if="isDemo"
          class="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-amber-500/95 text-white text-[11px] font-bold shadow"
        >
          {{ locale.t('card.demoBadge') }}
        </span>
      </div>

      <!-- Details & Purchase Column -->
      <div class="lg:col-span-5 p-5 sm:p-7 flex flex-col justify-between gap-6 bg-white">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-md bg-violet-50 text-violet-700 text-xs font-bold uppercase">
              {{ artwork.category }}
            </span>
            <span class="px-2.5 py-0.5 rounded-md bg-stone-100 text-zinc-700 text-xs font-semibold">
              {{ artwork.license_type === 'commercial' ? locale.t('card.commercial') : locale.t('card.personal') }}
            </span>
            <span v-if="isSoldOut" class="px-2.5 py-0.5 rounded-md bg-rose-100 text-rose-700 text-xs font-bold">
              {{ locale.t('card.soldOut') }}
            </span>
            <span v-else-if="remainingStock !== null" class="px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-xs font-bold">
              {{ locale.t('card.stockLeft', { count: remainingStock }) }}
            </span>
          </div>

          <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900 leading-snug break-words">
            {{ artwork.title }}
          </h1>

          <router-link
            :to="{ name: 'user-profile', params: { id: artwork.artist_id } }"
            class="flex items-center gap-3 p-3 rounded-xl bg-[#FAF9F7] border border-stone-200/80 hover:border-violet-300 transition"
          >
            <img
              v-if="artwork.artist_avatar"
              :src="artwork.artist_avatar"
              :alt="locale.t('card.avatarAlt', { name: artwork.artist_name })"
              @error="artwork.artist_avatar = ''"
              class="w-10 h-10 rounded-full object-cover border border-stone-200 shrink-0"
            />
            <div v-else class="w-10 h-10 rounded-full bg-zinc-900 text-white text-sm font-bold flex items-center justify-center shrink-0">
              {{ (artwork.artist_name || 'A').charAt(0) }}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-bold text-zinc-900 truncate">{{ artwork.artist_name }}</span>
                <svg
                  v-if="artwork.artist_verified"
                  class="w-4 h-4 text-sky-600 shrink-0"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                </svg>
              </div>
              <p class="text-xs text-zinc-500">
                {{ locale.t('card.sold') }} {{ formatCompactCount(artwork.sales_count || 0) }}
              </p>
            </div>
          </router-link>

          <p class="text-sm text-zinc-700 leading-relaxed whitespace-pre-line break-words">
            {{ artwork.description || locale.t('card.defaultDesc') }}
          </p>
        </div>

        <div class="space-y-4 pt-4 border-t border-stone-200">
          <div class="flex items-baseline justify-between">
            <span class="text-xs font-bold text-zinc-600">{{ locale.t('cart.grandTotal') }}</span>
            <span class="text-3xl font-extrabold text-violet-700">฿{{ Number(artwork.price).toLocaleString() }}</span>
          </div>

          <!-- Fee Transparency Box before Checkout -->
          <div class="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200/80 text-xs space-y-1 text-zinc-600">
            <div class="flex justify-between">
              <span>{{ locale.t('cart.artistShare') }}</span>
              <span class="font-semibold text-zinc-800">฿{{ artistNetAmount.toLocaleString() }}</span>
            </div>
            <div class="flex justify-between">
              <span>{{ locale.t('cart.adminFee', { percent: Math.round(feeRate * 100) }) }}</span>
              <span class="font-semibold text-zinc-800">฿{{ feeAmount.toLocaleString() }}</span>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              @click="handleAddToCart"
              :disabled="isSoldOut"
              class="btn-primary flex-1 py-3"
              :aria-label="locale.t('card.addToCartAria', { title: artwork.title })"
            >
              {{ isSoldOut ? locale.t('card.soldOut') : inCart ? locale.t('card.inCartLong') : locale.t('card.addToCartLong') }}
            </button>
            <router-link to="/cart" class="btn-secondary py-3 px-4">
              {{ locale.t('card.viewCartBtn') }}
            </router-link>
          </div>
        </div>
      </div>
    </article>

    <!-- Fullscreen Zoom Modal -->
    <Teleport to="body">
      <div
        v-if="isZoomOpen && artwork"
        role="dialog"
        aria-modal="true"
        :aria-label="artwork.title"
        @click.self="isZoomOpen = false"
        class="fixed inset-0 z-[60] bg-black/95 flex flex-col"
      >
        <div class="flex items-center justify-between gap-3 px-4 py-3 bg-zinc-950/80 border-b border-white/10 text-white shrink-0">
          <p class="text-sm font-bold truncate">{{ artwork.title }}</p>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              @click="zoomScale = Math.max(0.75, Number((zoomScale - 0.5).toFixed(2)))"
              :aria-label="locale.t('card.zoomOut')"
              class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              −
            </button>
            <span class="text-xs font-mono w-12 text-center">{{ Math.round(zoomScale * 100) }}%</span>
            <button
              type="button"
              @click="zoomScale = Math.min(3.5, Number((zoomScale + 0.5).toFixed(2)))"
              :aria-label="locale.t('card.zoomIn')"
              class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold"
            >
              +
            </button>
            <button
              type="button"
              @click="isZoomOpen = false"
              :aria-label="locale.t('common.close')"
              class="ml-2 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
            >
              ✕ {{ locale.t('common.close') }}
            </button>
          </div>
        </div>
        <div @click.self="isZoomOpen = false" class="flex-1 overflow-auto flex items-center justify-center p-4">
          <img
            :src="imgSrc"
            :alt="artwork.title"
            @click="zoomScale = zoomScale > 1 ? 1 : 2"
            class="max-w-full max-h-full object-contain transition-transform duration-200 select-none"
            :style="{ transform: `scale(${zoomScale})` }"
          />
        </div>
      </div>
    </Teleport>
  </main>
</template>
