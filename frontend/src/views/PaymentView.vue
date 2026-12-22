<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue';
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

const paymentConfig = ref({
  promptpay_number: '0823247377',
  bank_name: 'ธนาคารกสิกรไทย',
  bank_account_number: '201366237',
  bank_account_name: 'นาย ศุภกร ศุภลา',
  admin_email: 'admin@egallery.test',
  admin_phone: '0823247377',
});

const method = ref('qr'); // 'qr' | 'bank' | 'cod'
const slipFile = ref(null);
const slipPreview = ref('');
const transferNote = ref('');
const submitting = ref(false);
const canContactAdmin = ref(false);
const lastChannelMethod = ref('promptpay_qr');
const copiedField = ref('');
const message = ref('');
const errorMsg = ref('');

const codForm = reactive({
  recipient_name: '',
  phone: '',
  address: '',
  note: '',
});
const codSubmitting = ref(false);

let pollTimer = null;

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
};

const copyText = async (text, key) => {
  try {
    await navigator.clipboard.writeText(text);
    copiedField.value = key;
    setTimeout(() => {
      if (copiedField.value === key) copiedField.value = '';
    }, 1800);
  } catch {
    // ignore clipboard failures on restricted browsers
  }
};

const isCodPending = computed(() => {
  if (!record.value || isPaid.value) return false;
  const pm = record.value.transaction?.payment_method || record.value.payment_method;
  return pm === 'cod';
});

