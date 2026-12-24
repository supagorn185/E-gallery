<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import api from '@/api/client';
import { useLocaleStore } from '@/stores/locale';

const route = useRoute();
const locale = useLocaleStore();
const allowedTabs = ['overview', 'finance', 'withdrawals', 'users', 'disputes', 'settings'];
const activeTab = ref(allowedTabs.includes(String(route.query.tab)) ? String(route.query.tab) : 'overview');
const stats = ref(null);
const feeReports = ref([]);
const artistRevenues = ref([]);
const users = ref([]);
const artworks = ref([]);
const transactions = ref([]);
const withdrawals = ref([]);
const disputes = ref([]);
const categories = ref([]);
const banners = ref([]);
const message = ref('');
const errorMsg = ref('');

const catForm = reactive({ editingId: null, slug: '', name: '', name_en: '', sort_order: 0 });
const bannerForm = reactive({ title: '', subtitle: '', link_url: '/marketplace' });
const bannerFile = ref(null);
const settingsForm = reactive({
  platform_fee_rate: '0.05',
  terms_of_service: '',
  admin_notify_email: 'bbom0903@gmail.com',
  admin_mail_webhook_url: '',
  resend_api_key: '',
});
const emailStatus = reactive({
  configured: false,
  provider: '',
  has_resend_key: false,
});
const testingEmail = ref(false);
const showAppsScriptGuide = ref(false);
const copiedScript = ref(false);

const appsScriptSnippet = `function doPost(e) {
  var data = JSON.parse(e.postData.contents);
  GmailApp.sendEmail(data.to, data.subject, data.text || '', { htmlBody: data.html });
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}`;

const copyAppsScript = async () => {
  try {
    await navigator.clipboard.writeText(appsScriptSnippet);
    copiedScript.value = true;
    setTimeout(() => {
      copiedScript.value = false;
    }, 1800);
  } catch {
    // ignore clipboard errors
  }
};

const pendingTxCount = computed(() => transactions.value.filter((t) => t.status === 'pending').length);
const pendingWithdrawalsCount = computed(() => withdrawals.value.filter((w) => w.status === 'pending').length);

const loadAdminData = async () => {
  errorMsg.value = '';
  try {
    const [
      statsRes,
      feeRes,
      artistRevRes,
      usersRes,
      artRes,
      txRes,
      wdRes,
      disputeRes,
      catRes,
      bannerRes,
      setRes,
    ] = await Promise.all([
      api.get('/admin/stats'),
      api.get('/admin/fee-reports'),
      api.get('/admin/artist-revenues'),
      api.get('/admin/users'),
      api.get('/admin/artworks'),
      api.get('/transactions'),
      api.get('/admin/withdrawals'),
      api.get('/admin/disputes'),
      api.get('/admin/categories'),
      api.get('/admin/banners'),
      api.get('/admin/settings'),
    ]);
    stats.value = statsRes.data.data;
    feeReports.value = feeRes.data.data || [];
    artistRevenues.value = artistRevRes.data.data || [];
    users.value = usersRes.data.data || [];
    artworks.value = artRes.data.data || [];
    transactions.value = txRes.data.data || [];
    withdrawals.value = wdRes.data.data || [];
    disputes.value = disputeRes.data.data || [];
    categories.value = catRes.data.data || [];
    banners.value = bannerRes.data.data || [];
    settingsForm.platform_fee_rate = setRes.data.data?.platform_fee_rate ?? '0.05';
    settingsForm.terms_of_service = setRes.data.data?.terms_of_service ?? '';
    settingsForm.admin_notify_email = setRes.data.data?.admin_notify_email || 'bbom0903@gmail.com';
    settingsForm.admin_mail_webhook_url = setRes.data.data?.admin_mail_webhook_url || '';
    settingsForm.resend_api_key = '';
    emailStatus.configured = Boolean(setRes.data.data?.email_configured);
    emailStatus.provider = setRes.data.data?.email_provider || '';
    emailStatus.has_resend_key = Boolean(setRes.data.data?.has_resend_key);
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('admin.errLoad');
  }
};

const toggleVerify = async (u) => {
  await api.patch(`/admin/users/${u.id}/verify`, { is_verified: !u.is_verified });
  await loadAdminData();
};

const banOrUnban = async (u) => {
  await api.patch(`/admin/users/${u.id}/ban`, { is_banned: !u.is_banned, ban_reason: 'ระงับโดยผู้ดูแลระบบ' });
  await loadAdminData();
};

