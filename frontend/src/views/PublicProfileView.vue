<script setup>
import { ref, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/api/client';
import ArtworkCard from '@/components/ArtworkCard.vue';
import { formatCompactCount } from '@/data/mockShowcase';
import { useLocaleStore } from '@/stores/locale';
import { applySeoMeta } from '@/utils/seo';

const route = useRoute();
const locale = useLocaleStore();
const profile = ref(null);
const loading = ref(true);
const errorMsg = ref('');

const syncProfileSeo = () => {
  if (!profile.value) return;
  applySeoMeta({
    title: `${profile.value.display_name} (@${profile.value.username}) | E-gallery`,
    description: profile.value.bio || locale.t('publicProfile.noBio'),
    path: route.path,
    image: profile.value.avatar_url || undefined,
    type: 'profile',
    lang: locale.lang,
  });
};

const loadProfile = async () => {
  loading.value = true;
  errorMsg.value = '';
  try {
    const { data } = await api.get(`/auth/users/${route.params.id}`);
    profile.value = data.data;
    syncProfileSeo();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('publicProfile.notFound');
    profile.value = null;
  } finally {
    loading.value = false;
  }
};

watch(() => route.params.id, loadProfile);
watch(() => locale.lang, syncProfileSeo);
onMounted(loadProfile);
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
    <div v-if="loading" class="surface-panel p-12 text-center text-sm text-zinc-500">
      {{ locale.t('publicProfile.loading') }}
    </div>

    <div v-else-if="!profile" class="surface-panel p-10 text-center space-y-3">
      <p class="text-sm font-bold text-rose-700">{{ errorMsg }}</p>
      <router-link to="/" class="btn-secondary text-xs">{{ locale.t('publicProfile.backHome') }}</router-link>
    </div>

    <template v-else>
      <!-- Profile Header -->
      <section class="surface-panel p-4 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
        <div class="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
          <div class="relative shrink-0">
            <img
              v-if="profile.avatar_url"
              :src="profile.avatar_url"
              @error="profile.avatar_url = ''"
              loading="lazy"
              decoding="async"
              class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-stone-200"
              :alt="locale.t('card.avatarAlt', { name: profile.display_name })"
            />
            <div
              v-else
              class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-zinc-900 text-white text-xl sm:text-2xl font-extrabold flex items-center justify-center"
            >
              {{ (profile.display_name || 'U').charAt(0) }}
            </div>
            <span
              v-if="profile.is_verified || profile.role === 'admin'"
              class="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white flex items-center justify-center shadow"
            >
              <svg
                class="w-5 h-5"
                :class="profile.role === 'admin' ? 'text-amber-500' : 'text-sky-500'"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
              </svg>
            </span>
          </div>

          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900 break-words">{{ profile.display_name }}</h1>
              <svg
                v-if="profile.is_verified || profile.role === 'admin'"
                class="w-4 h-4 shrink-0"
                :class="profile.role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
              </svg>
              <span
                v-if="profile.role === 'admin'"
                class="text-[11px] px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 uppercase font-bold leading-none"
              >
                Admin
              </span>
              <span
                v-else-if="profile.is_verified"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-sky-50 text-sky-700 border border-sky-200"
              >
                {{ locale.t('publicProfile.verifiedCreator') }}
              </span>
              <span
                v-if="profile.role !== 'admin'"
                class="text-[11px] px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 uppercase font-bold"
              >
                {{ profile.role }}
              </span>
            </div>
            <p class="text-xs text-zinc-500">@{{ profile.username }}</p>
            <p class="text-sm text-zinc-600 max-w-2xl leading-relaxed pt-1">
              {{ profile.bio || locale.t('publicProfile.noBio') }}
            </p>
          </div>
        </div>

        <div v-if="profile.role === 'artist' || profile.role === 'admin'" class="flex flex-col sm:items-end gap-2 shrink-0 w-full md:w-auto pt-2 md:pt-0 border-t md:border-t-0 border-stone-100">
          <div class="text-xs text-zinc-600 flex flex-wrap items-center gap-3">
            <span>{{ locale.t('publicProfile.totalSales') }} <strong class="text-zinc-900">{{ formatCompactCount(profile.total_sales) }}</strong></span>
            <span>{{ locale.t('publicProfile.availableSlots') }} <strong class="text-zinc-900">{{ profile.available_slots }} / {{ profile.max_queue }}</strong></span>
          </div>
          <router-link
            v-if="profile.commission_open && profile.available_slots > 0"
            :to="{ name: 'commissions', query: { artist_id: profile.id } }"
            class="btn-primary text-xs px-5 py-2.5 w-full sm:w-auto"
          >
            {{ locale.t('publicProfile.hireBtn') }}
          </router-link>
          <button
            v-else
            type="button"
            disabled
            class="btn-secondary text-xs px-5 py-2.5 w-full sm:w-auto opacity-60 cursor-not-allowed"
          >
            {{ locale.t('publicProfile.commissionClosed') }}
          </button>
        </div>
      </section>

      <!-- Commission Rates (if Artist or Admin) -->
      <section v-if="(profile.role === 'artist' || profile.role === 'admin') && profile.rates?.length" class="surface-panel p-4 sm:p-6 space-y-3">
        <div class="flex items-center justify-between border-b border-stone-100 pb-3">
          <h2 class="text-base font-extrabold text-zinc-900">{{ locale.t('publicProfile.ratesTitle') }}</h2>
          <span
            class="px-2.5 py-0.5 rounded-md text-xs font-bold"
            :class="
              profile.commission_open && profile.available_slots > 0
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-stone-100 text-zinc-500'
            "
          >
            {{ profile.commission_open && profile.available_slots > 0 ? locale.t('publicProfile.commissionOpen') : locale.t('publicProfile.commissionClosed') }}
          </span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div v-for="r in profile.rates" :key="r.id" class="p-4 rounded-xl bg-[#FAF9F7] border border-stone-200/80 space-y-1">
            <div class="flex justify-between items-start gap-2">
              <p class="text-sm font-bold text-zinc-900">{{ r.title }}</p>
              <span class="text-sm font-extrabold text-violet-700 shrink-0">฿{{ Number(r.base_price).toLocaleString() }}</span>
            </div>
            <p class="text-xs text-zinc-500">{{ locale.t('publicProfile.sizeLabel') }} {{ r.size_label }}</p>
            <p v-if="r.description" class="text-xs text-zinc-600 pt-1">{{ r.description }}</p>
          </div>
        </div>
      </section>

      <!-- Artist Portfolio Artworks -->
      <section v-if="profile.role === 'artist' || profile.role === 'admin'" class="space-y-4">
        <h2 class="text-lg font-extrabold text-zinc-900">{{ locale.t('publicProfile.artworksTitle', { name: profile.display_name, count: profile.artworks?.length || 0 }) }}</h2>
        <div v-if="!profile.artworks?.length" class="surface-panel p-10 text-center text-sm text-zinc-500">
          {{ locale.t('publicProfile.noArtworks') }}
        </div>
        <div v-else class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <ArtworkCard v-for="art in profile.artworks" :key="art.id" :artwork="art" />
        </div>
      </section>
    </template>
  </main>
</template>
