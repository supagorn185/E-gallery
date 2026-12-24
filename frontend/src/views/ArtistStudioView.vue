<script setup>
import { ref, reactive, onMounted } from 'vue';
import api from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import { CATEGORIES } from '@/data/mockShowcase';
import { FALLBACK_ARTWORK_IMAGE, toThumbnailUrl } from '@/utils/media';

const auth = useAuthStore();
const locale = useLocaleStore();
const activeTab = ref('dashboard');
const dashboard = ref(null);
const artworks = ref([]);
const commissions = ref([]);
const categories = ref(CATEGORIES);
const message = ref('');
const errorMsg = ref('');

const artForm = reactive({
  editingId: null,
  title: '',
  category: 'anime',
  price: 750,
  stock: 1,
  license_type: 'personal',
  badge: 'new',
  description: '',
});
const previewFile = ref(null);
const artworkFile = ref(null);

const settingsForm = reactive({
  commission_open: true,
  max_queue: 5,
  commission_starting_price: 500,
  turnaround_days: 7,
});

const rateForm = reactive({
  title: '',
  size_label: '2500 x 3500 px',
  base_price: 850,
  description: '',
});

const withdrawForm = reactive({
  amount: 500,
  bank_name: 'ธนาคารกสิกรไทย (KBANK)',
  account_number: '',
  account_name: '',
});

const workUploads = ref({});

const loadAll = async () => {
  try {
    const [dashRes, artRes, commRes, catRes] = await Promise.all([
      api.get('/artists/me/dashboard'),
      api.get('/artworks', { params: { artist_id: auth.user.id, limit: 50, include_all: true } }),
      api.get('/commissions'),
      api.get('/categories'),
    ]);
    dashboard.value = dashRes.data.data;
    Object.assign(settingsForm, {
      commission_open: dashboard.value.commission_open,
      max_queue: dashboard.value.max_queue,
      commission_starting_price: dashboard.value.commission_starting_price,
      turnaround_days: dashboard.value.turnaround_days,
    });
    artworks.value = artRes.data.data || [];
    commissions.value = commRes.data.data || [];
    if (catRes.data?.data?.length) categories.value = catRes.data.data;
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('studio.errLoad');
  }
};

const resetArtForm = () => {
  artForm.editingId = null;
  artForm.title = '';
  artForm.category = 'anime';
  artForm.price = 750;
  artForm.stock = 1;
  artForm.license_type = 'personal';
  artForm.badge = 'new';
  artForm.description = '';
  previewFile.value = null;
  artworkFile.value = null;
};

const saveArtwork = async () => {
  message.value = '';
  errorMsg.value = '';

  const cleanTitle = String(artForm.title || '').trim();
  if (cleanTitle.length < 3) {
    errorMsg.value = locale.lang === 'en' ? 'Artwork title must be at least 3 characters' : 'ชื่อผลงานต้องมีความยาวอย่างน้อย 3 ตัวอักษร';
    return;
  }
  if (!Number.isFinite(Number(artForm.price)) || Number(artForm.price) < 50) {
    errorMsg.value = locale.lang === 'en' ? 'Price must be at least ฿50' : 'ราคาผลงานต้องไม่ต่ำกว่า 50 บาท';
    return;
  }
  if (!artForm.editingId && !previewFile.value) {
    errorMsg.value = locale.lang === 'en' ? 'Please upload a preview image before publishing' : 'กรุณาอัปโหลดรูปภาพตัวอย่างผลงานก่อนเผยแพร่';
    return;
  }

  try {
    const fd = new FormData();
    fd.append('title', cleanTitle);
    fd.append('category', artForm.category);
    fd.append('price', artForm.price);
    fd.append('stock', artForm.stock === '' || artForm.stock === null ? '1' : String(artForm.stock));
    fd.append('license_type', artForm.license_type);
    fd.append('badge', artForm.badge);
    fd.append('description', artForm.description);
    if (previewFile.value) fd.append('preview', previewFile.value);
    if (artworkFile.value) fd.append('artwork_file', artworkFile.value);

    if (artForm.editingId) {
      await api.put(`/artworks/${artForm.editingId}`, fd);
      message.value = locale.t('studio.msgSavedEdit');
    } else {
      await api.post('/artworks', fd);
      message.value = locale.t('studio.msgAddedArt');
    }

    resetArtForm();
    await loadAll();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('studio.errSaveArt');
  }
};

