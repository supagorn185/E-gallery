<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRouter } from 'vue-router';
import api from '@/api/client';
import ArtworkCard from '@/components/ArtworkCard.vue';
import {
  CATEGORIES,
  FALLBACK_ARTWORKS,
  FALLBACK_ARTISTS,
  formatCompactCount,
} from '@/data/mockShowcase';
import { useLocaleStore } from '@/stores/locale';
import { FALLBACK_ARTWORK_IMAGE, toOptimizedImageUrl } from '@/utils/media';

const router = useRouter();
const locale = useLocaleStore();
const artworks = ref([]);
const artists = ref([]);
const categories = ref(CATEGORIES);
const feePercent = ref(5);
const platformStats = ref({ artworks: 0, artists: 0, completed_orders: 0, customers: 0 });
const heroSlide = ref(0);
const heroPaused = ref(false);
let heroTimer = null;
const newsletterEmail = ref('');
const subscribed = ref(false);
const newsletterError = ref('');

const defaultBannerImages = [
  '/images/hero-purple-3d.webp',
  '/images/banner-pearl-spiral.webp',
  '/images/art-fantasy-landscape.webp',
];

const dbBanners = ref([]);
const isDemoFallback = ref(false);

const heroSlides = computed(() => {
  if (dbBanners.value.length > 0 && locale.lang === 'th') {
    return dbBanners.value;
  }
  const translated = locale.t('home.slides');
  return translated.map((s, idx) => ({
    title: s.title,
    subtitle: s.subtitle,
    image_url:
      toOptimizedImageUrl(dbBanners.value[idx]?.image_url) ||
      defaultBannerImages[idx % defaultBannerImages.length],
    link_url: dbBanners.value[idx]?.link_url || (idx === 2 ? '/commissions' : '/marketplace'),
  }));
});

onMounted(async () => {
  heroTimer = setInterval(() => {
    if (!heroPaused.value && heroSlides.value.length > 1) {
      heroSlide.value = (heroSlide.value + 1) % heroSlides.value.length;
    }
  }, 5500);

  try {
    const [artRes, artistRes, settingsRes] = await Promise.all([
      api.get('/artworks?limit=5'),
      api.get('/artists?limit=5'),
      api.get('/settings/public'),
    ]);
    artworks.value = artRes.data?.data || [];
    artists.value = (artistRes.data?.data || []).filter((a) => a.role !== 'admin');
    isDemoFallback.value = false;
    if (settingsRes.data?.data?.categories?.length) {
      categories.value = settingsRes.data.data.categories.map((c) => ({
        ...c,
        en: c.name_en,
      }));
    }
    if (settingsRes.data?.data?.banners?.length) {
      dbBanners.value = settingsRes.data.data.banners.map((b, idx) => ({
        ...b,
        image_url:
          toOptimizedImageUrl(b.image_url) || defaultBannerImages[idx % defaultBannerImages.length],
      }));
    }
    if (settingsRes.data?.data?.fee_rate !== undefined) {
      feePercent.value = Math.round(Number(settingsRes.data.data.fee_rate) * 100);
    }
    if (settingsRes.data?.data?.stats) {
      platformStats.value = settingsRes.data.data.stats;
    }
  } catch {
    artworks.value = FALLBACK_ARTWORKS;
    artists.value = FALLBACK_ARTISTS;
    isDemoFallback.value = true;
  }
});

onUnmounted(() => {
  if (heroTimer) clearInterval(heroTimer);
});

const goCategory = (slug) => {
  router.push({ name: 'marketplace', query: { category: slug } });
};