const loadTarget = async () => {
  loading.value = true;
  errorMsg.value = '';
  try {
    if (!targetId.value) {
      errorMsg.value = locale.t('payment.noIdError');
      return;
    }

    const [cfgRes, listRes] = await Promise.all([
      api.get('/payments/config').catch(() => null),
      api.get(paymentType.value === 'commission' ? '/commissions' : '/orders'),
    ]);

    if (cfgRes?.data?.data) {
      paymentConfig.value = { ...paymentConfig.value, ...cfgRes.data.data };
    }

    const found = (listRes.data?.data || []).find((item) => Number(item.id) === targetId.value);
    if (!found) {
      errorMsg.value = locale.t('payment.notFoundInAccount');
      return;
    }
    record.value = found;

    if (found.status === 'cancelled' || found.status === 'refunded' || found.status === 'rejected') {
      errorMsg.value = locale.t('payment.notFoundInAccount');
      record.value = null;
      return;
    }

    const alreadyPaid =
      found.status === 'completed' ||
      found.status === 'paid' ||
      found.transaction?.status === 'verified' ||
      found.payment_status === 'verified';

    if (alreadyPaid) {
      isPaid.value = true;
      stopPolling();
    } else {
      const pm = found.transaction?.payment_method || found.payment_method;
      if (pm === 'cod') method.value = 'cod';
      else if (pm === 'bank_transfer') method.value = 'bank';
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
    } else if (data.data?.mode === 'gateway' && data.data?.charge_id && !pollTimer) {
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
  canContactAdmin.value = false;
  errorMsg.value = '';
  if (slipPreview.value) {
    URL.revokeObjectURL(slipPreview.value);
    slipPreview.value = '';
  }
  if (file) {
    slipPreview.value = URL.createObjectURL(file);
  }
};

const submitSlip = async (channelMethod, manualEscalation = false) => {
  errorMsg.value = '';
  message.value = '';
  canContactAdmin.value = false;
  lastChannelMethod.value = channelMethod;

  if (!slipFile.value) {
    errorMsg.value = locale.t('payment.selectSlipError');
    return;
  }
  submitting.value = true;
  try {
    const fd = new FormData();
    fd.append('slip', slipFile.value);
    fd.append('payment_method', channelMethod);
    if (transferNote.value.trim()) {
      fd.append('note', transferNote.value.trim());
    }
    if (manualEscalation) {
      fd.append('manual', 'true');
    }
    const url =
      paymentType.value === 'commission'
        ? `/commissions/${targetId.value}/slip`
        : `/orders/${targetId.value}/slip`;
    const { data } = await api.post(url, fd);

    if (data.verified) {
      isPaid.value = true;
      stopPolling();
      message.value = data.message || locale.t('payment.slipSuccess');
      slipFile.value = null;
      transferNote.value = '';
      if (slipPreview.value) {
        URL.revokeObjectURL(slipPreview.value);
        slipPreview.value = '';
      }
      await loadTarget();
    } else {
      message.value = data.message || locale.t('payment.slipManualSent');
      slipFile.value = null;
      transferNote.value = '';
      if (slipPreview.value) {
        URL.revokeObjectURL(slipPreview.value);
        slipPreview.value = '';
      }
      await loadTarget();
    }
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('payment.slipError');
    canContactAdmin.value = Boolean(err.response?.data?.can_contact_admin || err.response?.status === 400);
  } finally {
    submitting.value = false;
  }
};

const submitCOD = async () => {
  errorMsg.value = '';
  message.value = '';
  if (!codForm.phone.trim() || !codForm.address.trim()) {
    errorMsg.value = locale.t('payment.codRequiredError');
    return;
  }
  codSubmitting.value = true;
  try {
    await api.post('/payments/cod', {
      type: paymentType.value,
      id: targetId.value,
      recipient_name: codForm.recipient_name,
      phone: codForm.phone,
      address: codForm.address,
      note: codForm.note,
    });
    message.value = locale.t('payment.codSuccess');
    await loadTarget();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('payment.codError');
  } finally {
    codSubmitting.value = false;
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
      <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ locale.t('payment.title') }}</h1>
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

          <!-- Quick Reference Account Info -->
          <div class="pt-3 border-t border-stone-100 space-y-1.5 text-[11px] text-zinc-600">
            <div class="flex items-center justify-between gap-2">
              <span>{{ locale.t('payment.bankNameLabel') }}</span>
              <span class="font-bold text-emerald-700">{{ paymentConfig.bank_name }}</span>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span>{{ locale.t('payment.bankNumberLabel') }}</span>
              <span class="font-mono font-bold text-zinc-900">{{ paymentConfig.bank_account_number }}</span>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span>{{ locale.t('payment.bankAccountNameLabel') }}</span>
              <span class="font-bold text-zinc-900">{{ paymentConfig.bank_account_name }}</span>
            </div>
            <div class="flex items-center justify-between gap-2">
              <span>PromptPay:</span>
              <span class="font-mono font-bold text-zinc-900">{{ paymentConfig.promptpay_number }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Right: 3 Payment Methods (PromptPay QR / Bank Transfer / COD) -->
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
          <!-- 3 Payment Tabs -->
          <div class="grid grid-cols-3 gap-1.5 bg-stone-100 p-1 rounded-xl">
            <button
              type="button"
              @click="method = 'qr'"
              class="py-2 px-2 rounded-lg text-[11px] sm:text-xs font-bold transition truncate"
              :class="method === 'qr' ? 'bg-white text-violet-700 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'"
            >
              {{ locale.t('payment.tabQr') }}
            </button>
            <button
              type="button"
              @click="method = 'bank'"
              class="py-2 px-2 rounded-lg text-[11px] sm:text-xs font-bold transition truncate"
              :class="method === 'bank' ? 'bg-white text-violet-700 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'"
            >
              {{ locale.t('payment.tabBank') }}
            </button>
            <button
              type="button"
              @click="method = 'cod'"
              class="py-2 px-2 rounded-lg text-[11px] sm:text-xs font-bold transition truncate"
              :class="method === 'cod' ? 'bg-white text-violet-700 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'"
            >
              {{ locale.t('payment.tabCod') }}
            </button>
          </div>

          <div v-if="message" class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            {{ message }}
          </div>
          <div v-if="errorMsg" class="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-2.5">
            <div>
              <p class="font-extrabold text-sm text-rose-700">{{ locale.t('payment.slipFailedTitle') }}</p>
              <p class="font-semibold mt-0.5">{{ errorMsg }}</p>
            </div>
            <div v-if="canContactAdmin" class="pt-2 border-t border-rose-200/80 space-y-2">
              <p class="text-rose-700">{{ locale.t('payment.contactAdminHint') }}</p>
              <p class="font-mono text-[11px] bg-white/80 px-2.5 py-1.5 rounded border border-rose-200 text-zinc-800">
                Email: {{ paymentConfig.admin_email }} · โทร/พร้อมเพย์: {{ paymentConfig.admin_phone }}
              </p>
              <button
                v-if="slipFile"
                type="button"
                @click="submitSlip(lastChannelMethod, true)"
                :disabled="submitting"
                class="btn-secondary text-xs py-2 px-3.5 border-rose-300 text-rose-800 hover:bg-rose-100"
              >
                {{ locale.t('payment.contactAdminBtn') }}
              </button>
            </div>
          </div>

          <!-- 1) PromptPay QR Code View -->
          <div v-if="method === 'qr'" class="space-y-4">
            <div v-if="qrLoading" class="py-12 text-center text-sm text-zinc-500">
              {{ locale.t('payment.qrLoading') }}
            </div>

            <div v-else-if="qrError" class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2 text-center">
              <p class="font-bold">{{ qrError }}</p>
              <p class="text-amber-700">{{ locale.t('payment.qrEnvHint') }}</p>
            </div>

            <div v-else-if="qrData?.qr_image_url" class="p-4 sm:p-5 rounded-xl bg-[#FAF9F7] border border-stone-200 space-y-3 text-center">
              <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold">
                PromptPay · {{ qrData.promptpay_number || paymentConfig.promptpay_number }}
              </div>
              <p class="text-xs font-bold text-zinc-700">{{ locale.t('payment.qrInstruction') }}</p>
              <img
                :src="qrData.qr_image_url"
                alt="PromptPay QR Code"
                class="w-52 h-52 sm:w-60 sm:h-60 mx-auto rounded-xl bg-white p-2.5 border border-stone-200 object-contain shadow-sm"
              />
              <p class="text-xl font-extrabold text-violet-700">
                ฿{{ Number(qrData.amount).toLocaleString() }}
              </p>

              <div class="flex flex-wrap items-center justify-center gap-2 text-xs">
                <span class="text-zinc-600">{{ locale.t('payment.promptpayNumberLabel') }}</span>
                <span class="font-mono font-extrabold text-zinc-900">{{ qrData.promptpay_number || paymentConfig.promptpay_number }}</span>
                <button
                  type="button"
                  @click="copyText(qrData.promptpay_number || paymentConfig.promptpay_number, 'pp')"
                  class="px-2.5 py-1 rounded-md border border-stone-200 bg-white hover:bg-stone-50 text-[11px] font-bold text-violet-700"
                >
                  {{ copiedField === 'pp' ? locale.t('payment.copiedBtn') : locale.t('payment.copyBtn') }}
                </button>
              </div>

              <!-- Gateway Mode Polling -->
              <template v-if="qrData.mode === 'gateway' && qrData.charge_id">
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
              </template>
            </div>

            <!-- Direct PromptPay Slip Upload Box -->
            <form v-if="qrData && qrData.mode !== 'gateway'" @submit.prevent="submitSlip('promptpay_qr')" class="space-y-3 pt-2 border-t border-stone-100">
              <p class="text-xs font-bold text-zinc-800">{{ locale.t('payment.qrDirectUploadTitle') }}</p>
              <label class="block border-2 border-dashed border-stone-300 hover:border-violet-500 rounded-xl p-4 text-center cursor-pointer transition bg-[#FAF9F7]">
                <input type="file" accept="image/png,image/jpeg" @change="onSelectSlip" class="hidden" />
                <div v-if="slipPreview" class="space-y-2">
                  <img :src="slipPreview" alt="preview" class="max-h-44 mx-auto rounded-lg object-contain" />
                  <p class="text-xs font-semibold text-violet-700">{{ locale.t('payment.clickChangeSlip') }}</p>
                </div>
                <div v-else class="py-3 space-y-1">
                  <p class="text-xs sm:text-sm font-bold text-zinc-800">{{ locale.t('payment.clickSelectSlip') }}</p>
                  <p class="text-[11px] text-zinc-500">{{ locale.t('payment.pngJpgOnly') }}</p>
                </div>
              </label>
              <button type="submit" :disabled="submitting" class="btn-primary w-full py-2.5">
                {{ submitting ? locale.t('payment.uploading') : locale.t('payment.confirmSlipBtn') }}
              </button>
            </form>
          </div>

          <!-- 2) Bank Transfer View -->
          <form v-else-if="method === 'bank'" @submit.prevent="submitSlip('bank_transfer')" class="space-y-4">
            <div class="p-4 rounded-xl bg-[#FAF9F7] border border-stone-200 space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <p class="text-xs font-extrabold text-zinc-900">{{ locale.t('payment.manualBankTitle') }}</p>
                <span class="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                  {{ paymentConfig.bank_name }}
                </span>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-lg border border-stone-200">
                <div>
                  <p class="text-[11px] text-zinc-500">{{ locale.t('payment.bankNumberLabel') }}</p>
                  <p class="text-lg font-mono font-extrabold text-violet-700 tracking-wide">{{ paymentConfig.bank_account_number }}</p>
                  <p class="text-xs font-bold text-zinc-800 mt-0.5">{{ locale.t('payment.bankAccountNameLabel') }} {{ paymentConfig.bank_account_name }}</p>
                </div>
                <button
                  type="button"
                  @click="copyText(paymentConfig.bank_account_number, 'bank')"
                  class="btn-secondary py-1.5 px-3 text-xs"
                >
                  {{ copiedField === 'bank' ? locale.t('payment.copiedBtn') : locale.t('payment.copyBtn') }}
                </button>
              </div>
              <p class="text-[11px] text-zinc-500">{{ locale.t('payment.manualBankAccount') }}</p>
            </div>

            <div>
              <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('payment.transferNoteLabel') }}</label>
              <input
                v-model="transferNote"
                type="text"
                :placeholder="locale.t('payment.transferNotePlaceholder')"
                class="field-input text-xs py-2"
              />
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

          <!-- 3) Cash on Delivery (COD) View -->
          <div v-else class="space-y-4">
            <div v-if="isCodPending" class="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
              <p class="text-sm font-extrabold text-amber-900">{{ locale.t('payment.codSubmittedTitle') }}</p>
              <p class="text-xs text-amber-800 leading-relaxed">{{ locale.t('payment.codSubmittedDesc') }}</p>
              <p v-if="record.transaction?.note || record.payment_note" class="text-[11px] text-amber-900 bg-white/80 p-2.5 rounded-lg border border-amber-200/70">
                {{ record.transaction?.note || record.payment_note }}
              </p>
              <div class="pt-1">
                <router-link :to="backRoute" class="btn-secondary text-xs py-2">{{ locale.t('payment.backBtn') }}</router-link>
              </div>
            </div>

            <form @submit.prevent="submitCOD" class="space-y-3.5">
              <div class="p-3.5 rounded-xl bg-[#FAF9F7] border border-stone-200 space-y-1">
                <p class="text-xs font-extrabold text-zinc-900">{{ locale.t('payment.codTitle') }}</p>
                <p class="text-xs text-zinc-600">{{ locale.t('payment.codDesc') }}</p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('payment.codNameLabel') }}</label>
                  <input
                    v-model="codForm.recipient_name"
                    type="text"
                    :placeholder="locale.t('payment.codNamePlaceholder')"
                    class="field-input"
                  />
                </div>
                <div>
                  <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('payment.codPhoneLabel') }}</label>
                  <input
                    v-model="codForm.phone"
                    type="tel"
                    required
                    :placeholder="locale.t('payment.codPhonePlaceholder')"
                    class="field-input"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('payment.codAddressLabel') }}</label>
                <textarea
                  v-model="codForm.address"
                  rows="2"
                  required
                  :placeholder="locale.t('payment.codAddressPlaceholder')"
                  class="field-input"
                ></textarea>
              </div>

              <div>
                <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('payment.codNoteLabel') }}</label>
                <input
                  v-model="codForm.note"
                  type="text"
                  :placeholder="locale.t('payment.codNotePlaceholder')"
                  class="field-input"
                />
              </div>

              <button type="submit" :disabled="codSubmitting" class="btn-primary w-full py-3">
                {{ codSubmitting ? locale.t('payment.codSubmitting') : locale.t('payment.codConfirmBtn') }}
              </button>
            </form>
          </div>
        </template>
      </section>
    </div>
  </main>
</template>
