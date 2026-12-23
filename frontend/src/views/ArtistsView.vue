<script setup>
import { ref, computed, onMounted } from 'vue';
import api from '@/api/client';
import { FALLBACK_ARTISTS, formatCompactCount } from '@/data/mockShowcase';
import { useLocaleStore } from '@/stores/locale';
import { useAuthStore } from '@/stores/auth';

const locale = useLocaleStore();
const auth = useAuthStore();
const artists = ref(FALLBACK_ARTISTS);
const searchText = ref('');
const openOnly = ref(false);
const adminCommissionOpen = ref(Boolean(auth.user?.commission_open));
const togglingCommission = ref(false);

const filteredArtists = computed(() => {
  const q = searchText.value.trim().toLowerCase();
  return artists.value.filter((artist) => {
    const isOpen = artist.commission_open && (artist.available_slots ?? 1) > 0;
    if (openOnly.value && !isOpen) return false;
    if (q) {
      const name = (artist.display_name || '').toLowerCase();
      const bio = (artist.bio || '').toLowerCase();
      if (!name.includes(q) && !bio.includes(q)) return false;
    }
    return true;
  });
});

const fetchArtists = async () => {
  try {
    const { data } = await api.get('/artists?limit=30');
    if (data.data) artists.value = data.data;
  } catch {
    // fallback
  }
};

const toggleAdminCommission = async () => {
  if (auth.role !== 'admin' || togglingCommission.value) return;
  togglingCommission.value = true;
  try {
    const nextOpen = !adminCommissionOpen.value;
    const { data } = await api.put('/artists/me/commission-settings', {
      commission_open: nextOpen,
    });
    adminCommissionOpen.value = Boolean(data?.data?.commission_open ?? nextOpen);
    await Promise.all([auth.fetchMe(), fetchArtists()]);
  } finally {
    togglingCommission.value = false;
  }
};