const deleteUser = async (id) => {
  await api.delete(`/admin/users/${id}`);
  await loadAdminData();
};

const moderateArtwork = async (id, status) => {
  await api.patch(`/admin/artworks/${id}/status`, { status });
  await loadAdminData();
};

const toggleAdminArtworkStock = async (a) => {
  const isSoldOut = a.stock !== null && a.stock !== undefined && Number(a.stock) <= 0;
  await api.put(`/artworks/${a.id}`, { stock: isSoldOut ? '1' : '0' });
  await loadAdminData();
};

const deleteArtwork = async (id) => {
  await api.delete(`/artworks/${id}`);
  await loadAdminData();
};

const verifyTx = async (id, status) => {
  message.value = '';
  errorMsg.value = '';
  try {
    await api.post(`/transactions/${id}/verify`, { status });
    message.value = locale.t('admin.msgTxUpdated');
    await loadAdminData();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('admin.errLoad');
  }
};

const reviewWithdrawal = async (id, status) => {
  message.value = '';
  errorMsg.value = '';
  try {
    await api.post(`/admin/withdrawals/${id}/review`, { status });
    message.value = locale.t('admin.msgWithdrawUpdated');
    await loadAdminData();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('admin.errLoad');
  }
};

const resolveDispute = async (id, action) => {
  await api.post(`/admin/disputes/${id}/resolve`, { action });
  await loadAdminData();
};

const resetCategoryForm = () => {
  catForm.editingId = null;
  catForm.slug = '';
  catForm.name = '';
  catForm.name_en = '';
  catForm.sort_order = 0;
};

const editCategory = (c) => {
  catForm.editingId = c.id;
  catForm.slug = c.slug;
  catForm.name = c.name;
  catForm.name_en = c.name_en;
  catForm.sort_order = c.sort_order || 0;
};

const saveCategory = async () => {
  if (catForm.editingId) {
    await api.put(`/admin/categories/${catForm.editingId}`, {
      name: catForm.name,
      name_en: catForm.name_en,
      sort_order: catForm.sort_order,
    });
    message.value = locale.t('admin.msgCatEdited');
  } else {
    await api.post('/admin/categories', catForm);
    message.value = locale.t('admin.msgCatAdded');
  }
  resetCategoryForm();
  await loadAdminData();
};

const removeCategory = async (id) => {
  await api.delete(`/admin/categories/${id}`);
  await loadAdminData();
};

const addBanner = async () => {
  const fd = new FormData();
  fd.append('title', bannerForm.title);
  fd.append('subtitle', bannerForm.subtitle);
  fd.append('link_url', bannerForm.link_url);
  if (bannerFile.value) fd.append('image', bannerFile.value);
  await api.post('/admin/banners', fd);
  bannerForm.title = '';
  bannerForm.subtitle = '';
  bannerFile.value = null;
  await loadAdminData();
};

const removeBanner = async (id) => {
  await api.delete(`/admin/banners/${id}`);
  await loadAdminData();
};

const saveSettings = async () => {
  message.value = '';
  errorMsg.value = '';
  try {
    await api.put('/admin/settings', settingsForm);
    message.value = locale.t('admin.msgSavedSettings');
    await loadAdminData();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('admin.errLoad');
  }
};

const sendTestEmail = async () => {
  message.value = '';
  errorMsg.value = '';
  testingEmail.value = true;
  try {
    await api.put('/admin/settings', settingsForm);
    const { data } = await api.post('/admin/test-email');
    message.value = data.message || locale.t('admin.testEmailSuccess');
    await loadAdminData();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('admin.testEmailFailed');
  } finally {
    testingEmail.value = false;
  }
};

