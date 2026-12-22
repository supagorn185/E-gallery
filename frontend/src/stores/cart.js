import { defineStore } from 'pinia';
import { ref, computed, watch } from 'vue';
import { useAuthStore } from '@/stores/auth';

const getStorageKey = (userId) =>
  userId ? `egallery_cart_user_${userId}` : 'egallery_cart_guest';

const readCart = (userId) => {
  try {
    return JSON.parse(localStorage.getItem(getStorageKey(userId)) || '[]');
  } catch {
    return [];
  }
};

export const useCartStore = defineStore('cart', () => {
  const auth = useAuthStore();

  // Clear legacy shared cart key if present from earlier versions
  localStorage.removeItem('egallery_cart');

  const items = ref(readCart(auth.user?.id));
  const toast = ref(null);
  let toastTimer = null;

  const showToast = (message, actionLabel = '', actionTo = '') => {
    if (toastTimer) clearTimeout(toastTimer);
    toast.value = { message, actionLabel, actionTo };
    toastTimer = setTimeout(() => {
      toast.value = null;
    }, 3200);
  };

  const dismissToast = () => {
    if (toastTimer) clearTimeout(toastTimer);
    toast.value = null;
  };

  watch(
    () => auth.user?.id,
    (newUserId) => {
      items.value = readCart(newUserId);
    }
  );

  const count = computed(() => items.value.length);
  const total = computed(() =>
    items.value.reduce((sum, item) => sum + Number(item.price || 0), 0)
  );

  const persist = () => {
    localStorage.setItem(getStorageKey(auth.user?.id), JSON.stringify(items.value));
  };

  const addItem = (artwork) => {
    if (artwork.status && artwork.status !== 'published') return false;
    if (artwork.stock !== null && artwork.stock !== undefined && Number(artwork.stock) <= 0) {
      return false;
    }
    if (items.value.some((i) => i.id === artwork.id)) return false;
    items.value.push({
      id: artwork.id,
      title: artwork.title,
      price: Number(artwork.price),
      artist_name: artwork.artist_name,
      category: artwork.category,
      palette: artwork.palette || 'from-violet-200 to-purple-300',
    });
    persist();
    return true;
  };

  const removeItem = (id) => {
    items.value = items.value.filter((i) => i.id !== id);
    persist();
  };

  const clearCart = () => {
    items.value = [];
    persist();
  };

  return {
    items,
    count,
    total,
    toast,
    showToast,
    dismissToast,
    addItem,
    removeItem,
    clearCart,
  };
});
