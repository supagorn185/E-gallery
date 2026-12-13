<script setup>
import { ref, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/api/client';
import ArtworkCard from '@/components/ArtworkCard.vue';
import { CATEGORIES, FALLBACK_ARTWORKS } from '@/data/mockShowcase';
import { useLocaleStore } from '@/stores/locale';

const route = useRoute();
const router = useRouter();
const locale = useLocaleStore();

const selectedCategory = ref(route.query.category || 'all');
const search = ref(route.query.search || '');
const sort = ref('popular');
const categories = ref(CATEGORIES);
const artworks = ref([]);
const loading = ref(false);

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

const selectCategory = (slug) => {
  selectedCategory.value = slug;
  router.replace({
    query: {
      ...(slug !== 'all' ? { category: slug } : {}),
      ...(search.value.trim() ? { search: search.value.trim() } : {}),
    },
  });
};

onMounted(async () => {
  try {
    const { data } = await api.get('/categories');
    if (data.data?.length) categories.value = data.data;
  } catch {
    // fallback categories
  }
  await fetchArtworks();
});
</script>

<template>
  <main class="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <div class="surface-panel p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-extrabold text-zinc-900">{{ locale.t('marketplace.title') }}</h1>
        <p class="text-xs text-zinc-500 mt-1">{{ locale.t('marketplace.subtitle') }}</p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <div class="relative">
          <input
            v-model="search"
            @keyup.enter="fetchArtworks"
            type="text"
            :placeholder="locale.t('marketplace.searchPlaceholder')"
            class="field-input w-56 sm:w-64"
          />
        </div>
        <select
          v-model="sort"
          @change="fetchArtworks"
          class="field-input w-auto font-medium"
        >
          <option value="popular">{{ locale.t('marketplace.sortPopular') }}</option>
          <option value="newest">{{ locale.t('marketplace.sortNewest') }}</option>
          <option value="price_asc">{{ locale.t('marketplace.sortPriceAsc') }}</option>
          <option value="price_desc">{{ locale.t('marketplace.sortPriceDesc') }}</option>
        </select>
        <button @click="fetchArtworks" class="btn-secondary py-2.5">{{ locale.t('marketplace.searchBtn') }}</button>
      </div>
    </div>

    <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
      <button
        @click="selectCategory('all')"
        class="shrink-0 px-4 py-1.5 rounded-lg text-xs font-bold transition"
        :class="
          selectedCategory === 'all'
            ? 'bg-zinc-900 text-white'
            : 'bg-white text-zinc-600 border border-stone-200 hover:border-stone-300'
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
            ? 'bg-zinc-900 text-white'
            : 'bg-white text-zinc-600 border border-stone-200 hover:border-stone-300'
        "
      >
        {{ locale.catName(cat) }}
      </button>
    </div>

    <div v-if="loading" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <div v-for="n in 4" :key="n" class="h-64 rounded-xl bg-stone-200/70 animate-pulse"></div>
    </div>

    <div v-else-if="artworks.length === 0" class="surface-panel p-12 text-center space-y-2">
      <p class="text-sm font-bold text-zinc-700">{{ locale.t('marketplace.empty') }}</p>
      <button @click="selectCategory('all'); search = ''; fetchArtworks()" class="btn-secondary text-xs">
        {{ locale.t('marketplace.showAll') }}
      </button>
    </div>

    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <ArtworkCard v-for="art in artworks" :key="art.id" :artwork="art" />
    </div>
  </main>
</template>