onMounted(async () => {
  await fetchArtists();
  if (auth.role === 'admin') {
    const me = await auth.fetchMe();
    if (me) adminCommissionOpen.value = Boolean(me.commission_open);
  }
});
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
    <div class="surface-panel p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">{{ locale.t('artists.title') }}</h1>
        <p class="text-xs text-zinc-500 mt-1">{{ locale.t('artists.subtitle') }}</p>
      </div>
      <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <input
          v-model="searchText"
          type="text"
          :placeholder="locale.t('artists.searchPlaceholder')"
          class="field-input w-full sm:w-52 py-2"
        />
        <button
          type="button"
          @click="openOnly = !openOnly"
          class="px-3.5 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap"
          :class="
            openOnly
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
              : 'bg-white text-zinc-700 border-stone-200 hover:border-emerald-300'
          "
        >
          {{ locale.t('artists.openOnly') }}
        </button>
        <button
          v-if="auth.role === 'admin'"
          type="button"
          :disabled="togglingCommission"
          @click="toggleAdminCommission"
          class="px-3.5 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap disabled:opacity-60"
          :class="
            adminCommissionOpen
              ? 'bg-amber-500 text-white border-amber-500 shadow-sm hover:bg-amber-600'
              : 'bg-white text-zinc-700 border-stone-200 hover:border-amber-400'
          "
        >
          {{ adminCommissionOpen ? locale.t('artists.adminOpenToggleOn') : locale.t('artists.adminOpenToggleOff') }}
        </button>
        <router-link to="/commissions" class="btn-primary text-xs w-full sm:w-auto whitespace-nowrap">
          {{ locale.t('artists.goCommission') }}
        </router-link>
      </div>
    </div>

    <div v-if="filteredArtists.length === 0" class="surface-panel p-10 text-center space-y-2">
      <p class="text-sm font-bold text-zinc-700">{{ locale.t('artists.emptyFiltered') }}</p>
      <button @click="searchText = ''; openOnly = false" class="btn-secondary text-xs">
        {{ locale.t('artists.showAllArtists') }}
      </button>
    </div>

    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
      <article
        v-for="artist in filteredArtists"
        :key="artist.id"
        class="surface-panel p-4 sm:p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 hover:border-violet-300/80 hover:shadow-card transition-all duration-200"
      >
        <div class="space-y-3.5">
          <router-link :to="{ name: 'user-profile', params: { id: artist.id } }" class="flex items-start gap-3.5 group">
            <img
              v-if="artist.avatar_url"
              :src="artist.avatar_url"
              @error="artist.avatar_url = ''"
              class="w-12 h-12 rounded-xl object-cover shrink-0 border border-stone-200"
              alt="artist"
            />
            <div
              v-else
              class="w-12 h-12 rounded-xl bg-zinc-900 text-white text-lg font-extrabold flex items-center justify-center shrink-0"
            >
              {{ artist.display_name.charAt(0) }}
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <h2 class="text-base font-extrabold text-zinc-900 truncate group-hover:text-violet-700 transition">{{ artist.display_name }}</h2>
                <svg
                  v-if="artist.is_verified || artist.role === 'admin'"
                  class="w-4 h-4 shrink-0"
                  :class="artist.role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                </svg>
                <span
                  v-if="artist.role === 'admin'"
                  class="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 font-bold uppercase"
                >
                  Admin
                </span>
              </div>
              <p class="text-xs text-zinc-500 line-clamp-2 mt-0.5 leading-relaxed">
                {{ artist.bio || locale.t('artists.noBio') }}
              </p>
            </div>
          </router-link>

          <div v-if="artist.rates?.length" class="bg-[#FAF9F7] rounded-lg border border-stone-200/70 p-3 space-y-1.5">
            <p class="text-[11px] font-bold text-zinc-500 uppercase tracking-wide">{{ locale.t('artists.rateTiers') }}</p>
            <div v-for="rate in artist.rates.slice(0, 2)" :key="rate.id" class="flex justify-between text-xs text-zinc-700">
              <span class="truncate">{{ rate.title }} ({{ rate.size_label }})</span>
              <span class="font-bold text-zinc-900 shrink-0 ml-2">฿{{ Number(rate.base_price).toLocaleString() }}</span>
            </div>
          </div>
        </div>

        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-100 text-xs">
            <div>
              <span class="text-zinc-400">{{ locale.t('artists.soldLabel') }}</span>
              <span class="font-bold text-zinc-800 ml-1">{{ formatCompactCount(artist.total_sales || 0) }} {{ locale.t('artists.timesUnit') }}</span>
            </div>
            <div>
              <span class="text-zinc-400">{{ locale.t('artists.slotsLabel') }}</span>
              <span class="font-bold text-zinc-800 ml-1">
                {{ artist.available_slots ?? 5 }} / {{ artist.max_queue ?? 5 }}
              </span>
            </div>
            <span
              class="px-2.5 py-0.5 rounded-md text-[11px] font-bold"
              :class="
                artist.commission_open && (artist.available_slots ?? 1) > 0
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-stone-100 text-zinc-500'
              "
            >
              {{ artist.commission_open && (artist.available_slots ?? 1) > 0 ? locale.t('artists.queueOpen') : locale.t('artists.queueClosed') }}
            </span>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <router-link
              :to="{ name: 'user-profile', params: { id: artist.id } }"
              class="btn-secondary text-xs py-2.5"
            >
              {{ locale.t('artists.profileBtn') }}
            </router-link>
            <router-link
              v-if="artist.commission_open && (artist.available_slots ?? 1) > 0"
              :to="{ name: 'commissions', query: { artist_id: artist.id } }"
              class="btn-primary text-xs py-2.5"
            >
              {{ locale.t('artists.hireBtn') }}
            </router-link>
            <button
              v-else
              type="button"
              disabled
              class="btn-secondary text-xs py-2.5 opacity-60 cursor-not-allowed"
            >
              {{ locale.t('artists.queueClosed') }}
            </button>
          </div>
        </div>
      </article>
    </div>
  </main>
</template>
