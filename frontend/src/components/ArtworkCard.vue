<script setup>
import { ref, computed, watch } from 'vue';
import { useCartStore } from '@/stores/cart';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import { formatCompactCount } from '@/data/mockShowcase';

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
const showDetail = ref(false);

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

const badgeLabel = (badge) => {
  if (badge === 'popular') return { text: locale.t('card.popular'), cls: 'bg-zinc-900/85 text-white' };
  if (badge === 'new') return { text: locale.t('card.new'), cls: 'bg-emerald-600/90 text-white' };
  if (badge === 'featured') return { text: locale.t('card.featured'), cls: 'bg-violet-700/90 text-white' };
  return null;
};

const handleAddToCart = () => {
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
      @click="showDetail = true"
      class="relative aspect-[4/3] overflow-hidden bg-stone-100 cursor-pointer"
    >
      <img
        v-if="artwork.preview_url && !imgError && (artwork.preview_url.startsWith('http') || artwork.preview_url.startsWith('/'))"
        :src="artwork.preview_url"
        :alt="artwork.title"
        @error="imgError = true"
        class="w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-300"
      />
      <div v-else class="w-full h-full flex items-center justify-center bg-stone-100 text-stone-400">
        <svg class="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
          <path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V8.25Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
        </svg>
      </div>

      <span
        v-if="badgeLabel(artwork.badge)"
        class="absolute top-2 left-2 sm:top-2.5 sm:left-2.5 text-[10px] sm:text-[11px] font-semibold px-2 sm:px-2.5 py-0.5 rounded-md backdrop-blur-sm"
        :class="badgeLabel(artwork.badge).cls"
      >
        {{ badgeLabel(artwork.badge).text }}
      </span>

      <button
        @click.stop="toggleLike"
        class="absolute top-2 right-2 sm:top-2.5 sm:right-2.5 w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/90 backdrop-blur-sm flex items-center justify-center text-zinc-600 hover:text-rose-600 transition shadow-sm"
        :title="liked ? locale.t('card.removeFav') : locale.t('card.addFav')"
      >
        <svg class="w-4 h-4" :fill="liked ? '#e11d48' : 'none'" :class="liked ? 'text-rose-600' : ''" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
        </svg>
      </button>

      <span class="hidden sm:inline-flex items-center gap-1 absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-md bg-zinc-900/80 text-white text-[10px] font-semibold backdrop-blur-sm opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 pointer-events-none">
        {{ locale.t('card.quickView') }}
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
              v-if="artwork.artist_avatar"
              :src="artwork.artist_avatar"
              class="w-4 h-4 sm:w-5 sm:h-5 rounded-full object-cover border border-stone-200 shrink-0"
              alt=""
            />
            <div v-else class="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-zinc-900 text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center shrink-0">
              {{ (artwork.artist_name || 'A').charAt(0) }}
            </div>
            <span class="text-[11px] sm:text-xs font-medium text-zinc-600 truncate hover:underline">{{ artwork.artist_name }}</span>
            <svg v-if="artwork.artist_verified" class="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-600 shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
            </svg>
          </router-link>
          <span class="hidden sm:inline-block shrink-0 text-[10px] px-2 py-0.5 rounded bg-stone-100 text-zinc-600 font-medium">
            {{ artwork.license_type === 'commercial' ? locale.t('card.commercial') : locale.t('card.personal') }}
          </span>
        </div>

        <h3
          @click="showDetail = true"
          class="text-xs sm:text-sm font-bold text-zinc-900 line-clamp-1 cursor-pointer hover:text-violet-700 transition"
        >
          {{ artwork.title }}
        </h3>
      </div>

      <div class="flex items-center justify-between gap-1.5 pt-2 border-t border-stone-100">
        <div class="min-w-0">
          <p class="text-sm sm:text-base font-extrabold text-zinc-900 leading-tight truncate">
            ฿{{ Number(artwork.price).toLocaleString() }}
          </p>
          <p class="sm:hidden text-[10px] text-zinc-400 font-medium leading-tight mt-0.5">
            {{ locale.t('card.sold') }} {{ formatCompactCount(artwork.sales_count || 0) }}
          </p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <span class="hidden sm:inline text-xs text-zinc-500 font-medium">
            {{ locale.t('card.sold') }} {{ formatCompactCount(artwork.sales_count || 0) }}
          </span>
          <button
            @click="handleAddToCart"
            class="h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center gap-1 transition active:scale-95"
            :class="
              addedFeedback || inCart
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-violet-700 text-white hover:bg-violet-800'
            "
            :title="inCart ? locale.t('card.inCartLong') : locale.t('card.addToCart')"
          >
            <svg v-if="!addedFeedback && !inCart" class="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272" />
            </svg>
            <svg v-else class="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.2">
              <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
            </svg>
            <span>{{ addedFeedback ? locale.t('card.added') : inCart ? locale.t('card.inCart') : locale.t('card.buy') }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Quick View Modal -->
    <div
      v-if="showDetail"
      @click.self="showDetail = false"
      class="fixed inset-0 z-50 bg-zinc-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div class="bg-white rounded-t-2xl sm:rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto border border-stone-200 shadow-2xl">
        <div class="bg-zinc-950 relative flex items-center justify-center max-h-[42vh] sm:max-h-[440px] overflow-hidden">
          <img
            v-if="artwork.preview_url && !imgError"
            :src="artwork.preview_url"
            :alt="artwork.title"
            class="w-full max-h-[42vh] sm:max-h-[440px] object-contain"
          />
          <button
            @click="showDetail = false"
            class="absolute top-3 right-3 w-8 h-8 rounded-lg bg-white/90 text-zinc-700 hover:bg-white flex items-center justify-center shadow"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="p-4 sm:p-6 space-y-4">
          <div class="flex items-start justify-between gap-3 sm:gap-4">
            <div class="min-w-0">
              <p class="text-xs font-semibold text-violet-700 uppercase">{{ artwork.category }}</p>
              <h3 class="text-base sm:text-lg font-extrabold text-zinc-900 mt-0.5 break-words">{{ artwork.title }}</h3>
              <p class="text-xs text-zinc-500 mt-0.5">
                {{ locale.t('card.by') }}
                <router-link :to="{ name: 'user-profile', params: { id: artwork.artist_id } }" @click="showDetail = false" class="font-bold text-violet-700 hover:underline">
                  {{ artwork.artist_name }}
                </router-link>
                · {{ locale.t('card.licenseLabel') }} {{ artwork.license_type === 'commercial' ? locale.t('card.commercial') : locale.t('card.personal') }}
              </p>
            </div>
            <p class="text-lg sm:text-xl font-extrabold text-zinc-900 shrink-0">฿{{ Number(artwork.price).toLocaleString() }}</p>
          </div>
          <p class="text-sm text-zinc-600 leading-relaxed">
            {{ artwork.description || locale.t('card.defaultDesc') }}
          </p>
          <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-stone-100">
            <button @click="showDetail = false" class="btn-secondary">{{ locale.t('common.close') }}</button>
            <button @click="handleAddToCart(); showDetail = false" class="btn-primary">
              {{ inCart ? locale.t('card.inCartLong') : locale.t('card.addToCartLong') }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>