const handleNewsletter = async () => {
  if (!newsletterEmail.value.trim()) return;
  newsletterError.value = '';
  try {
    await api.post('/settings/newsletter', { email: newsletterEmail.value });
    subscribed.value = true;
    newsletterEmail.value = '';
    setTimeout(() => {
      subscribed.value = false;
    }, 3500);
  } catch (err) {
    newsletterError.value = err.response?.data?.message || locale.t('home.newsletterError');
  }
};
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-10 sm:pb-12 space-y-8 sm:space-y-10">
    <!-- Hero Showcase -->
    <section
      @mouseenter="heroPaused = true"
      @mouseleave="heroPaused = false"
      class="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#191529] via-[#161322] to-[#1e1834] text-white border border-violet-500/20 shadow-card"
    >
      <div
        class="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-violet-600/30 blur-3xl"
      ></div>
      <div
        class="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-indigo-500/15 blur-3xl"
      ></div>
      <div class="grid lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-center p-4 sm:p-10 lg:p-12">
        <div class="lg:col-span-7 relative z-10 space-y-3 sm:space-y-5">
          <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-white/15 bg-white/5 text-[11px] sm:text-xs font-medium text-violet-200 max-w-full">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"></span>
            <span class="truncate">{{ locale.t('home.heroBadge') }}</span>
          </div>

          <h1 class="text-xl sm:text-4xl lg:text-[42px] font-extrabold tracking-tight leading-[1.2] whitespace-pre-line">
            {{ heroSlides[heroSlide]?.title }}
          </h1>

          <p class="text-xs sm:text-base text-zinc-200 max-w-xl leading-relaxed">
            {{ heroSlides[heroSlide]?.subtitle }}
          </p>

          <div class="pt-1 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 sm:gap-3">
            <router-link
              :to="heroSlides[heroSlide]?.link_url || '/marketplace'"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-violet-600 hover:bg-violet-500 text-white transition"
            >
              {{ locale.t('home.heroViewShop') }}
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
              </svg>
            </router-link>
            <router-link
              to="/commissions"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/10 transition"
            >
              {{ locale.t('home.heroHireArtist') }}
            </router-link>
          </div>

          <div class="pt-3 flex items-center gap-3 text-xs text-zinc-400">
            <div class="flex items-center gap-1.5">
              <button
                @click="heroSlide = (heroSlide + heroSlides.length - 1) % heroSlides.length"
                class="w-7 h-7 rounded-md border border-white/15 hover:bg-white/10 flex items-center justify-center text-white transition"
                :aria-label="locale.t('home.heroPrev')"
              >
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                </svg>
              </button>
              <button
                @click="heroSlide = (heroSlide + 1) % heroSlides.length"
                class="w-7 h-7 rounded-md border border-white/15 hover:bg-white/10 flex items-center justify-center text-white transition"
                :aria-label="locale.t('home.heroNext')"
              >
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                </svg>
              </button>
            </div>
            <div class="flex items-center gap-1.5">
              <button
                v-for="(_, idx) in heroSlides"
                :key="idx"
                type="button"
                @click="heroSlide = idx"
                class="h-1.5 rounded-full transition-all duration-300"
                :class="heroSlide === idx ? 'w-6 bg-violet-400' : 'w-2 bg-white/25 hover:bg-white/45'"
                :aria-label="`Slide ${idx + 1}`"
              ></button>
            </div>
            <span>{{ heroSlide + 1 }} / {{ heroSlides.length }}</span>
          </div>
        </div>

        <!-- Curated Preview Frames -->
        <div class="lg:col-span-5 relative z-10">
          <div v-if="heroSlides[heroSlide]?.image_url" class="aspect-[16/9] sm:aspect-[4/3] max-h-48 sm:max-h-none rounded-xl overflow-hidden border border-white/15 shadow-lg">
            <img
              :key="heroSlides[heroSlide].image_url"
              :src="heroSlides[heroSlide].image_url"
              :alt="heroSlides[heroSlide]?.title || 'E-gallery Showcase'"
              @error="(e) => { e.target.src = FALLBACK_ARTWORK_IMAGE; }"
              fetchpriority="high"
              decoding="async"
              class="w-full h-full object-cover transition-transform duration-700 hover:scale-[1.03]"
            />
          </div>
          <div v-else class="grid grid-cols-2 gap-3">
            <div
              v-for="(art, idx) in artworks.slice(0, 3)"
              :key="art.id"
              class="rounded-xl overflow-hidden border border-white/10 bg-zinc-900/70"
              :class="idx === 0 ? 'col-span-2 aspect-[16/9]' : 'aspect-[4/3]'"
            >
              <img
                v-if="art.preview_url && (art.preview_url.startsWith('/') || art.preview_url.startsWith('http'))"
                :src="art.preview_url"
                :alt="art.title"
                class="w-full h-full object-cover"
              />
              <div v-else class="w-full h-full bg-gradient-to-br from-violet-900/60 to-zinc-800"></div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Category Bar -->
    <section class="surface-panel p-2.5 sm:p-3">
      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar">
        <router-link
          to="/marketplace"
          class="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 transition"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6Zm0 9.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6Zm0 9.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
          </svg>
          {{ locale.t('home.allCategoriesBtn') }}
        </router-link>

        <div class="h-6 w-px bg-stone-200 shrink-0"></div>

        <button
          v-for="cat in categories.slice(0, 7)"
          :key="cat.slug"
          @click="goCategory(cat.slug)"
          class="shrink-0 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-left hover:bg-stone-100 transition group"
        >
          <span class="w-7 h-7 rounded-md bg-stone-100 group-hover:bg-violet-100 text-zinc-600 group-hover:text-violet-700 flex items-center justify-center transition">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9.53 16.122a3 3 0 0 0-5.78 1.128 2.25 2.25 0 0 1-2.4 2.245 4.5 4.5 0 0 0 8.4-2.245c0-.399-.078-.78-.22-1.128Zm0 0a15.998 15.998 0 0 0 3.388-1.62m-5.043-.025a15.994 15.994 0 0 1 1.622-3.395m3.42 3.42a15.995 15.995 0 0 0 4.764-4.648l3.876-5.814a1.151 1.151 0 0 0-1.597-1.597L14.146 6.32a15.996 15.996 0 0 0-4.649 4.763m3.42 3.42a6.776 6.776 0 0 0-3.42-3.42" />
            </svg>
          </span>
          <span class="leading-tight">
            <span class="block text-xs font-bold text-zinc-800">{{ locale.catName(cat) }}</span>
            <span class="block text-[10px] text-zinc-400">{{ locale.lang === 'en' ? cat.name : (cat.name_en || cat.en) }}</span>
          </span>
        </button>
      </div>
    </section>

    <!-- Featured Artworks -->
    <section class="space-y-4">
      <div class="flex items-end justify-between gap-2 border-b border-stone-200 pb-3">
        <div class="min-w-0">
          <h2 class="text-lg sm:text-xl font-extrabold text-zinc-900">{{ locale.t('home.featuredTitle') }}</h2>
          <p class="text-xs text-zinc-500 mt-0.5">{{ locale.t('home.featuredSub') }}</p>
        </div>
        <router-link
          to="/marketplace"
          class="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-violet-700 hover:text-violet-800"
        >
          {{ locale.t('home.viewAllArtworks') }}
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
          </svg>
        </router-link>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <ArtworkCard v-for="art in artworks.slice(0, 5)" :key="art.id" :artwork="art" />
      </div>
    </section>

    <!-- Curated Split: Artists Directory + Commission Studio -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      <!-- Artist Spotlight List -->
      <div class="lg:col-span-5 surface-panel p-4 sm:p-5 flex flex-col justify-between">
        <div>
          <div class="flex items-center justify-between pb-3 border-b border-stone-100">
            <div>
              <h2 class="text-base font-extrabold text-zinc-900">{{ locale.t('home.artistSpotlightTitle') }}</h2>
              <p class="text-xs text-zinc-500">{{ locale.t('home.artistSpotlightSub') }}</p>
            </div>
            <router-link to="/artists" class="text-xs font-bold text-violet-700 hover:underline">
              {{ locale.t('common.all') }}
            </router-link>
          </div>

          <div class="divide-y divide-stone-100 mt-1">
            <router-link
              v-for="artist in artists.slice(0, 5)"
              :key="artist.id"
              :to="{ name: 'user-profile', params: { id: artist.id } }"
              class="py-2.5 flex items-center justify-between gap-3 hover:bg-stone-50/80 px-1.5 -mx-1.5 rounded-lg transition"
            >
              <div class="flex items-center gap-3 min-w-0">
                <img
                  v-if="artist.avatar_url"
                  :src="artist.avatar_url"
                  @error="artist.avatar_url = ''"
                  loading="lazy"
                  decoding="async"
                  class="w-9 h-9 rounded-full object-cover border border-stone-200 shrink-0"
                  :alt="locale.t('card.avatarAlt', { name: artist.display_name })"
                />
                <div v-else class="w-9 h-9 rounded-full bg-zinc-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {{ artist.display_name.charAt(0) }}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <p class="text-sm font-bold text-zinc-900 truncate">{{ artist.display_name }}</p>
                    <svg
                      v-if="artist.is_verified || artist.role === 'admin'"
                      class="w-3.5 h-3.5 shrink-0"
                      :class="artist.role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                    </svg>
                    <span
                      v-if="artist.role === 'admin'"
                      class="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 font-bold uppercase leading-none"
                    >
                      Admin
                    </span>
                  </div>
                  <p class="text-[11px] text-zinc-500">
                    {{ locale.t('card.sold') }} {{ formatCompactCount(artist.total_sales || 0) }} · {{ locale.t('home.startingAt', { price: Number(artist.commission_starting_price || 500).toLocaleString() }) }}
                  </p>
                </div>
              </div>
              <span
                class="text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0"
                :class="artist.commission_open && (artist.available_slots ?? 1) > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-stone-100 text-zinc-500'"
              >
                {{ artist.commission_open && (artist.available_slots ?? 1) > 0 ? locale.t('home.slotsAvailableCount', { slots: artist.available_slots ?? artist.max_queue }) : locale.t('home.closedOrFull') }}
              </span>
            </router-link>
          </div>
        </div>
      </div>

      <!-- Commission Workflow & CTA -->
      <div class="lg:col-span-7 rounded-xl border border-stone-200 bg-white p-4 sm:p-7 flex flex-col justify-between gap-5 sm:gap-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-4 sm:pb-5">
          <div>
            <span class="text-[11px] font-bold uppercase tracking-wider text-violet-700">Commission Workflow</span>
            <h2 class="text-lg sm:text-xl font-extrabold text-zinc-900 mt-1">{{ locale.t('home.workflowTitle') }}</h2>
            <p class="text-xs text-zinc-500 mt-1">
              {{ locale.t('home.workflowSub', { percent: feePercent }) }}
            </p>
          </div>
          <router-link to="/commissions" class="btn-primary w-full sm:w-auto shrink-0">
            {{ locale.t('home.startCommissionBtn') }}
          </router-link>
        </div>

        <div class="grid sm:grid-cols-3 gap-4">
          <div class="p-4 rounded-lg bg-[#FAF9F7] border border-stone-200/70 space-y-1.5">
            <span class="text-xs font-extrabold text-violet-700">{{ locale.t('home.wf1Kicker') }}</span>
            <h3 class="text-sm font-bold text-zinc-900">{{ locale.t('home.wf1Title') }}</h3>
            <p class="text-xs text-zinc-600 leading-relaxed">
              {{ locale.t('home.wf1Desc') }}
            </p>
          </div>

          <div class="p-4 rounded-lg bg-[#FAF9F7] border border-stone-200/70 space-y-1.5">
            <span class="text-xs font-extrabold text-violet-700">{{ locale.t('home.wf2Kicker') }}</span>
            <h3 class="text-sm font-bold text-zinc-900">{{ locale.t('home.wf2Title') }}</h3>
            <p class="text-xs text-zinc-600 leading-relaxed">
              {{ locale.t('home.wf2Desc') }}
            </p>
          </div>

          <div class="p-4 rounded-lg bg-[#FAF9F7] border border-stone-200/70 space-y-1.5">
            <span class="text-xs font-extrabold text-violet-700">{{ locale.t('home.wf3Kicker') }}</span>
            <h3 class="text-sm font-bold text-zinc-900">{{ locale.t('home.wf3Title') }}</h3>
            <p class="text-xs text-zinc-600 leading-relaxed">
              {{ locale.t('home.wf3Desc') }}
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Trust Metrics & Newsletter -->
    <section class="surface-panel p-5 sm:p-6">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div class="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4 sm:divide-x sm:divide-stone-200">
          <div class="flex items-center gap-3 sm:pr-4">
            <div class="w-9 h-9 rounded-lg bg-stone-100 text-zinc-700 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H3.75A1.5 1.5 0 0 0 2.25 6v12a1.5 1.5 0 0 0 1.5 1.5Z" />
              </svg>
            </div>
            <div>
              <p class="text-lg font-extrabold text-zinc-900 leading-none">{{ platformStats.artworks.toLocaleString() }}</p>
              <p class="text-[11px] text-zinc-500 mt-1">{{ locale.t('home.statArtworks') }}</p>
            </div>
          </div>

          <div class="flex items-center gap-3 sm:px-4">
            <div class="w-9 h-9 rounded-lg bg-stone-100 text-zinc-700 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
              </svg>
            </div>
            <div>
              <p class="text-lg font-extrabold text-zinc-900 leading-none">{{ platformStats.artists.toLocaleString() }}</p>
              <p class="text-[11px] text-zinc-500 mt-1">{{ locale.t('home.statArtists') }}</p>
            </div>
          </div>

          <div class="flex items-center gap-3 sm:px-4">
            <div class="w-9 h-9 rounded-lg bg-stone-100 text-zinc-700 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
              </svg>
            </div>
            <div>
              <p class="text-lg font-extrabold text-zinc-900 leading-none">{{ platformStats.completed_orders.toLocaleString() }}</p>
              <p class="text-[11px] text-zinc-500 mt-1">{{ locale.t('home.statCompletedOrders') }}</p>
            </div>
          </div>

          <div class="flex items-center gap-3 sm:pl-4">
            <div class="w-9 h-9 rounded-lg bg-stone-100 text-violet-700 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
              </svg>
            </div>
            <div>
              <p class="text-lg font-extrabold text-zinc-900 leading-none">{{ platformStats.customers.toLocaleString() }}</p>
              <p class="text-[11px] text-zinc-500 mt-1">{{ locale.t('home.statCustomers') }}</p>
            </div>
          </div>
        </div>

        <form @submit.prevent="handleNewsletter" class="lg:col-span-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            v-model="newsletterEmail"
            type="email"
            required
            :placeholder="locale.t('home.newsletterPlaceholder')"
            class="field-input flex-1"
          />
          <button type="submit" class="btn-primary shrink-0">
            {{ subscribed ? locale.t('home.newsletterSubscribed') : locale.t('home.newsletterBtn') }}
          </button>
        </form>
      </div>
    </section>
  </main>
</template>