const editArtwork = (art) => {
  artForm.editingId = art.id;
  artForm.title = art.title;
  artForm.category = art.category;
  artForm.price = Number(art.price);
  artForm.stock = art.stock === null || art.stock === undefined ? '' : Number(art.stock);
  artForm.license_type = art.license_type;
  artForm.badge = art.badge;
  artForm.description = art.description || '';
  activeTab.value = 'artworks';
};

const deleteArtwork = async (id) => {
  await api.delete(`/artworks/${id}`);
  await loadAll();
};

const toggleArtworkStock = async (art) => {
  message.value = '';
  errorMsg.value = '';
  try {
    const isCurrentlySoldOut = art.stock !== null && art.stock !== undefined && Number(art.stock) <= 0;
    const nextStock = isCurrentlySoldOut ? '1' : '0';
    await api.put(`/artworks/${art.id}`, { stock: nextStock });
    message.value = isCurrentlySoldOut ? locale.t('studio.msgRestocked') : locale.t('studio.msgMarkedSoldOut');
    await loadAll();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('studio.errSaveArt');
  }
};

const saveCommissionSettings = async () => {
  message.value = '';
  await api.put('/artists/me/commission-settings', settingsForm);
  message.value = locale.t('studio.msgSavedSettings');
  await loadAll();
};

const addRate = async () => {
  message.value = '';
  await api.post('/artists/me/rates', rateForm);
  rateForm.title = '';
  rateForm.description = '';
  message.value = locale.t('studio.msgAddedRate');
  await loadAll();
};

const deleteRate = async (id) => {
  await api.delete(`/artists/me/rates/${id}`);
  await loadAll();
};

const ensureWorkSlot = (commId) => {
  if (!workUploads.value[commId]) {
    workUploads.value[commId] = { draft_file: null, final_file: null, draft_note: '' };
  }
  return workUploads.value[commId];
};

const onWorkFile = (commId, field, event) => {
  const slot = ensureWorkSlot(commId);
  slot[field] = event.target.files?.[0] || null;
};

const onDraftNote = (commId, value) => {
  const slot = ensureWorkSlot(commId);
  slot.draft_note = value;
};

const updateCommissionProgress = async (commId, status) => {
  message.value = '';
  errorMsg.value = '';
  try {
    const fd = new FormData();
    fd.append('status', status);
    const files = workUploads.value[commId] || {};
    if (files.draft_file) fd.append('draft_file', files.draft_file);
    if (files.final_file) fd.append('final_file', files.final_file);
    if (files.draft_note) fd.append('draft_note', files.draft_note);

    await api.patch(`/commissions/${commId}/status`, fd);
    message.value = locale.t('studio.msgUpdatedProgress');
    await loadAll();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('studio.errUpdateProgress');
  }
};

const requestWithdrawal = async () => {
  message.value = '';
  errorMsg.value = '';
  try {
    await api.post('/artists/me/withdrawals', withdrawForm);
    message.value = locale.t('studio.msgWithdrawSent');
    await loadAll();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('studio.errWithdraw');
  }
};

