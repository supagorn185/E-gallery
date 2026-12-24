<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import { FALLBACK_ARTISTS } from '@/data/mockShowcase';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const locale = useLocaleStore();

const formSectionRef = ref(null);
const artists = ref(FALLBACK_ARTISTS);
const commissions = ref([]);
const feeRate = ref(0.05);
const message = ref('');
const errorMsg = ref('');
const refFiles = ref([]);
const disputeInputs = ref({});
const isDemoFallback = ref(false);
const openFaqIdx = ref(0);

const form = reactive({
  artist_id: Number(route.query.artist_id) || 3,
  rate_id: '',
  title: '',
  category: 'character',
  size_label: 'Standard',
  budget: 1000,
  deadline: '',
  brief: '',
});

const publicArtists = computed(() =>
  artists.value.filter((a) => a.role !== 'admin')
);

const openArtists = computed(() =>
  publicArtists.value.filter((a) => a.commission_open && (a.available_slots ?? 1) > 0)
);

const selectedArtist = computed(
  () =>
    publicArtists.value.find((a) => a.id === Number(form.artist_id)) ||
    openArtists.value[0] ||
    publicArtists.value[0]
);

const isArtistUnavailable = computed(
  () =>
    !selectedArtist.value ||
    !selectedArtist.value.commission_open ||
    (selectedArtist.value.available_slots ?? 1) <= 0
);
const artistRates = computed(() => selectedArtist.value?.rates || []);
const feeAmount = computed(() => Number((Number(form.budget || 0) * feeRate.value).toFixed(2)));
const artistNetAmount = computed(() => Number((Number(form.budget || 0) - feeAmount.value).toFixed(2)));
const totalWithFee = computed(() => Number(form.budget || 0));

watch(
  () => form.rate_id,
  (rateId) => {
    const chosen = artistRates.value.find((r) => r.id === Number(rateId));
    if (chosen) {
      form.budget = Number(chosen.base_price);
      form.size_label = chosen.size_label;
    }
  }
);

watch(
  () => form.artist_id,
  () => {
    form.rate_id = '';
  }
);

const selectArtistToHire = (artistId) => {
  form.artist_id = Number(artistId);
  const chosenArtist = publicArtists.value.find((a) => a.id === Number(artistId));
  if (chosenArtist?.commission_starting_price) {
    form.budget = Math.max(100, Number(chosenArtist.commission_starting_price));
  }
  formSectionRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const loadData = async () => {
  try {
    const [artistRes, settingsRes] = await Promise.all([
      api.get('/artists?limit=30'),
      api.get('/settings/public'),
    ]);
    if (artistRes.data?.data?.length) {
      artists.value = artistRes.data.data.filter((a) => a.role !== 'admin');
      isDemoFallback.value = false;
      if (!route.query.artist_id && openArtists.value.length > 0) {
        form.artist_id = openArtists.value[0].id;
      }
    }
    feeRate.value = Number(settingsRes.data?.data?.fee_rate ?? 0.05);
  } catch {
    artists.value = FALLBACK_ARTISTS;
    isDemoFallback.value = true;
  }

  if (auth.isAuthenticated) {
    try {
      const res = await api.get('/commissions');
      commissions.value = res.data?.data || [];
    } catch {
      commissions.value = [];
    }
  }
};

const onRefFilesChange = (e) => {
  refFiles.value = Array.from(e.target.files || []);
};

const submitCommission = async () => {
  message.value = '';
  errorMsg.value = '';
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: '/commissions' } });
    return;
  }
  if (String(form.title || '').trim().length < 3) {
    errorMsg.value = locale.lang === 'en' ? 'Commission title must be at least 3 characters' : 'หัวข้องานต้องมีความยาวอย่างน้อย 3 ตัวอักษร';
    return;
  }
  try {
    const fd = new FormData();
    fd.append('artist_id', form.artist_id);
    if (form.rate_id) fd.append('rate_id', form.rate_id);
    fd.append('title', form.title.trim());
    fd.append('category', form.category);
    fd.append('size_label', form.size_label);
    fd.append('budget', form.budget);
    if (form.deadline) fd.append('deadline', form.deadline);
    fd.append('brief', form.brief.trim());
    for (const file of refFiles.value) {
      fd.append('references', file);
    }

    const res = await api.post('/commissions', fd);
    form.title = '';
    form.brief = '';
    refFiles.value = [];
    router.push({ name: 'payment', query: { type: 'commission', id: res.data.data.id } });
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('commissions.errSubmit');
  }
};

