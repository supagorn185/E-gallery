<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/api/client';
import { useLocaleStore } from '@/stores/locale';

const route = useRoute();
const locale = useLocaleStore();

const paymentType = computed(() => (route.query.type === 'commission' ? 'commission' : 'order'));
const targetId = computed(() => Number(route.query.id));

const record = ref(null);
const loading = ref(true);
const qrData = ref(null);
const qrLoading = ref(false);
const qrError = ref('');
const checkingStatus = ref(false);
const isPaid = ref(false);

const method = ref('qr');
const slipFile = ref(null);
const slipPreview = ref('');
const submitting = ref(false);
const message = ref('');
const errorMsg = ref('');

let pollTimer = null;

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
};

const loadTarget = async () => {
  loading.value = true;
  errorMsg.value = '';
  try {
    if (!targetId.value) {
      errorMsg.value = locale.t('payment.noIdError');
      return;
    }
    const endpoint = paymentType.value === 'commission' ? '/commissions' : '/orders';
    const { data } = await api.get(endpoint);
    const found = (data.data || []).find((item) => Number(item.id) === targetId.value);
    if (!found) {
      errorMsg.value = locale.t('payment.notFoundInAccount');
      return;
    }
    record.value = found;

    const alreadyPaid =
      found.status === 'completed' ||
      found.status === 'paid' ||
      found.transaction?.status === 'verified' ||
      found.payment_status === 'verified';

    if (alreadyPaid) {
      isPaid.value = true;
      stopPolling();
    } else {
      await generateQR();
    }
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('payment.loadError');
  } finally {
    loading.value = false;
  }
};

const generateQR = async () => {
  qrLoading.value = true;
  qrError.value = '';
  try {
    const { data } = await api.post('/payments/qr', {
      type: paymentType.value,
      id: targetId.value,
    });
    qrData.value = data.data;
    if (data.data?.paid) {
      isPaid.value = true;
      stopPolling();
    } else if (data.data?.charge_id && !pollTimer) {
      pollTimer = setInterval(() => checkStatus(true), 4000);
    }
  } catch (err) {
    qrError.value = err.response?.data?.message || locale.t('payment.qrCreateError');
  } finally {
    qrLoading.value = false;
  }
};

const checkStatus = async (silent = false) => {
  if (!qrData.value?.charge_id || isPaid.value) return;
  if (!silent) checkingStatus.value = true;
  try {
    const { data } = await api.get(`/payments/status/${qrData.value.charge_id}`);
    if (data.data?.paid) {
      isPaid.value = true;
      stopPolling();
      message.value = locale.t('payment.qrSuccessMsg');
      await loadTarget();
    } else if (!silent) {
      message.value = locale.t('payment.gatewayStatus', { status: data.data?.charge_status || 'pending' });
    }
  } catch (err) {
    if (!silent) {
      errorMsg.value = err.response?.data?.message || locale.t('payment.checkError');
    }
  } finally {
    if (!silent) checkingStatus.value = false;
  }
};

const onSelectSlip = (e) => {
  const file = e.target.files?.[0] || null;
  slipFile.value = file;
  if (slipPreview.value) {
    URL.revokeObjectURL(slipPreview.value);
    slipPreview.value = '';
  }
  if (file) {
    slipPreview.value = URL.createObjectURL(file);
  }
};

const submitSlip = async () => {
  errorMsg.value = '';
  message.value = '';
  if (!slipFile.value) {
    errorMsg.value = locale.t('payment.selectSlipError');
    return;
  }
  submitting.value = true;
  try {
    const fd = new FormData();
    fd.append('slip', slipFile.value);
    const url =
      paymentType.value === 'commission'
        ? `/commissions/${targetId.value}/slip`
        : `/orders/${targetId.value}/slip`;
    await api.post(url, fd);
    message.value = locale.t('payment.slipSuccess');
    slipFile.value = null;
    await loadTarget();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('payment.slipError');
  } finally {
    submitting.value = false;
  }
};