onMounted(loadAdminData);
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
    <div class="surface-panel p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">{{ locale.t('admin.title') }}</h1>
        <p class="text-xs text-zinc-500 mt-1">{{ locale.t('admin.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-stone-100 p-1 rounded-lg w-full lg:w-auto">
        <button
          v-for="tab in [
            { id: 'overview', label: locale.t('admin.tabs.overview'), badge: 0 },
            { id: 'finance', label: locale.t('admin.tabs.finance'), badge: pendingTxCount },
            { id: 'withdrawals', label: locale.t('admin.tabs.withdrawals'), badge: pendingWithdrawalsCount },
            { id: 'users', label: locale.t('admin.tabs.users'), badge: 0 },
            { id: 'disputes', label: locale.t('admin.tabs.disputes'), badge: disputes.length },
            { id: 'settings', label: locale.t('admin.tabs.settings'), badge: 0 },
          ]"
          :key="tab.id"
          @click="activeTab = tab.id"
          class="shrink-0 px-3.5 py-2 rounded-md text-xs font-bold transition inline-flex items-center gap-1.5"
          :class="activeTab === tab.id ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'"
        >
          <span>{{ tab.label }}</span>
          <span
            v-if="tab.badge > 0"
            class="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-white leading-none"
          >
            {{ tab.badge }}
          </span>
        </button>
      </div>
    </div>

    <div v-if="message" class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{{ message }}</div>
    <div v-if="errorMsg" class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">{{ errorMsg }}</div>

    <!-- Tab 1: Overview & Revenue Split -->
    <section v-if="activeTab === 'overview'" class="space-y-6">
      <div v-if="stats" class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3 sm:gap-4">
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statTotalSales') }}</p>
          <p class="text-lg sm:text-xl font-extrabold text-zinc-900 mt-1 truncate">฿{{ stats.total_revenue.toLocaleString() }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statAdminIncome') }}</p>
          <p class="text-lg sm:text-xl font-extrabold text-violet-700 mt-1 truncate">฿{{ stats.total_fees.toLocaleString() }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statArtistIncome') }}</p>
          <p class="text-lg sm:text-xl font-extrabold text-emerald-700 mt-1 truncate">฿{{ (stats.total_artist_revenue || 0).toLocaleString() }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statUsers') }}</p>
          <p class="text-xl sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ stats.users }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statArtists') }}</p>
          <p class="text-xl sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ stats.artists }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statArtworks') }}</p>
          <p class="text-xl sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ stats.artworks }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statOrders') }}</p>
          <p class="text-xl sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ stats.orders }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('admin.statCommissions') }}</p>
          <p class="text-xl sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ stats.commissions }}</p>
        </div>
      </div>

      <!-- Per-artist Revenue Table for External Settlement -->
      <div class="surface-panel p-4 sm:p-6">
        <div class="pb-3 border-b border-stone-100 mb-3">
          <h2 class="text-lg font-extrabold text-zinc-900">{{ locale.t('admin.artistRevTitle') }}</h2>
          <p class="text-xs text-zinc-500 mt-0.5">{{ locale.t('admin.artistRevSub') }}</p>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left min-w-[600px]">
            <thead class="bg-[#FAF9F7] text-zinc-600 border-b border-stone-200">
              <tr>
                <th class="p-3 font-bold">{{ locale.t('admin.colArtist') }}</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colEmail') }}</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colSalesCount') }}</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colGross') }}</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colAdmin5') }}</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colArtist95') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <tr v-for="ar in artistRevenues" :key="ar.artist_id" class="hover:bg-stone-50/70">
                <td class="p-3 font-bold text-zinc-900">{{ ar.display_name }}</td>
                <td class="p-3 text-zinc-500">{{ ar.email }}</td>
                <td class="p-3">{{ ar.total_sales_count }}</td>
                <td class="p-3">฿{{ Number(ar.gross_amount).toLocaleString() }}</td>
                <td class="p-3 text-violet-700 font-bold">฿{{ Number(ar.admin_fee).toLocaleString() }}</td>
                <td class="p-3 text-emerald-700 font-extrabold">฿{{ Number(ar.artist_net).toLocaleString() }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="surface-panel p-4 sm:p-6">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100 mb-3">{{ locale.t('admin.feeReportTitle') }}</h2>
        <div class="overflow-x-auto">
          <table class="w-full text-xs text-left min-w-[600px]">
            <thead class="bg-[#FAF9F7] text-zinc-600 border-b border-stone-200">
              <tr>
                <th class="p-3 font-bold">{{ locale.t('admin.colItem') }}</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colPayer') }}</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colTotal100') }}</th>
                <th class="p-3 font-bold">Admin (5%)</th>
                <th class="p-3 font-bold">Artist (95%)</th>
                <th class="p-3 font-bold">{{ locale.t('admin.colStatus') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <tr v-for="r in feeReports" :key="r.id" class="hover:bg-stone-50/70">
                <td class="p-3 font-semibold text-zinc-900">{{ r.order_number || r.commission_title || r.type }}</td>
                <td class="p-3 text-zinc-600">{{ r.user_name }}</td>
                <td class="p-3">฿{{ Number(r.amount).toLocaleString() }}</td>
                <td class="p-3 text-violet-700 font-bold">฿{{ Number(r.platform_fee).toLocaleString() }}</td>
                <td class="p-3 text-emerald-700 font-bold">฿{{ Number(r.net_amount).toLocaleString() }}</td>
                <td class="p-3 uppercase font-bold">{{ r.status }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Tab 2: Payments Inspection -->
    <section v-if="activeTab === 'finance'" class="space-y-6">
      <div class="surface-panel p-6 space-y-3">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('admin.txTitle') }}</h2>
        <div v-if="transactions.length === 0" class="py-8 text-center text-sm text-zinc-500">{{ locale.t('admin.emptyTx') }}</div>
        <div v-for="tx in transactions" :key="tx.id" class="p-3.5 rounded-lg bg-[#FAF9F7] border border-stone-200/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm font-bold text-zinc-900">
              #{{ tx.id }} · {{ tx.order_number || tx.commission_title || tx.type }} · ฿{{ Number(tx.amount).toLocaleString() }}
            </p>
            <p class="text-xs text-zinc-500">
              {{ tx.user_name }} · {{ locale.t('admin.txChannel') }} <strong>{{ tx.payment_method }}</strong> · {{ locale.t('admin.txStatus') }} <strong>{{ tx.status }}</strong>
              <span v-if="tx.gateway_charge_id" class="ml-2 font-mono text-[11px] text-zinc-600">({{ tx.gateway_charge_id }})</span>
              <a v-if="tx.slip_url" :href="tx.slip_url" target="_blank" class="ml-2 text-violet-700 font-bold underline">{{ locale.t('admin.viewSlip') }}</a>
            </p>
            <p v-if="tx.note" class="text-[11px] text-zinc-600 mt-0.5 break-words">{{ tx.note }}</p>
            <p class="text-[11px] text-zinc-500 mt-0.5">
              {{ locale.t('admin.txSplit', { fee: Number(tx.platform_fee).toLocaleString(), net: Number(tx.net_amount).toLocaleString() }) }}
            </p>
          </div>
          <div v-if="tx.status === 'pending'" class="flex gap-1.5 shrink-0">
            <button @click="verifyTx(tx.id, 'verified')" class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">{{ locale.t('admin.approveBtn') }}</button>
            <button @click="verifyTx(tx.id, 'rejected')" class="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">{{ locale.t('admin.rejectBtn') }}</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Tab 2.5: Artist Withdrawals Approval -->
    <section v-if="activeTab === 'withdrawals'" class="space-y-6">
      <div class="surface-panel p-6 space-y-3">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('admin.withdrawTitle') }}</h2>
        <div v-if="withdrawals.length === 0" class="py-8 text-center text-sm text-zinc-500">{{ locale.t('admin.emptyWithdrawals') }}</div>
        <div v-for="w in withdrawals" :key="w.id" class="p-3.5 rounded-lg bg-[#FAF9F7] border border-stone-200/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-sm font-bold text-zinc-900">
              #{{ w.id }} · {{ w.artist_name }} · ฿{{ Number(w.amount).toLocaleString() }}
            </p>
            <p class="text-xs text-zinc-500">
              {{ locale.t('admin.withdrawBankInfo', { bank: w.bank_name, accNum: w.account_number, accName: w.account_name }) }}
            </p>
            <p class="text-[11px] text-zinc-500 mt-0.5">
              {{ locale.t('admin.txStatus') }} <strong>{{ locale.t(`admin.withdrawStatus.${w.status}`) }}</strong>
            </p>
          </div>
          <div v-if="w.status === 'pending'" class="flex gap-1.5 shrink-0">
            <button @click="reviewWithdrawal(w.id, 'approved')" class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">{{ locale.t('admin.approveBtn') }}</button>
            <button @click="reviewWithdrawal(w.id, 'rejected')" class="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">{{ locale.t('admin.rejectBtn') }}</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Tab 3: Users & Content Moderation -->
    <section v-if="activeTab === 'users'" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="surface-panel p-6 space-y-2.5">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('admin.usersTitle') }}</h2>
        <div v-for="u in users" :key="u.id" class="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex items-center gap-2.5 min-w-0">
            <img
              v-if="u.avatar_url"
              :src="u.avatar_url"
              loading="lazy"
              decoding="async"
              class="w-8 h-8 rounded-full object-cover border border-stone-200 shrink-0"
              :alt="locale.t('card.avatarAlt', { name: u.display_name })"
            />
            <div v-else class="w-8 h-8 rounded-full bg-zinc-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {{ (u.display_name || 'U').charAt(0) }}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <router-link :to="{ name: 'user-profile', params: { id: u.id } }" class="font-bold text-zinc-900 truncate hover:text-violet-700 hover:underline">
                  {{ u.display_name }}
                </router-link>
                <svg
                  v-if="u.is_verified || u.role === 'admin'"
                  class="w-3.5 h-3.5 shrink-0"
                  :class="u.role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  :title="locale.t('common.verifiedTooltip')"
                >
                  <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                </svg>
                <span
                  class="shrink-0 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase leading-none"
                  :class="u.role === 'admin' ? 'bg-amber-50 text-amber-700 border border-amber-300' : 'bg-stone-100 text-zinc-600'"
                >
                  {{ u.role }}
                </span>
              </div>
              <p class="text-zinc-500 truncate">{{ u.email }}</p>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5 shrink-0">
            <button
              @click="toggleVerify(u)"
              class="px-2.5 py-1 rounded-lg font-bold border"
              :class="u.is_verified ? 'bg-sky-50 text-sky-700 border-sky-200' : 'bg-white text-zinc-700 border-stone-200 hover:bg-stone-50'"
            >
              {{ u.is_verified ? locale.t('admin.verifyRemove') : locale.t('admin.verifyGive') }}
            </button>
            <template v-if="u.role !== 'admin'">
              <button
                @click="banOrUnban(u)"
                class="px-2.5 py-1 rounded-lg font-bold"
                :class="u.is_banned ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'"
              >
                {{ u.is_banned ? locale.t('admin.unbanBtn') : locale.t('admin.banBtn') }}
              </button>
              <button @click="deleteUser(u.id)" class="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">{{ locale.t('common.delete') }}</button>
            </template>
          </div>
        </div>
      </div>

      <div class="surface-panel p-4 sm:p-6 space-y-2.5">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('admin.moderationTitle') }}</h2>
        <div v-for="a in artworks" :key="a.id" class="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <p class="font-bold text-zinc-900 truncate">{{ a.title }}</p>
            <p class="text-zinc-500">
              {{ locale.t('admin.moderationMeta', { artist: a.artist_name, status: a.status }) }}
              ·
              <span :class="a.stock !== null && a.stock !== undefined && Number(a.stock) <= 0 ? 'text-rose-600 font-bold' : ''">
                {{ a.stock === null || a.stock === undefined ? locale.t('studio.stockUnlimited') : Number(a.stock) <= 0 ? locale.t('studio.stockSoldOut') : locale.t('studio.stockRemaining', { count: a.stock }) }}
              </span>
            </p>
          </div>
          <div class="flex flex-wrap gap-1.5 shrink-0">
            <button
              @click="toggleAdminArtworkStock(a)"
              class="px-2.5 py-1 rounded-lg font-bold border"
              :class="
                a.stock !== null && a.stock !== undefined && Number(a.stock) <= 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-rose-50 border-rose-200 text-rose-700'
              "
            >
              {{ a.stock !== null && a.stock !== undefined && Number(a.stock) <= 0 ? locale.t('admin.restockBtn') : locale.t('admin.markSoldOutBtn') }}
            </button>
            <button
              v-if="a.status !== 'suspended'"
              @click="moderateArtwork(a.id, 'suspended')"
              class="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 font-bold"
            >
              {{ locale.t('admin.suspendBtn') }}
            </button>
            <button
              v-else
              @click="moderateArtwork(a.id, 'published')"
              class="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold"
            >
              {{ locale.t('admin.publishBtn') }}
            </button>
            <button @click="deleteArtwork(a.id)" class="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold">{{ locale.t('common.delete') }}</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Tab 4: Disputes -->
    <section v-if="activeTab === 'disputes'" class="surface-panel p-6 space-y-3">
      <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('admin.disputesTitle') }}</h2>
      <div v-if="disputes.length === 0" class="py-8 text-center text-sm text-zinc-500">{{ locale.t('admin.emptyDisputes') }}</div>
      <div v-for="d in disputes" :key="d.id" class="p-4 rounded-xl bg-rose-50/50 border border-rose-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-sm font-extrabold text-zinc-900">{{ d.title }}</p>
          <p class="text-xs text-zinc-600">{{ locale.t('admin.disputeMeta', { customer: d.customer_name, artist: d.artist_name, amount: Number(d.total_amount).toLocaleString() }) }}</p>
          <p class="text-xs text-rose-700 font-semibold mt-1">{{ locale.t('admin.disputeReason') }} {{ d.dispute_reason }}</p>
        </div>
        <div class="flex gap-2">
          <button @click="resolveDispute(d.id, 'cancel_refund')" class="px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold">
            {{ locale.t('admin.disputeRefundBtn') }}
          </button>
          <button @click="resolveDispute(d.id, 'resume_complete')" class="px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">
            {{ locale.t('admin.disputeCompleteBtn') }}
          </button>
        </div>
      </div>
    </section>

    <!-- Tab 5: Categories, Banners & Settings -->
    <section v-if="activeTab === 'settings'" class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div class="surface-panel p-6 space-y-4">
        <div class="flex items-center justify-between pb-3 border-b border-stone-100">
          <h2 class="text-lg font-extrabold text-zinc-900">{{ locale.t('admin.categoriesTitle') }}</h2>
          <button v-if="catForm.editingId" @click="resetCategoryForm" class="text-xs text-zinc-500 hover:text-zinc-900">{{ locale.t('admin.cancelEdit') }}</button>
        </div>
        <form @submit.prevent="saveCategory" class="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input v-model="catForm.slug" :disabled="Boolean(catForm.editingId)" type="text" required :placeholder="locale.t('admin.slugPlaceholder')" class="field-input py-2 text-xs disabled:bg-stone-100" />
          <input v-model="catForm.name" type="text" required :placeholder="locale.t('admin.thNamePlaceholder')" class="field-input py-2 text-xs" />
          <div class="flex gap-1.5">
            <input v-model="catForm.name_en" type="text" required :placeholder="locale.t('admin.enNamePlaceholder')" class="field-input py-2 text-xs" />
            <button type="submit" class="btn-primary py-2 px-3 text-xs shrink-0">
              {{ catForm.editingId ? locale.t('common.save') : locale.t('common.add') }}
            </button>
          </div>
        </form>
        <div class="space-y-2">
          <div v-for="c in categories" :key="c.id" class="p-2.5 rounded-lg bg-[#FAF9F7] border border-stone-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="font-bold text-zinc-800 min-w-0 break-words">{{ c.name }} ({{ c.name_en }}) — {{ c.slug }}</span>
            <div class="flex gap-3 shrink-0">
              <button @click="editCategory(c)" class="text-violet-700 font-bold hover:underline">{{ locale.t('common.edit') }}</button>
              <button @click="removeCategory(c.id)" class="text-rose-600 font-bold hover:underline">{{ locale.t('common.delete') }}</button>
            </div>
          </div>
        </div>
      </div>

      <div class="surface-panel p-6 space-y-4">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('admin.settingsTitle') }}</h2>
        <form @submit.prevent="saveSettings" class="space-y-3">
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('admin.feeRateLabel') }}</label>
            <input v-model="settingsForm.platform_fee_rate" type="number" step="0.01" min="0" max="0.5" class="field-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('admin.termsLabel') }}</label>
            <textarea v-model="settingsForm.terms_of_service" rows="4" class="field-input text-xs"></textarea>
          </div>
          <button type="submit" class="btn-primary w-full py-2.5 text-xs">{{ locale.t('admin.saveSettingsBtn') }}</button>
        </form>

        <!-- Email Notification Settings -->
        <div class="pt-4 border-t border-stone-100 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-sm font-extrabold text-zinc-900">{{ locale.t('admin.emailSettingsTitle') }}</h3>
            <span
              class="text-[11px] font-bold px-2 py-0.5 rounded-full"
              :class="emailStatus.configured ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'"
            >
              {{ emailStatus.configured ? `${locale.t('admin.emailReady')} (${emailStatus.provider})` : locale.t('admin.emailNotReady') }}
            </span>
          </div>

          <p class="text-[11px] text-zinc-500 leading-relaxed">{{ locale.t('admin.emailRenderHint') }}</p>

          <div class="space-y-2.5">
            <div>
              <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('admin.notifyEmailLabel') }}</label>
              <input v-model="settingsForm.admin_notify_email" type="email" placeholder="bbom0903@gmail.com" class="field-input text-xs py-2" />
            </div>

            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="block text-xs font-bold text-zinc-700">{{ locale.t('admin.webhookUrlLabel') }}</label>
                <button
                  type="button"
                  @click="showAppsScriptGuide = !showAppsScriptGuide"
                  class="text-[11px] font-bold text-violet-700 hover:underline"
                >
                  {{ showAppsScriptGuide ? locale.t('admin.hideGuideBtn') : locale.t('admin.showGuideBtn') }}
                </button>
              </div>
              <input
                v-model="settingsForm.admin_mail_webhook_url"
                type="url"
                placeholder="https://script.google.com/macros/s/.../exec"
                class="field-input text-xs py-2 font-mono"
              />
            </div>

            <div v-if="showAppsScriptGuide" class="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200 text-[11px] text-zinc-700 space-y-2">
              <p class="font-bold text-zinc-900">{{ locale.t('admin.appsScriptTitle') }}</p>
              <ol class="list-decimal pl-4 space-y-1">
                <li>{{ locale.t('admin.appsScriptStep1') }} <a href="https://script.google.com" target="_blank" class="text-violet-700 font-bold underline">script.google.com</a></li>
                <li>{{ locale.t('admin.appsScriptStep2') }}</li>
                <li>{{ locale.t('admin.appsScriptStep3') }}</li>
                <li>{{ locale.t('admin.appsScriptStep4') }}</li>
              </ol>
              <pre class="bg-zinc-900 text-zinc-100 p-2.5 rounded text-[10px] overflow-x-auto">{{ appsScriptSnippet }}</pre>
              <button type="button" @click="copyAppsScript" class="btn-secondary text-[11px] py-1 px-2.5">
                {{ copiedScript ? locale.t('payment.copiedBtn') : locale.t('admin.copyScriptBtn') }}
              </button>
            </div>

            <div>
              <label class="block text-xs font-bold text-zinc-700 mb-1">
                {{ locale.t('admin.resendKeyLabel') }}
                <span v-if="emailStatus.has_resend_key" class="text-emerald-700 font-semibold ml-1">({{ locale.t('admin.keySaved') }})</span>
              </label>
              <input
                v-model="settingsForm.resend_api_key"
                type="password"
                placeholder="re_xxxxxxxxx"
                class="field-input text-xs py-2 font-mono"
              />
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button type="button" @click="saveSettings" class="btn-secondary py-2 text-xs">
                {{ locale.t('admin.saveEmailSettingsBtn') }}
              </button>
              <button type="button" :disabled="testingEmail" @click="sendTestEmail" class="btn-primary py-2 text-xs">
                {{ testingEmail ? locale.t('admin.testingEmailBtn') : locale.t('admin.testEmailBtn') }}
              </button>
            </div>
          </div>
        </div>

        <div class="pt-4 border-t border-stone-100 space-y-3">
          <h3 class="text-sm font-extrabold text-zinc-900">{{ locale.t('admin.bannersTitle') }}</h3>
          <form @submit.prevent="addBanner" class="space-y-2">
            <input v-model="bannerForm.title" type="text" required :placeholder="locale.t('admin.bannerTitlePlaceholder')" class="field-input py-2 text-xs" />
            <input v-model="bannerForm.subtitle" type="text" :placeholder="locale.t('admin.bannerSubPlaceholder')" class="field-input py-2 text-xs" />
            <div class="flex flex-col sm:flex-row sm:items-center gap-2">
              <input type="file" accept="image/png,image/jpeg" @change="bannerFile = $event.target.files?.[0]" class="block w-full sm:flex-1 max-w-full overflow-hidden text-xs text-zinc-600 file:mr-2.5 file:py-1.5 file:px-2.5 file:rounded-md file:border file:border-stone-200 file:bg-white file:text-zinc-700 file:font-semibold" />
              <button type="submit" class="btn-primary py-2 px-4 text-xs w-full sm:w-auto">{{ locale.t('admin.addBannerBtn') }}</button>
            </div>
          </form>
          <div v-for="b in banners" :key="b.id" class="p-2.5 rounded-lg bg-[#FAF9F7] border border-stone-200/70 flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold truncate text-zinc-800 min-w-0">{{ b.title }}</span>
            <button @click="removeBanner(b.id)" class="text-rose-600 font-bold shrink-0 hover:underline">{{ locale.t('common.delete') }}</button>
          </div>
        </div>
      </div>
    </section>
  </main>
</template>