const downloadFinal = async (id, title) => {
  try {
    const res = await api.get(`/commissions/${id}/download`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${title || 'commission-final'}.png`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('commissions.errDownload');
  }
};

const submitDispute = async (id) => {
  const reason = disputeInputs.value[id];
  if (!reason || !reason.trim()) {
    errorMsg.value = locale.t('commissions.errDisputeEmpty');
    return;
  }
  try {
    await api.post(`/commissions/${id}/dispute`, { reason });
    message.value = locale.t('commissions.msgDisputeSent');
    disputeInputs.value[id] = '';
    await loadData();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('commissions.errDispute');
  }
};

const progressSteps = computed(() => [
  { key: 'queued', label: locale.t('commissions.steps.queued') },
  { key: 'in_progress', label: locale.t('commissions.steps.in_progress') },
  { key: 'review', label: locale.t('commissions.steps.review') },
  { key: 'completed', label: locale.t('commissions.steps.completed') },
]);

const stepIndex = (status) => progressSteps.value.findIndex((s) => s.key === status);

onMounted(loadData);
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6">
    <!-- Top Public Showcase for Open Commission Artists (Visible to Guests & Users) -->
    <section class="surface-panel p-4 sm:p-6 space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 pb-4">
        <div>
          <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">{{ locale.t('commissions.openArtistsTitle') }}</h1>
          <p class="text-xs sm:text-sm text-zinc-600 mt-1">{{ locale.t('commissions.openArtistsSub') }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <router-link
            v-if="!auth.isAuthenticated"
            to="/login?redirect=/commissions"
            class="btn-primary text-xs px-4 py-2"
          >
            {{ locale.t('commissions.loginToSubmitBtn') }}
          </router-link>
          <router-link to="/artists" class="btn-secondary text-xs px-3.5 py-2">
            {{ locale.t('home.allArtists') }}
          </router-link>
        </div>
      </div>

      <div v-if="isDemoFallback" class="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
        {{ locale.t('card.demoBadge') }} — {{ locale.t('marketplace.demoBannerNotice') }}
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <article
          v-for="artist in (openArtists.length ? openArtists : publicArtists)"
          :key="artist.id"
          class="p-4 rounded-xl bg-[#FAF9F7] border transition flex flex-col justify-between gap-3"
          :class="Number(form.artist_id) === artist.id ? 'border-violet-500 ring-2 ring-violet-500/20 bg-white' : 'border-stone-200/80'"
        >
          <div class="space-y-2.5">
            <div class="flex items-start justify-between gap-2.5">
              <div class="flex items-center gap-2.5 min-w-0">
                <img
                  v-if="artist.avatar_url"
                  :src="artist.avatar_url"
                  @error="artist.avatar_url = ''"
                  loading="lazy"
                  decoding="async"
                  :alt="locale.t('card.avatarAlt', { name: artist.display_name })"
                  class="w-10 h-10 rounded-xl object-cover border border-stone-200 shrink-0"
                />
                <div
                  v-else
                  class="w-10 h-10 rounded-xl bg-zinc-900 text-white text-sm font-extrabold flex items-center justify-center shrink-0"
                >
                  {{ (artist.display_name || 'A').charAt(0) }}
                </div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1">
                    <h2 class="text-sm font-extrabold text-zinc-900 truncate">{{ artist.display_name }}</h2>
                    <svg
                      v-if="artist.is_verified"
                      class="w-3.5 h-3.5 text-sky-600 shrink-0"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                    >
                      <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                    </svg>
                  </div>
                  <p class="text-[11px] text-zinc-600">
                    {{ locale.t('commissions.startingFrom', { price: Number(artist.commission_starting_price || 500).toLocaleString() }) }}
                    · {{ locale.t('commissions.turnaroundDays', { days: artist.turnaround_days || 7 }) }}
                  </p>
                </div>
              </div>
              <span
                class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-md border"
                :class="
                  artist.commission_open && (artist.available_slots ?? 1) > 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-stone-100 text-zinc-600 border-stone-200'
                "
              >
                {{ locale.t('commissions.slotsLeftBadge', { slots: artist.available_slots ?? 5, max: artist.max_queue ?? 5 }) }}
              </span>
            </div>

            <div v-if="artist.rates?.length" class="space-y-1 bg-white rounded-lg p-2.5 border border-stone-200/70">
              <div
                v-for="r in artist.rates.slice(0, 2)"
                :key="r.id"
                class="flex items-center justify-between gap-2 text-xs"
              >
                <span class="text-zinc-700 truncate">{{ r.title }} ({{ r.size_label }})</span>
                <span class="font-bold text-violet-700 shrink-0">฿{{ Number(r.base_price).toLocaleString() }}</span>
              </div>
            </div>
            <p v-else class="text-xs text-zinc-600 line-clamp-2">{{ artist.bio || locale.t('artists.noBio') }}</p>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-1">
            <router-link :to="{ name: 'user-profile', params: { id: artist.id } }" class="btn-secondary py-2 text-xs">
              {{ locale.t('artists.profileBtn') }}
            </router-link>
            <button
              type="button"
              @click="selectArtistToHire(artist.id)"
              :disabled="!artist.commission_open || (artist.available_slots ?? 1) <= 0"
              class="btn-primary py-2 text-xs"
            >
              {{ locale.t('commissions.selectToHireBtn') }}
            </button>
          </div>
        </article>
      </div>
    </section>

    <div ref="formSectionRef" class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
      <!-- Request Form -->
      <section class="lg:col-span-5 surface-panel p-4 sm:p-6 h-fit">
        <div class="pb-4 border-b border-stone-100 mb-4">
          <h2 class="text-xl font-extrabold text-zinc-900">{{ locale.t('commissions.title') }}</h2>
          <p class="text-xs text-zinc-600 mt-1">{{ locale.t('commissions.subtitle') }}</p>
        </div>

        <div v-if="message" class="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{{ message }}</div>
        <div v-if="errorMsg" class="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">{{ errorMsg }}</div>

        <form @submit.prevent="submitCommission" class="space-y-3.5">
          <div>
            <label for="comm-artist" class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.selectArtist') }}</label>
            <select id="comm-artist" v-model="form.artist_id" class="field-input">
              <option v-for="a in publicArtists" :key="a.id" :value="a.id">
                {{ locale.t('commissions.artistOptionMeta', { name: a.display_name, slots: a.available_slots ?? 5, max: a.max_queue ?? 5, price: Number(a.commission_starting_price || 500).toLocaleString() }) }}
              </option>
            </select>
          </div>

          <div v-if="selectedArtist" class="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200/80 text-xs flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-zinc-700">
              {{ locale.t('commissions.queueStatusText', { slots: selectedArtist.available_slots ?? 5, max: selectedArtist.max_queue ?? 5 }) }}
            </span>
            <span class="font-bold" :class="selectedArtist.commission_open ? 'text-emerald-700' : 'text-rose-600'">
              {{ selectedArtist.commission_open ? locale.t('commissions.openText') : locale.t('commissions.closedText') }}
            </span>
          </div>

          <div v-if="artistRates.length > 0">
            <label for="comm-rate" class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.selectPackage') }}</label>
            <select id="comm-rate" v-model="form.rate_id" class="field-input">
              <option value="">{{ locale.t('commissions.customPackage') }}</option>
              <option v-for="r in artistRates" :key="r.id" :value="r.id">
                {{ r.title }} ({{ r.size_label }}) — ฿{{ Number(r.base_price).toLocaleString() }}
              </option>
            </select>
          </div>

          <div>
            <label for="comm-title" class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.jobTitle') }}</label>
            <input
              id="comm-title"
              v-model="form.title"
              type="text"
              minlength="3"
              required
              :placeholder="locale.t('commissions.jobTitlePlaceholder')"
              class="field-input"
            />
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label for="comm-budget" class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.budgetLabel') }}</label>
              <input id="comm-budget" v-model.number="form.budget" type="number" min="100" required class="field-input" />
            </div>
            <div>
              <label for="comm-deadline" class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.deadlineLabel') }}</label>
              <input id="comm-deadline" v-model="form.deadline" type="date" class="field-input" />
            </div>
          </div>

          <div>
            <label for="comm-refs" class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.refUploadLabel') }}</label>
            <input
              id="comm-refs"
              type="file"
              multiple
              accept="image/png,image/jpeg"
              @change="onRefFilesChange"
              class="block w-full max-w-full overflow-hidden text-xs text-zinc-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-stone-200 file:bg-white file:text-zinc-700 file:font-semibold"
            />
          </div>

          <div>
            <label for="comm-brief" class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.briefLabel') }}</label>
            <textarea
              id="comm-brief"
              v-model="form.brief"
              rows="3"
              minlength="5"
              required
              :placeholder="locale.t('commissions.briefPlaceholder')"
              class="field-input"
            ></textarea>
          </div>

          <div class="p-3.5 rounded-lg bg-[#FAF9F7] border border-stone-200 space-y-1 text-xs">
            <div class="flex justify-between text-zinc-600">
              <span>{{ locale.t('commissions.artistReceives') }}</span>
              <span>฿{{ artistNetAmount.toLocaleString() }}</span>
            </div>
            <div class="flex justify-between text-zinc-600">
              <span>{{ locale.t('commissions.adminFee', { percent: Math.round(feeRate * 100) }) }}</span>
              <span>฿{{ feeAmount.toLocaleString() }}</span>
            </div>
            <div class="flex justify-between pt-1.5 border-t border-stone-200 font-extrabold text-sm text-zinc-900">
              <span>{{ locale.t('commissions.totalPayable') }}</span>
              <span class="text-violet-700">฿{{ totalWithFee.toLocaleString() }}</span>
            </div>
          </div>

          <button v-if="auth.isAuthenticated" type="submit" :disabled="isArtistUnavailable" class="btn-primary w-full py-3">
            {{ isArtistUnavailable ? locale.t('commissions.closedText') : locale.t('commissions.submitBtn') }}
          </button>
          <router-link v-else to="/login?redirect=/commissions" class="btn-primary w-full py-3 text-center">
            {{ locale.t('commissions.loginToSubmitBtn') }}
          </router-link>
        </form>
      </section>

      <!-- Right Column: Commission Tracker (Logged in) + Guide & FAQ -->
      <div class="lg:col-span-7 space-y-5 sm:space-y-6">
        <section v-if="auth.isAuthenticated" class="surface-panel p-4 sm:p-6">
          <h2 class="text-lg font-extrabold text-zinc-900 pb-4 border-b border-stone-100 mb-4">
            {{ locale.t('commissions.trackerTitle') }}
          </h2>

          <div v-if="commissions.length === 0" class="p-8 text-center text-sm text-zinc-600">
            {{ locale.t('commissions.emptyList') }}
          </div>

          <div v-else class="space-y-4">
            <div
              v-for="item in commissions"
              :key="item.id"
              class="p-3.5 sm:p-4 rounded-xl border border-stone-200 bg-[#FAF9F7] space-y-3"
            >
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="min-w-0 flex-1">
                  <h3 class="text-sm font-extrabold text-zinc-900 break-words">{{ item.title }}</h3>
                  <p class="text-xs text-zinc-600 flex flex-wrap items-center gap-1 mt-0.5">
                    <span>{{ locale.t('commissions.artistLabel') }}</span>
                    <router-link :to="{ name: 'user-profile', params: { id: item.artist_id } }" class="font-bold text-zinc-800 hover:text-violet-700 hover:underline">
                      {{ item.artist_name }}
                    </router-link>
                    <span>| {{ locale.t('commissions.customerLabel') }}</span>
                    <router-link :to="{ name: 'user-profile', params: { id: item.customer_id } }" class="font-bold text-zinc-800 hover:text-violet-700 hover:underline">
                      {{ item.customer_name }}
                    </router-link>
                  </p>
                </div>
                <div class="text-right shrink-0">
                  <p class="text-sm font-extrabold text-zinc-900">฿{{ Number(item.total_amount || item.budget).toLocaleString() }}</p>
                  <span class="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-md bg-white border border-stone-200 text-zinc-700 uppercase">
                    {{ item.status }}
                  </span>
                </div>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                <div
                  v-for="(step, idx) in progressSteps"
                  :key="step.key"
                  class="text-center p-1.5 rounded-md text-[11px] font-bold"
                  :class="
                    stepIndex(item.status) >= idx
                      ? 'bg-violet-700 text-white'
                      : 'bg-white text-zinc-500 border border-stone-200'
                  "
                >
                  {{ idx + 1 }}. {{ step.label }}
                </div>
              </div>

              <p class="text-xs text-zinc-700 bg-white p-3 rounded-lg border border-stone-200/80">{{ item.brief }}</p>

              <div v-if="item.reference_urls?.length" class="flex flex-wrap gap-2">
                <a
                  v-for="(refUrl, idx) in item.reference_urls"
                  :key="idx"
                  :href="refUrl"
                  target="_blank"
                  class="text-xs text-violet-700 font-semibold underline"
                >
                  {{ locale.t('commissions.refItem', { num: idx + 1 }) }}
                </a>
              </div>

              <div v-if="item.draft_url" class="p-3 rounded-lg bg-white border border-violet-200 space-y-2">
                <p class="text-xs font-bold text-violet-800">{{ locale.t('commissions.draftHeading') }}</p>
                <img :src="item.draft_url" :alt="`${item.title} draft`" loading="lazy" class="max-h-48 rounded-lg border border-stone-200 object-contain" />
                <p v-if="item.draft_note" class="text-xs text-zinc-600">{{ locale.t('commissions.notePrefix') }} {{ item.draft_note }}</p>
              </div>

              <div v-if="item.status === 'completed' && item.final_file_url" class="pt-1">
                <button type="button" @click="downloadFinal(item.id, item.title)" class="btn-primary py-2 text-xs">
                  {{ locale.t('commissions.downloadFinal') }}
                </button>
              </div>

              <div v-if="auth.role === 'customer' && item.payment_status !== 'verified'" class="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200">
                <router-link
                  :to="{ name: 'payment', query: { type: 'commission', id: item.id } }"
                  class="btn-primary py-1.5 px-3.5 text-xs"
                >
                  {{ item.slip_url ? locale.t('commissions.goPaymentOrReupload') : locale.t('commissions.goPayment') }}
                </router-link>
                <a v-if="item.slip_url" :href="item.slip_url" target="_blank" class="text-xs text-violet-700 font-semibold underline">
                  {{ locale.t('commissions.viewSlip') }}
                </a>
              </div>

              <div
                v-if="item.status !== 'completed' && item.status !== 'cancelled' && item.status !== 'disputed'"
                class="flex flex-col sm:flex-row gap-2 pt-2 border-t border-stone-200"
              >
                <input
                  v-model="disputeInputs[item.id]"
                  type="text"
                  :aria-label="locale.t('commissions.disputePlaceholder')"
                  :placeholder="locale.t('commissions.disputePlaceholder')"
                  class="field-input py-1.5 text-xs flex-1"
                />
                <button type="button" @click="submitDispute(item.id)" class="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 shrink-0">
                  {{ locale.t('commissions.disputeBtn') }}
                </button>
              </div>
              <p v-if="item.status === 'disputed'" class="text-xs text-rose-700 font-semibold">
                {{ locale.t('commissions.disputeReasonPrefix') }} {{ item.dispute_reason }}
              </p>
              <p v-if="item.dispute_resolution" class="text-xs text-emerald-700 font-semibold">
                {{ locale.t('commissions.disputeResolutionPrefix') }} {{ item.dispute_resolution }}
              </p>
            </div>
          </div>
        </section>

        <!-- How-to-Commission Steps (Always helpful, prominently placed when guest) -->
        <section class="surface-panel p-4 sm:p-6 space-y-4">
          <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">
            {{ locale.t('commissions.howToTitle') }}
          </h2>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              v-for="(step, idx) in locale.t('commissions.howToSteps')"
              :key="idx"
              class="p-3.5 rounded-xl bg-[#FAF9F7] border border-stone-200/80 space-y-1"
            >
              <p class="text-xs font-extrabold text-violet-700">{{ step.title }}</p>
              <p class="text-xs text-zinc-600 leading-relaxed">{{ step.desc }}</p>
            </div>
          </div>

          <div v-if="!auth.isAuthenticated" class="p-4 rounded-xl bg-violet-50 border border-violet-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="space-y-1">
              <p class="text-sm font-extrabold text-violet-950">{{ locale.t('commissions.guestTrackerTitle') }}</p>
              <p class="text-xs text-violet-900/80 leading-relaxed">{{ locale.t('commissions.guestTrackerDesc') }}</p>
            </div>
            <router-link to="/login?redirect=/commissions" class="btn-primary text-xs px-4 py-2.5 shrink-0">
              {{ locale.t('commissions.loginToSubmitBtn') }}
            </router-link>
          </div>
        </section>

        <!-- Commission FAQ -->
        <section class="surface-panel p-4 sm:p-6 space-y-3">
          <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">
            {{ locale.t('commissions.faqTitle') }}
          </h2>
          <div class="space-y-2">
            <div
              v-for="(faq, idx) in locale.t('commissions.faqs')"
              :key="idx"
              class="rounded-xl border border-stone-200 bg-[#FAF9F7] overflow-hidden"
            >
              <button
                type="button"
                @click="openFaqIdx = openFaqIdx === idx ? -1 : idx"
                :aria-expanded="openFaqIdx === idx"
                class="w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-zinc-900 hover:bg-white transition"
              >
                <span>{{ faq.q }}</span>
                <span class="text-violet-700 font-extrabold shrink-0">{{ openFaqIdx === idx ? '−' : '+' }}</span>
              </button>
              <div v-if="openFaqIdx === idx" class="px-4 pb-3.5 pt-1 text-xs text-zinc-700 leading-relaxed bg-white border-t border-stone-100">
                {{ faq.a }}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </main>
</template>
