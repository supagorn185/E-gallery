<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/api/client';
import ArtworkCard from '@/components/ArtworkCard.vue';
import { CATEGORIES, FALLBACK_ARTWORKS } from '@/data/mockShowcase';
import { useLocaleStore } from '@/stores/locale';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const locale = useLocaleStore();
const auth = useAuthStore();

const selectedCategory = ref(route.query.category || 'all');
const licenseFilter = ref('all');
const favoritesOnly = ref(false);
const search = ref(route.query.search || '');
const sort = ref('popular');
const categories = ref(CATEGORIES);
const artworks = ref([]);
const loading = ref(false);

const readWishlistIds = () => {
  const key = auth.user?.id ? `egallery_wishlist_user_${auth.user.id}` : 'egallery_wishlist_guest';
  try {
    return JSON.parse(localStorage.getItem(key) || '[]');
  } catch {
    return [];
  }
};

const wishlistIds = ref(readWishlistIds());
const refreshWishlist = () => {
  wishlistIds.value = readWishlistIds();
};

const displayedArtworks = computed(() => {
  return artworks.value.filter((art) => {
    if (licenseFilter.value !== 'all' && art.license_type !== licenseFilter.value) {
      return false;
    }
    if (favoritesOnly.value && !wishlistIds.value.includes(art.id)) {
      return false;
    }
    return true;
  });
});

const fetchArtworks = async () => {
  loading.value = true;
  try {
    const params = { sort: sort.value, limit: 24 };
    if (selectedCategory.value !== 'all') params.category = selectedCategory.value;
    if (search.value.trim()) params.search = search.value.trim();

    const { data } = await api.get('/artworks', { params });
    artworks.value = data.data || [];
  } catch {
    artworks.value = FALLBACK_ARTWORKS;
  } finally {
    loading.value = false;
  }
};

watch(
  () => route.query,
  (q) => {
    selectedCategory.value = q.category || 'all';
    search.value = q.search || '';
    fetchArtworks();
  }
);

watch(() => auth.user?.id, refreshWishlist);

const selectCategory = (slug) => {
  selectedCategory.value = slug;
  router.replace({
    query: {
      ...(slug !== 'all' ? { category: slug } : {}),
      ...(search.value.trim() ? { search: search.value.trim() } : {}),
    },
  });
};

const resetFilters = () => {
  licenseFilter.value = 'all';
  favoritesOnly.value = false;
  search.value = '';
  selectCategory('all');
  fetchArtworks();
};

onMounted(async () => {
  window.addEventListener('egallery-wishlist-updated', refreshWishlist);
  try {
    const { data } = await api.get('/categories');
    if (data.data?.length) categories.value = data.data;
  } catch {
    // fallback categories
  }
  await fetchArtworks();
});

onUnmounted(() => {
  window.removeEventListener('egallery-wishlist-updated', refreshWishlist);
});
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
    <div class="surface-panel p-4 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">{{ locale.t('marketplace.title') }}</h1>
        <p class="text-xs text-zinc-500 mt-1">{{ locale.t('marketplace.subtitle') }}</p>
      </div>

      <div class="w-full md:w-auto flex flex-col sm:flex-row sm:items-center gap-2.5">
        <div class="relative flex-1 sm:flex-initial">
          <input
            v-model="search"
            @keyup.enter="fetchArtworks"
            type="text"
            :placeholder="locale.t('marketplace.searchPlaceholder')"
            class="field-input w-full sm:w-64"
          />
        </div>
        <div class="grid grid-cols-2 sm:flex items-center gap-2">
          <select
            v-model="sort"
            @change="fetchArtworks"
            class="field-input w-full sm:w-auto font-medium"
          >
            <option value="popular">{{ locale.t('marketplace.sortPopular') }}</option>
            <option value="newest">{{ locale.t('marketplace.sortNewest') }}</option>
            <option value="price_asc">{{ locale.t('marketplace.sortPriceAsc') }}</option>
            <option value="price_desc">{{ locale.t('marketplace.sortPriceDesc') }}</option>
          </select>
          <button @click="fetchArtworks" class="btn-secondary w-full sm:w-auto py-2.5">{{ locale.t('marketplace.searchBtn') }}</button>
        </div>
      </div>
    </div>

    <div class="space-y-3">
      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          @click="selectCategory('all')"
          class="shrink-0 px-4 py-1.5 rounded-lg text-xs font-bold transition"
          :class="
            selectedCategory === 'all'
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'bg-white/90 text-zinc-600 border border-stone-200 hover:border-stone-300'
          "
        >
          {{ locale.t('common.all') }}
        </button>
        <button
          v-for="cat in categories"
          :key="cat.slug"
          @click="selectCategory(cat.slug)"
          class="shrink-0 px-4 py-1.5 rounded-lg text-xs font-bold transition"
          :class="
            selectedCategory === cat.slug
              ? 'bg-zinc-900 text-white shadow-sm'
              : 'bg-white/90 text-zinc-600 border border-stone-200 hover:border-stone-300'
          "
        >
          {{ locale.catName(cat) }}
        </button>
      </div>

      <!-- License & Favorites Strip -->
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            v-for="opt in [
              { id: 'all', label: locale.t('marketplace.licenseAll') },
              { id: 'personal', label: locale.t('marketplace.licensePersonal') },
              { id: 'commercial', label: locale.t('marketplace.licenseCommercial') },
            ]"
            :key="opt.id"
            @click="licenseFilter = opt.id"
            class="shrink-0 px-3 py-1 rounded-full text-[11px] font-bold transition border"
            :class="
              licenseFilter === opt.id
                ? 'bg-violet-700 text-white border-violet-700'
                : 'bg-white/90 text-zinc-600 border-stone-200 hover:border-violet-300'
            "
          >
            {{ opt.label }}
          </button>

          <button
            @click="favoritesOnly = !favoritesOnly"
            class="shrink-0 inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold transition border"
            :class="
              favoritesOnly
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white/90 text-zinc-600 border-stone-200 hover:border-rose-300'
            "
          >
            <span>♥</span>
            <span>{{ locale.t('marketplace.favoritesOnly') }}</span>
            <span v-if="wishlistIds.length > 0" class="opacity-80">({{ wishlistIds.length }})</span>
          </button>
        </div>

        <span v-if="!loading" class="text-xs font-semibold text-zinc-600 bg-white/85 px-2.5 py-1 rounded-md border border-stone-200/80">
          {{ locale.t('marketplace.resultsCount', { count: displayedArtworks.length }) }}
        </span>
      </div>
    </div>

    <div v-if="loading" class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <div v-for="n in 4" :key="n" class="h-52 sm:h-64 rounded-xl bg-stone-200/70 animate-pulse"></div>
    </div>

    <div v-else-if="displayedArtworks.length === 0" class="surface-panel p-10 sm:p-12 text-center space-y-2">
      <p class="text-sm font-bold text-zinc-700">{{ locale.t('marketplace.empty') }}</p>
      <button @click="resetFilters" class="btn-secondary text-xs">
        {{ locale.t('marketplace.showAll') }}
      </button>
    </div>

    <div v-else class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <ArtworkCard v-for="art in displayedArtworks" :key="art.id" :artwork="art" />
    </div>
  </main>
</template>