onMounted(loadAll);
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
    <div class="surface-panel p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div>
        <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">{{ locale.t('studio.title') }}</h1>
        <p class="text-xs text-zinc-500 mt-1">{{ locale.t('studio.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-stone-100 p-1 rounded-lg w-full lg:w-auto">
        <button
          v-for="tab in [
            { id: 'dashboard', label: locale.t('studio.tabs.dashboard') },
            { id: 'artworks', label: locale.t('studio.tabs.artworks') },
            { id: 'rates', label: locale.t('studio.tabs.rates') },
            { id: 'commissions', label: locale.t('studio.tabs.commissions') },
          ]"
          :key="tab.id"
          @click="activeTab = tab.id"
          class="shrink-0 px-3.5 py-2 rounded-md text-xs font-bold transition"
          :class="activeTab === tab.id ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'"
        >
          {{ tab.label }}
        </button>
      </div>
    </div>

    <div v-if="message" class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{{ message }}</div>
    <div v-if="errorMsg" class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">{{ errorMsg }}</div>

    <!-- Tab 1: Artist Revenue & Sales History -->
    <section v-if="activeTab === 'dashboard' && dashboard" class="space-y-6">
      <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('studio.netRevenueCard') }}</p>
          <p class="text-lg sm:text-2xl font-extrabold text-emerald-700 mt-1 truncate">฿{{ (dashboard.total_artist_revenue ?? dashboard.total_earnings).toLocaleString() }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('studio.walletCard') }}</p>
          <p class="text-lg sm:text-2xl font-extrabold text-violet-700 mt-1 truncate">฿{{ Number(dashboard.wallet_balance || 0).toLocaleString() }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('studio.soldCountCard') }}</p>
          <p class="text-lg sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ dashboard.sales_history?.length || dashboard.total_orders }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4">
          <p class="text-xs text-zinc-500">{{ locale.t('studio.queueCard') }}</p>
          <p class="text-lg sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ dashboard.active_queue }} / {{ dashboard.max_queue }}</p>
        </div>
        <div class="surface-panel p-3.5 sm:p-4 col-span-2 sm:col-span-1">
          <p class="text-xs text-zinc-500">{{ locale.t('studio.artworksCard') }}</p>
          <p class="text-lg sm:text-2xl font-extrabold text-zinc-900 mt-1">{{ dashboard.total_artworks }}</p>
        </div>
      </div>

      <!-- Withdrawal Request & History -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form @submit.prevent="requestWithdrawal" class="lg:col-span-5 surface-panel p-4 sm:p-6 space-y-3.5 h-fit">
          <div class="pb-3 border-b border-stone-100">
            <h2 class="text-base font-extrabold text-zinc-900">{{ locale.t('studio.withdrawTitle') }}</h2>
            <p class="text-xs text-zinc-500 mt-0.5">{{ locale.t('studio.withdrawSub') }}</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.withdrawAmount') }}</label>
              <input v-model.number="withdrawForm.amount" type="number" min="100" required class="field-input" />
            </div>
            <div>
              <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.withdrawBank') }}</label>
              <input v-model="withdrawForm.bank_name" type="text" required class="field-input" />
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.withdrawAccNum') }}</label>
              <input v-model="withdrawForm.account_number" type="text" required :placeholder="locale.t('studio.withdrawAccNumPlaceholder')" class="field-input" />
            </div>
            <div>
              <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.withdrawAccName') }}</label>
              <input v-model="withdrawForm.account_name" type="text" required :placeholder="locale.t('studio.withdrawAccNamePlaceholder')" class="field-input" />
            </div>
          </div>
          <button type="submit" class="btn-primary w-full py-2.5 text-xs">
            {{ locale.t('studio.withdrawSubmitBtn') }}
          </button>
        </form>

        <div class="lg:col-span-7 surface-panel p-4 sm:p-6 space-y-3">
          <h2 class="text-base font-extrabold text-zinc-900 pb-3 border-b border-stone-100">
            {{ locale.t('studio.withdrawHistoryTitle') }} ({{ dashboard.withdrawals?.length || 0 }})
          </h2>
          <div v-if="!dashboard.withdrawals?.length" class="py-8 text-center text-sm text-zinc-500">
            {{ locale.t('studio.emptyWithdrawals') }}
          </div>
          <div v-else class="space-y-2.5 max-h-64 overflow-y-auto pr-1">
            <div
              v-for="w in dashboard.withdrawals"
              :key="w.id"
              class="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200/80 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <p class="font-extrabold text-zinc-900">฿{{ Number(w.amount).toLocaleString() }} · {{ w.bank_name }}</p>
                <p class="text-zinc-500">{{ w.account_number }} ({{ w.account_name }})</p>
              </div>
              <span
                class="px-2.5 py-1 rounded-md font-bold"
                :class="
                  w.status === 'approved'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : w.status === 'rejected'
                    ? 'bg-rose-50 text-rose-700 border border-rose-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
                "
              >
                {{ locale.t(`studio.withdrawStatus.${w.status}`) }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="surface-panel p-4 sm:p-6 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-100">
          <div>
            <h2 class="text-base font-extrabold text-zinc-900">{{ locale.t('studio.salesHistoryTitle') }}</h2>
            <p class="text-xs text-zinc-500 mt-0.5">{{ locale.t('studio.salesHistorySub') }}</p>
          </div>
        </div>

        <div v-if="!dashboard.sales_history?.length" class="py-8 text-center text-sm text-zinc-500">
          {{ locale.t('studio.emptySales') }}
        </div>
        <div v-else class="overflow-x-auto">
          <table class="w-full text-xs text-left min-w-[600px]">
            <thead class="bg-[#FAF9F7] text-zinc-600 border-b border-stone-200">
              <tr>
                <th class="p-3 font-bold">{{ locale.t('studio.colRef') }}</th>
                <th class="p-3 font-bold">{{ locale.t('studio.colItem') }}</th>
                <th class="p-3 font-bold">{{ locale.t('studio.colType') }}</th>
                <th class="p-3 font-bold">{{ locale.t('studio.colGross') }}</th>
                <th class="p-3 font-bold">{{ locale.t('studio.colFee') }}</th>
                <th class="p-3 font-bold">{{ locale.t('studio.colNet') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-stone-100">
              <tr v-for="s in dashboard.sales_history" :key="`${s.source_type}-${s.id}`" class="hover:bg-stone-50/70">
                <td class="p-3 font-mono font-semibold text-zinc-800">{{ s.ref_code }}</td>
                <td class="p-3 font-bold text-zinc-900">{{ s.title }}</td>
                <td class="p-3 text-zinc-500">{{ s.source_type === 'artwork' ? locale.t('studio.typeArtwork') : locale.t('studio.typeCommission') }}</td>
                <td class="p-3">฿{{ Number(s.gross_amount).toLocaleString() }}</td>
                <td class="p-3 text-zinc-500">฿{{ Number(s.admin_fee).toLocaleString() }}</td>
                <td class="p-3 font-extrabold text-emerald-700">฿{{ Number(s.artist_net).toLocaleString() }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Tab 2: Artworks CRUD + PNG/JPG Upload -->
    <section v-if="activeTab === 'artworks'" class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form @submit.prevent="saveArtwork" class="lg:col-span-5 surface-panel p-4 sm:p-6 space-y-3.5 h-fit">
        <div class="flex items-center justify-between pb-3 border-b border-stone-100">
          <h2 class="text-lg font-extrabold text-zinc-900">{{ artForm.editingId ? locale.t('studio.editArtTitle') : locale.t('studio.addArtTitle') }}</h2>
          <button v-if="artForm.editingId" type="button" @click="resetArtForm" class="text-xs font-semibold text-zinc-500 hover:text-zinc-900">
            {{ locale.t('common.cancel') }}
          </button>
        </div>
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.artTitleLabel') }}</label>
          <input v-model="artForm.title" type="text" minlength="3" required class="field-input" />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.categoryLabel') }}</label>
            <select v-model="artForm.category" class="field-input">
              <option v-for="c in categories" :key="c.slug" :value="c.slug">{{ locale.catName(c) }}</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.priceLabel') }}</label>
            <input v-model.number="artForm.price" type="number" min="50" required class="field-input" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.stockLabel') }}</label>
          <input
            v-model="artForm.stock"
            type="number"
            min="0"
            :placeholder="locale.t('studio.stockPlaceholder')"
            class="field-input"
          />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.licenseLabel') }}</label>
            <select v-model="artForm.license_type" class="field-input">
              <option value="personal">{{ locale.t('studio.licensePersonal') }}</option>
              <option value="commercial">{{ locale.t('studio.licenseCommercial') }}</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.badgeLabel') }}</label>
            <select v-model="artForm.badge" class="field-input">
              <option value="new">{{ locale.t('studio.badgeNew') }}</option>
              <option value="popular">{{ locale.t('studio.badgePopular') }}</option>
              <option value="featured">{{ locale.t('studio.badgeFeatured') }}</option>
              <option value="none">{{ locale.t('studio.badgeNone') }}</option>
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.previewUploadLabel') }}</label>
          <input type="file" accept="image/png,image/jpeg" @change="previewFile = $event.target.files?.[0]" class="block w-full max-w-full overflow-hidden text-xs text-zinc-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-stone-200 file:bg-white file:text-zinc-700 file:font-semibold" />
        </div>
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.finalUploadLabel') }}</label>
          <input type="file" accept="image/png,image/jpeg" @change="artworkFile = $event.target.files?.[0]" class="block w-full max-w-full overflow-hidden text-xs text-zinc-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-stone-200 file:bg-white file:text-zinc-700 file:font-semibold" />
        </div>
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.descLabel') }}</label>
          <textarea v-model="artForm.description" rows="2" class="field-input"></textarea>
        </div>
        <button type="submit" class="btn-primary w-full py-2.5">
          {{ artForm.editingId ? locale.t('studio.saveEditBtn') : locale.t('studio.publishBtn') }}
        </button>
      </form>

      <div class="lg:col-span-7 surface-panel p-4 sm:p-6 space-y-3">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('studio.myArtworksTitle', { count: artworks.length }) }}</h2>
        <div v-for="art in artworks" :key="art.id" class="p-3.5 rounded-lg bg-[#FAF9F7] border border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <img
              :src="toThumbnailUrl(art.preview_url) || FALLBACK_ARTWORK_IMAGE"
              @error="(e) => { e.target.src = FALLBACK_ARTWORK_IMAGE; }"
              loading="lazy"
              decoding="async"
              class="w-14 h-11 rounded-md object-cover bg-stone-200 shrink-0"
              :alt="locale.t('card.artAlt', { title: art.title, artist: auth.user?.display_name || 'Artist' })"
            />
            <div class="min-w-0">
              <p class="text-sm font-bold text-zinc-900 truncate">{{ art.title }}</p>
              <p class="text-xs text-zinc-500">
                {{ art.category }} · ฿{{ Number(art.price).toLocaleString() }} · {{ locale.t('studio.statusLabel') }} {{ art.status }}
                ·
                <span :class="art.stock !== null && Number(art.stock) <= 0 ? 'text-rose-600 font-bold' : ''">
                  {{ art.stock === null || art.stock === undefined ? locale.t('studio.stockUnlimited') : Number(art.stock) <= 0 ? locale.t('studio.stockSoldOut') : locale.t('studio.stockRemaining', { count: art.stock }) }}
                </span>
              </p>
            </div>
          </div>
          <div class="flex flex-wrap gap-2 shrink-0 justify-end">
            <button
              @click="toggleArtworkStock(art)"
              class="px-3 py-1.5 rounded-lg text-xs font-bold border"
              :class="
                art.stock !== null && art.stock !== undefined && Number(art.stock) <= 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              "
            >
              {{ art.stock !== null && art.stock !== undefined && Number(art.stock) <= 0 ? locale.t('studio.restockBtn') : locale.t('studio.markSoldOutBtn') }}
            </button>
            <button @click="editArtwork(art)" class="btn-secondary py-1.5 px-3 text-xs">{{ locale.t('common.edit') }}</button>
            <button @click="deleteArtwork(art.id)" class="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">{{ locale.t('common.delete') }}</button>
          </div>
        </div>
      </div>
    </section>

    <!-- Tab 3: Commission Settings & Rates -->
    <section v-if="activeTab === 'rates'" class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form @submit.prevent="saveCommissionSettings" class="lg:col-span-5 surface-panel p-4 sm:p-6 space-y-4 h-fit">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('studio.commSettingsTitle') }}</h2>
        <label class="flex items-center gap-2.5 text-sm font-bold text-zinc-800 cursor-pointer">
          <input v-model="settingsForm.commission_open" type="checkbox" class="w-4 h-4 accent-violet-700" />
          {{ locale.t('studio.commOpenCheck') }}
        </label>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.maxQueueLabel') }}</label>
            <input v-model.number="settingsForm.max_queue" type="number" min="1" class="field-input" />
          </div>
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('studio.startingPriceLabel') }}</label>
            <input v-model.number="settingsForm.commission_starting_price" type="number" min="0" class="field-input" />
          </div>
        </div>
        <button type="submit" class="btn-primary w-full py-2.5">{{ locale.t('studio.saveSettingsBtn') }}</button>
      </form>

      <div class="lg:col-span-7 surface-panel p-4 sm:p-6 space-y-4">
        <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('studio.ratesTitle') }}</h2>
        <form @submit.prevent="addRate" class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input v-model="rateForm.title" type="text" required :placeholder="locale.t('studio.rateTypePlaceholder')" class="field-input text-xs py-2" />
          <input v-model="rateForm.size_label" type="text" required :placeholder="locale.t('studio.rateSizePlaceholder')" class="field-input text-xs py-2" />
          <div class="flex gap-2">
            <input v-model.number="rateForm.base_price" type="number" required :placeholder="locale.t('studio.ratePricePlaceholder')" class="field-input text-xs py-2" />
            <button type="submit" class="btn-primary py-2 px-4 text-xs shrink-0">{{ locale.t('common.add') }}</button>
          </div>
        </form>
        <div class="space-y-2">
          <div v-for="r in dashboard?.rates || []" :key="r.id" class="p-3 rounded-lg bg-[#FAF9F7] border border-stone-200/70 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span class="font-bold text-zinc-900">{{ r.title }}</span>
              <span class="text-zinc-500 ml-2">({{ r.size_label }})</span>
            </div>
            <div class="flex items-center gap-3">
              <span class="font-extrabold text-violet-700">฿{{ Number(r.base_price).toLocaleString() }}</span>
              <button @click="deleteRate(r.id)" class="text-rose-600 font-bold hover:underline">{{ locale.t('common.delete') }}</button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Tab 4: Manage Commission Queue, Drafts & Final Deliveries -->
    <section v-if="activeTab === 'commissions'" class="surface-panel p-4 sm:p-6 space-y-4">
      <h2 class="text-lg font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('studio.commQueueTitle') }}</h2>
      <div v-if="commissions.length === 0" class="py-8 text-center text-sm text-zinc-500">{{ locale.t('studio.emptyCommissions') }}</div>
      <div v-for="c in commissions" :key="c.id" class="p-3.5 sm:p-4 rounded-xl bg-[#FAF9F7] border border-stone-200 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-sm font-extrabold text-zinc-900">{{ c.title }}</p>
            <p class="text-xs text-zinc-500">{{ locale.t('studio.commCustomerNet', { name: c.customer_name, net: Number(c.artist_net || c.budget).toLocaleString() }) }}</p>
          </div>
          <span class="px-2.5 py-1 rounded-md bg-white border border-stone-200 text-zinc-800 text-xs font-bold uppercase">{{ c.status }}</span>
        </div>
        <p class="text-xs text-zinc-600">{{ c.brief }}</p>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 bg-white p-3.5 rounded-lg border border-stone-200/80">
          <div>
            <label class="block text-[11px] font-bold text-zinc-700 mb-1">{{ locale.t('studio.draftUploadLabel') }}</label>
            <input type="file" accept="image/png,image/jpeg" @change="onWorkFile(c.id, 'draft_file', $event)" class="block w-full max-w-full overflow-hidden text-xs text-zinc-600 file:mr-2.5 file:py-1.5 file:px-2.5 file:rounded-md file:border file:border-stone-200 file:bg-stone-50 file:text-zinc-700 file:font-semibold" />
          </div>
          <div>
            <label class="block text-[11px] font-bold text-zinc-700 mb-1">{{ locale.t('studio.finalFileLabel') }}</label>
            <input type="file" accept="image/png,image/jpeg" @change="onWorkFile(c.id, 'final_file', $event)" class="block w-full max-w-full overflow-hidden text-xs text-zinc-600 file:mr-2.5 file:py-1.5 file:px-2.5 file:rounded-md file:border file:border-stone-200 file:bg-stone-50 file:text-zinc-700 file:font-semibold" />
          </div>
          <div class="md:col-span-2">
            <label class="block text-[11px] font-bold text-zinc-700 mb-1">{{ locale.t('studio.draftNoteLabel') }}</label>
            <input
              type="text"
              :value="workUploads[c.id]?.draft_note || ''"
              @input="onDraftNote(c.id, $event.target.value)"
              :placeholder="locale.t('studio.draftNotePlaceholder')"
              class="field-input py-1.5 text-xs"
            />
          </div>
        </div>
        <div class="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
          <button @click="updateCommissionProgress(c.id, 'in_progress')" class="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold">
            {{ locale.t('studio.btnInProgress') }}
          </button>
          <button @click="updateCommissionProgress(c.id, 'review')" class="px-3 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold">
            {{ locale.t('studio.btnReview') }}
          </button>
          <button @click="updateCommissionProgress(c.id, 'completed')" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
            {{ locale.t('studio.btnCompleted') }}
          </button>
          <button @click="updateCommissionProgress(c.id, 'rejected')" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">
            {{ locale.t('studio.btnRejected') }}
          </button>
        </div>
      </div>
    </section>
  </main>
</template>
