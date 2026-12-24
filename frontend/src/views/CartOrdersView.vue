<script setup>
import { ref, computed, watch, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import api from '@/api/client';
import { useCartStore } from '@/stores/cart';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import CheckoutStepper from '@/components/CheckoutStepper.vue';

const router = useRouter();
const cart = useCartStore();
const auth = useAuthStore();
const locale = useLocaleStore();

const orders = ref([]);
const soldOutMap = ref({});
const feeRate = ref(0.05);
const message = ref('');
const errorMsg = ref('');

const hasSoldOutInCart = computed(() => cart.items.some((i) => soldOutMap.value[i.id]));

const feeAmount = computed(() => Number((cart.total * feeRate.value).toFixed(2)));
const artistNetAmount = computed(() => Number((cart.total - feeAmount.value).toFixed(2)));
const grandTotal = computed(() => cart.total);

const refreshStockStatus = async () => {
  if (cart.items.length === 0) {
    soldOutMap.value = {};
    return;
  }
  const nextMap = {};
  await Promise.all(
    cart.items.map(async (item) => {
      try {
        const res = await api.get(`/artworks/${item.id}`);
        const art = res.data?.data;
        if (!art || art.status !== 'published' || (art.stock !== null && art.stock !== undefined && Number(art.stock) <= 0)) {
          nextMap[item.id] = true;
        }
      } catch (err) {
        if (err.response?.status === 404) {
          nextMap[item.id] = true;
        }
      }
    })
  );
  soldOutMap.value = nextMap;
};

const loadData = async () => {
  try {
    const settingsRes = await api.get('/settings/public');
    feeRate.value = Number(settingsRes.data?.data?.fee_rate ?? 0.05);
  } catch {
    feeRate.value = 0.05;
  }

  await refreshStockStatus();

  if (!auth.isAuthenticated) return;
  try {
    const { data } = await api.get('/orders');
    orders.value = data.data || [];
  } catch {
    orders.value = [];
  }
};

watch(
  () => cart.items.map((i) => i.id).join(','),
  () => {
    refreshStockStatus();
  }
);

const checkout = async () => {
  message.value = '';
  errorMsg.value = '';
  await refreshStockStatus();
  if (hasSoldOutInCart.value) {
    errorMsg.value = locale.t('card.soldOut');
    return;
  }
  try {
    const artwork_ids = cart.items.map((i) => i.id);
    const { data } = await api.post('/orders', {
      artwork_ids,
      payment_method: 'promptpay',
    });
    cart.clearCart();
    router.push({ name: 'payment', query: { type: 'order', id: data.data.id } });
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('cart.createOrderErr');
  }
};

const cancelPendingOrder = async (orderId) => {
  message.value = '';
  errorMsg.value = '';
  try {
    await api.post(`/orders/${orderId}/cancel`);
    message.value = locale.t('cart.cancelOrderSuccess');
    await loadData();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('cart.cancelOrderErr');
  }
};

const downloadArtwork = async (artworkId, title) => {
  try {
    const response = await api.get(`/artworks/${artworkId}/download`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${title || 'artwork'}.png`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('cart.downloadErr');
  }
};

const statusLabel = (ord) => {
  const status = ord?.status;
  const translated = locale.t(`cart.orderStatus.${status}`);
  return translated === `cart.orderStatus.${status}` ? status : translated;
};

const checkoutProgress = computed(() => {
  if (cart.items.length > 0) {
    return { step: 1, completed: false };
  }
  const latest = orders.value[0];
  if (!latest) return { step: 1, completed: false };
  if (latest.status === 'completed' || latest.status === 'paid') {
    return { step: 4, completed: true };
  }
  if (latest.status === 'payment_uploaded') {
    return { step: 3, completed: false };
  }
  if (latest.status === 'pending') {
    return { step: 2, completed: false };
  }
  return { step: 1, completed: false };
});

onMounted(loadData);
</script>

<template>
  <main class="max-w-7xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-5 sm:space-y-6">
    <CheckoutStepper :step="checkoutProgress.step" :completed="checkoutProgress.completed" />

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
      <!-- Cart -->
    <section class="lg:col-span-5 surface-panel p-4 sm:p-6 h-fit">
      <div class="flex items-center justify-between pb-4 border-b border-stone-100 mb-4">
        <h1 class="text-xl font-extrabold text-zinc-900">{{ locale.t('cart.title') }}</h1>
        <span class="text-xs font-bold px-2.5 py-1 rounded-md bg-stone-100 text-zinc-700">{{ locale.t('cart.itemsCount', { count: cart.count }) }}</span>
      </div>

      <div v-if="message" class="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
        {{ message }}
      </div>
      <div v-if="errorMsg" class="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
        {{ errorMsg }}
      </div>

      <div v-if="cart.items.length === 0" class="py-10 text-center space-y-3">
        <p class="text-sm text-zinc-500">{{ locale.t('cart.empty') }}</p>
        <router-link to="/marketplace" class="btn-secondary text-xs">{{ locale.t('cart.browseShop') }}</router-link>
      </div>

      <div v-else class="space-y-3">
        <div
          v-for="item in cart.items"
          :key="item.id"
          class="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#FAF9F7] border border-stone-200/70"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <p class="text-sm font-bold text-zinc-900 truncate">{{ item.title }}</p>
              <span v-if="soldOutMap[item.id]" class="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700">
                {{ locale.t('card.soldOut') }}
              </span>
            </div>
            <p class="text-xs text-zinc-500">{{ item.artist_name }}</p>
          </div>
          <div class="flex items-center gap-3 shrink-0">
            <span class="text-sm font-extrabold text-zinc-900">฿{{ item.price.toLocaleString() }}</span>
            <button @click="cart.removeItem(item.id)" class="text-xs text-rose-600 font-semibold hover:underline">
              {{ locale.t('common.delete') }}
            </button>
          </div>
        </div>

        <div class="pt-4 border-t border-stone-200 space-y-1.5 text-sm">
          <div class="flex justify-between text-zinc-600 text-xs">
            <span>{{ locale.t('cart.artistShare') }}</span>
            <span>฿{{ artistNetAmount.toLocaleString() }}</span>
          </div>
          <div class="flex justify-between text-zinc-600 text-xs">
            <span>{{ locale.t('cart.adminFee', { percent: Math.round(feeRate * 100) }) }}</span>
            <span>฿{{ feeAmount.toLocaleString() }}</span>
          </div>
          <div class="flex justify-between pt-2 border-t border-stone-200 text-base font-extrabold text-zinc-900">
            <span>{{ locale.t('cart.grandTotal') }}</span>
            <span class="text-violet-700">฿{{ grandTotal.toLocaleString() }}</span>
          </div>
          <p class="text-[11px] text-zinc-500 pt-1">
            {{ locale.t('marketplace.feeNotice', { percent: Math.round(feeRate * 100) }) }}
            · <router-link to="/terms" class="text-violet-700 font-semibold hover:underline">{{ locale.t('nav.terms') }}</router-link>
          </p>
        </div>

        <button
          v-if="auth.isAuthenticated"
          @click="checkout"
          :disabled="hasSoldOutInCart"
          class="btn-primary w-full py-3"
        >
          {{ hasSoldOutInCart ? locale.t('card.soldOut') : locale.t('cart.checkoutBtn') }}
        </button>
        <router-link
          v-else
          to="/login"
          class="btn-primary w-full py-3 text-center"
        >
          {{ locale.t('cart.loginToCheckoutBtn') }}
        </router-link>
      </div>
    </section>

    <!-- Orders & Slip Upload & Downloads -->
    <section class="lg:col-span-7 surface-panel p-4 sm:p-6">
      <h2 class="text-xl font-extrabold text-zinc-900 pb-4 border-b border-stone-100 mb-4">
        {{ locale.t('cart.ordersTitle') }}
      </h2>

      <div v-if="!auth.isAuthenticated" class="py-10 text-center text-sm text-zinc-500">
        {{ locale.t('cart.needLoginOrders') }}
      </div>
      <div v-else-if="orders.length === 0" class="py-10 text-center text-sm text-zinc-500">
        {{ locale.t('cart.emptyOrders') }}
      </div>
      <div v-else class="space-y-4">
        <div
          v-for="ord in orders"
          :key="ord.id"
          class="p-3.5 sm:p-4 rounded-xl bg-[#FAF9F7] border border-stone-200/80 space-y-3"
        >
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <p class="text-sm font-extrabold text-zinc-900 break-all">{{ ord.order_number }}</p>
              <p class="text-xs text-zinc-500 break-words">
                {{ locale.t('cart.orderAmountPrefix') }} <strong class="text-zinc-900">฿{{ Number(ord.total_amount).toLocaleString() }}</strong>
                {{ locale.t('cart.orderSplitDetail', { net: Number(Number(ord.total_amount) - Number(ord.fee_amount)).toLocaleString(), fee: Number(ord.fee_amount).toLocaleString() }) }}
              </p>
            </div>
            <span
              class="text-[11px] font-bold px-2.5 py-1 rounded-md"
              :class="
                ord.status === 'completed' || ord.status === 'paid'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : ord.status === 'cancelled'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              "
            >
              {{ statusLabel(ord) }}
            </span>
          </div>

          <div class="space-y-2">
            <div
              v-for="item in ord.items"
              :key="item.id"
              class="flex flex-wrap items-center justify-between gap-2 bg-white p-3 rounded-lg border border-stone-200/80"
            >
              <div class="min-w-0">
                <p class="text-xs font-bold text-zinc-900 truncate">{{ item.title }}</p>
                <p class="text-[11px] text-zinc-500">{{ item.artist_name }} · ฿{{ Number(item.price).toLocaleString() }}</p>
              </div>
              <button
                v-if="ord.status === 'completed' || ord.status === 'paid'"
                @click="downloadArtwork(item.artwork_id, item.title)"
                class="btn-primary py-1.5 px-3 text-xs shrink-0"
              >
                {{ locale.t('cart.downloadHighRes') }}
              </button>
              <span v-else class="text-[11px] text-zinc-400 shrink-0">{{ locale.t('cart.waitingSlipApproval') }}</span>
            </div>
          </div>

          <div v-if="ord.transaction?.slip_url" class="text-xs text-zinc-600 flex flex-wrap items-center gap-2">
            <span>{{ locale.t('cart.attachedProof') }}</span>
            <a :href="ord.transaction.slip_url" target="_blank" class="text-violet-700 font-bold hover:underline">
              {{ locale.t('cart.viewSlipImage') }}
            </a>
          </div>

          <div v-if="ord.status === 'pending' || ord.status === 'payment_uploaded'" class="flex flex-wrap items-center gap-2 pt-1">
            <router-link
              :to="{ name: 'payment', query: { type: 'order', id: ord.id } }"
              class="btn-primary py-1.5 px-4 text-xs"
            >
              {{ ord.transaction?.slip_url ? locale.t('cart.goPaymentOrReupload') : locale.t('cart.goPayment') }}
            </router-link>
            <button
              v-if="ord.status === 'pending'"
              @click="cancelPendingOrder(ord.id)"
              class="btn-secondary py-1.5 px-3 text-xs text-rose-700 border-rose-200 hover:bg-rose-50"
            >
              {{ locale.t('cart.cancelOrderBtn') }}
            </button>
          </div>
        </div>
      </div>
    </section>
    </div>
  </main>
</template>