const backRoute = computed(() => (paymentType.value === 'commission' ? '/commissions' : '/orders'));

onMounted(loadTarget);
onUnmounted(stopPolling);
</script>

<template>
  <main class="max-w-4xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
    <div>
      <router-link :to="backRoute" class="text-xs font-bold text-violet-700 hover:underline">
        {{ locale.t('payment.backToList') }}
      </router-link>
      <h1 class="text-2xl font-extrabold text-zinc-900 mt-1">{{ locale.t('payment.title') }}</h1>
      <p class="text-xs text-zinc-500 mt-0.5">
        {{ paymentType === 'commission' ? locale.t('payment.subtitleCommission') : locale.t('payment.subtitleOrder') }}
      </p>
    </div>

    <div v-if="loading" class="surface-panel p-10 text-center text-sm text-zinc-500">
      {{ locale.t('payment.loading') }}
    </div>

    <div v-else-if="!record" class="surface-panel p-8 text-center space-y-3">
      <p class="text-sm font-semibold text-rose-700">{{ errorMsg || locale.t('payment.notFound') }}</p>
      <router-link :to="backRoute" class="btn-secondary text-xs">{{ locale.t('payment.backBtn') }}</router-link>
    </div>

    <div v-else class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Left: Summary & Revenue Split -->
      <section class="lg:col-span-5 space-y-5">
        <div class="surface-panel p-4 sm:p-6 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
            <h2 class="text-base font-extrabold text-zinc-900">{{ locale.t('payment.summaryTitle') }}</h2>
            <span class="text-xs font-bold px-2.5 py-1 rounded-md bg-stone-100 text-zinc-700">
              {{ record.order_number || `COMM-${record.id}` }}
            </span>
          </div>

          <div v-if="paymentType === 'order' && record.items?.length" class="space-y-2">
            <div v-for="item in record.items" :key="item.id" class="flex justify-between text-xs text-zinc-700">
              <span class="truncate pr-2">{{ item.title }}</span>
              <span class="font-bold shrink-0">฿{{ Number(item.price).toLocaleString() }}</span>
            </div>
          </div>
          <div v-else class="text-xs text-zinc-700 flex justify-between">
            <span class="truncate pr-2">{{ record.title }}</span>
            <span class="font-bold shrink-0">฿{{ Number(record.total_amount || record.budget).toLocaleString() }}</span>
          </div>

          <div class="pt-3 border-t border-stone-100 space-y-1.5 text-xs">
            <div class="flex justify-between pt-1 text-base font-extrabold text-zinc-900">
              <span>{{ locale.t('payment.grossTotal') }}</span>
              <span class="text-violet-700">฿{{ Number(record.total_amount).toLocaleString() }}</span>
            </div>
            <div class="pt-2 border-t border-stone-100 text-[11px] text-zinc-500 space-y-1">
              <div class="flex justify-between">
                <span>{{ locale.t('payment.artistReceives') }}</span>
                <span>฿{{ Number(Number(record.total_amount) - Number(record.fee_amount || 0)).toLocaleString() }}</span>
              </div>
              <div class="flex justify-between">
                <span>{{ locale.t('payment.adminShare') }}</span>
                <span>฿{{ Number(record.fee_amount || 0).toLocaleString() }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Right: QR Payment Gateway / Manual Fallback -->
      <section class="lg:col-span-7 surface-panel p-4 sm:p-6 space-y-4">
        <div v-if="isPaid" class="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
          <div class="w-12 h-12 mx-auto rounded-full bg-emerald-600 text-white flex items-center justify-center">
            <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
            </svg>
          </div>
          <h2 class="text-lg font-extrabold text-emerald-900">{{ locale.t('payment.paidTitle') }}</h2>
          <p class="text-xs text-emerald-800">
            {{ locale.t('payment.paidDesc') }}
          </p>
          <router-link :to="backRoute" class="btn-primary text-xs">
            {{ paymentType === 'order' ? locale.t('payment.goOrdersDownload') : locale.t('payment.goCommissionsTrack') }}
          </router-link>
        </div>

        <template v-else>
          <div class="grid grid-cols-2 gap-2 bg-stone-100 p-1 rounded-lg">
            <button
              type="button"
              @click="method = 'qr'"
              class="py-2 rounded-md text-xs font-bold transition"
              :class="method === 'qr' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'"
            >
              {{ locale.t('payment.tabQr') }}
            </button>
            <button
              type="button"
              @click="method = 'slip'"
              class="py-2 rounded-md text-xs font-bold transition"
              :class="method === 'slip' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600'"
            >
              {{ locale.t('payment.tabSlip') }}
            </button>
          </div>

          <div v-if="message" class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            {{ message }}
          </div>
          <div v-if="errorMsg" class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            {{ errorMsg }}
          </div>

          <!-- QR Gateway View -->
          <div v-if="method === 'qr'" class="space-y-4 text-center">
            <div v-if="qrLoading" class="py-12 text-sm text-zinc-500">
              {{ locale.t('payment.qrLoading') }}
            </div>

            <div v-else-if="qrError" class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
              <p class="font-bold">{{ qrError }}</p>
              <p class="text-amber-700">{{ locale.t('payment.qrEnvHint') }}</p>
            </div>

            <div v-else-if="qrData?.qr_image_url" class="p-5 rounded-xl bg-[#FAF9F7] border border-stone-200 space-y-3">
              <p class="text-xs font-bold text-zinc-700">{{ locale.t('payment.qrInstruction') }}</p>
              <img
                :src="qrData.qr_image_url"
                alt="PromptPay QR Code"
                class="w-48 h-48 sm:w-56 sm:h-56 mx-auto rounded-xl bg-white p-2 border border-stone-200 object-contain"
              />
              <p class="text-lg font-extrabold text-violet-700">
                ฿{{ Number(qrData.amount).toLocaleString() }}
              </p>
              <p class="text-[11px] text-zinc-500">
                Charge ID: <span class="font-mono">{{ qrData.charge_id }}</span> · {{ locale.t('payment.chargePollNote') }}
              </p>
              <button
                type="button"
                @click="checkStatus(false)"
                :disabled="checkingStatus"
                class="btn-primary text-xs px-5 py-2.5"
              >
                {{ checkingStatus ? locale.t('payment.checkingGatewayBtn') : locale.t('payment.checkNowBtn') }}
              </button>
            </div>
          </div>

          <!-- Manual Slip Fallback -->
          <form v-else @submit.prevent="submitSlip" class="space-y-4">
            <div class="p-3.5 rounded-xl bg-[#FAF9F7] border border-stone-200 text-xs space-y-1">
              <p class="font-bold text-zinc-900">{{ locale.t('payment.manualBankTitle') }}</p>
              <p class="text-zinc-600">{{ locale.t('payment.manualBankAccount') }}</p>
            </div>

            <label class="block border-2 border-dashed border-stone-300 hover:border-violet-500 rounded-xl p-5 text-center cursor-pointer transition bg-[#FAF9F7]">
              <input type="file" accept="image/png,image/jpeg" @change="onSelectSlip" class="hidden" />
              <div v-if="slipPreview" class="space-y-2">
                <img :src="slipPreview" alt="preview" class="max-h-52 mx-auto rounded-lg object-contain" />
                <p class="text-xs font-semibold text-violet-700">{{ locale.t('payment.clickChangeSlip') }}</p>
              </div>
              <div v-else class="py-4 space-y-1">
                <p class="text-sm font-bold text-zinc-800">{{ locale.t('payment.clickSelectSlip') }}</p>
                <p class="text-xs text-zinc-500">{{ locale.t('payment.pngJpgOnly') }}</p>
              </div>
            </label>

            <button type="submit" :disabled="submitting" class="btn-primary w-full py-3">
              {{ submitting ? locale.t('payment.uploading') : locale.t('payment.confirmSlipBtn') }}
            </button>
          </form>
        </template>
      </section>
    </div>
  </main>
</template>
