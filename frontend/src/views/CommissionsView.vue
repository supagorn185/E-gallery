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

const artists = ref(FALLBACK_ARTISTS);
const commissions = ref([]);
const feeRate = ref(0.05);
const message = ref('');
const errorMsg = ref('');
const refFiles = ref([]);
const disputeInputs = ref({});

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

const selectedArtist = computed(
  () => artists.value.find((a) => a.id === Number(form.artist_id)) || artists.value[0]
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

const loadData = async () => {
  try {
    const [artistRes, settingsRes] = await Promise.all([
      api.get('/artists?limit=30'),
      api.get('/settings/public'),
    ]);
    if (artistRes.data?.data?.length) artists.value = artistRes.data.data;
    feeRate.value = Number(settingsRes.data?.data?.fee_rate ?? 0.05);
  } catch {
    // fallback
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
  try {
    const fd = new FormData();
    fd.append('artist_id', form.artist_id);
    if (form.rate_id) fd.append('rate_id', form.rate_id);
    fd.append('title', form.title);
    fd.append('category', form.category);
    fd.append('size_label', form.size_label);
    fd.append('budget', form.budget);
    if (form.deadline) fd.append('deadline', form.deadline);
    fd.append('brief', form.brief);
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
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
    <!-- Request Form -->
    <section class="lg:col-span-5 surface-panel p-4 sm:p-6 h-fit">
      <div class="pb-4 border-b border-stone-100 mb-4">
        <h1 class="text-xl font-extrabold text-zinc-900">{{ locale.t('commissions.title') }}</h1>
        <p class="text-xs text-zinc-500 mt-1">{{ locale.t('commissions.subtitle') }}</p>
      </div>

      <div v-if="message" class="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{{ message }}</div>
      <div v-if="errorMsg" class="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">{{ errorMsg }}</div>

      <form @submit.prevent="submitCommission" class="space-y-3.5">
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.selectArtist') }}</label>
          <select v-model="form.artist_id" class="field-input">
            <option v-for="a in artists" :key="a.id" :value="a.id">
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
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.selectPackage') }}</label>
          <select v-model="form.rate_id" class="field-input">
            <option value="">{{ locale.t('commissions.customPackage') }}</option>
            <option v-for="r in artistRates" :key="r.id" :value="r.id">
              {{ r.title }} ({{ r.size_label }}) — ฿{{ Number(r.base_price).toLocaleString() }}
            </option>
          </select>
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.jobTitle') }}</label>
          <input
            v-model="form.title"
            type="text"
            required
            :placeholder="locale.t('commissions.jobTitlePlaceholder')"
            class="field-input"
          />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.budgetLabel') }}</label>
            <input v-model.number="form.budget" type="number" min="100" required class="field-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.deadlineLabel') }}</label>
            <input v-model="form.deadline" type="date" class="field-input" />
          </div>
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.refUploadLabel') }}</label>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg"
            @change="onRefFilesChange"
            class="block w-full max-w-full overflow-hidden text-xs text-zinc-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border file:border-stone-200 file:bg-white file:text-zinc-700 file:font-semibold"
          />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('commissions.briefLabel') }}</label>
          <textarea
            v-model="form.brief"
            rows="3"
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
        <router-link v-else to="/login" class="btn-primary w-full py-3 text-center">
          {{ locale.t('commissions.loginToSubmitBtn') }}
        </router-link>
      </form>
    </section>

    <!-- Commission Tracker -->
    <section class="lg:col-span-7 surface-panel p-4 sm:p-6">
      <h2 class="text-lg font-extrabold text-zinc-900 pb-4 border-b border-stone-100 mb-4">
        {{ locale.t('commissions.trackerTitle') }}
      </h2>

      <div v-if="!auth.isAuthenticated" class="p-8 text-center text-sm text-zinc-500">
        {{ locale.t('commissions.needLoginTracker') }}
      </div>

      <div v-else-if="commissions.length === 0" class="p-8 text-center text-sm text-zinc-500">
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
              <p class="text-xs text-zinc-500 flex flex-wrap items-center gap-1 mt-0.5">
                <span>{{ locale.t('commissions.artistLabel') }}</span>
                <router-link :to="{ name: 'user-profile', params: { id: item.artist_id } }" class="font-bold text-zinc-700 hover:text-violet-700 hover:underline">
                  {{ item.artist_name }}
                </router-link>
                <svg
                  v-if="item.artist_verified || item.artist_role === 'admin'"
                  class="w-3.5 h-3.5 inline"
                  :class="item.artist_role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                </svg>
                <span
                  v-if="item.artist_role === 'admin'"
                  class="text-[9px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 font-bold uppercase leading-none"
                >
                  Admin
                </span>
                <span>| {{ locale.t('commissions.customerLabel') }}</span>
                <router-link :to="{ name: 'user-profile', params: { id: item.customer_id } }" class="font-bold text-zinc-700 hover:text-violet-700 hover:underline">
                  {{ item.customer_name }}
                </router-link>
                <svg
                  v-if="item.customer_verified || item.customer_role === 'admin'"
                  class="w-3.5 h-3.5 inline"
                  :class="item.customer_role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                >
                  <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                </svg>
                <span
                  v-if="item.customer_role === 'admin'"
                  class="text-[9px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300 font-bold uppercase leading-none"
                >
                  Admin
                </span>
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
                  : 'bg-white text-zinc-400 border border-stone-200'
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
            <img :src="item.draft_url" alt="draft" class="max-h-48 rounded-lg border border-stone-200 object-contain" />
            <p v-if="item.draft_note" class="text-xs text-zinc-600">{{ locale.t('commissions.notePrefix') }} {{ item.draft_note }}</p>
          </div>

          <div v-if="item.status === 'completed' && item.final_file_url" class="pt-1">
            <button @click="downloadFinal(item.id, item.title)" class="btn-primary py-2 text-xs">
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
              :placeholder="locale.t('commissions.disputePlaceholder')"
              class="field-input py-1.5 text-xs flex-1"
            />
            <button @click="submitDispute(item.id)" class="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 shrink-0">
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
  </main>
</template>
