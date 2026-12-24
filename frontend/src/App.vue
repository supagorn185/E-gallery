<script setup>
import { onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import Navbar from '@/components/Navbar.vue';
import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';
import { useLocaleStore } from '@/stores/locale';
import { applySeoMeta, ROUTE_SEO } from '@/utils/seo';

const route = useRoute();
const auth = useAuthStore();
const cart = useCartStore();
const locale = useLocaleStore();

watch(
  () => locale.lang,
  (lang) => {
    const seoKey = route.meta?.seoKey;
    if (seoKey && ROUTE_SEO[lang]?.[seoKey]) {
      applySeoMeta({ ...ROUTE_SEO[lang][seoKey], path: route.path, lang });
    }
  }
);

onMounted(() => {
  if (auth.token) {
    auth.fetchMe();
  }
});
</script>

<template>
  <div class="relative min-h-screen flex flex-col text-zinc-900 overflow-x-hidden">
    <!-- Fixed Wallpaper Background with Soft Light Veil to Preserve Original Theme Readability -->
    <div class="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-[#FAF9F7]">
      <img
        src="/images/bg-fantasy-guild.webp"
        alt=""
        class="w-full h-full object-cover object-center scale-[1.02]"
      />
      <div
        class="absolute inset-0"
        style="
          background: linear-gradient(
            180deg,
            rgba(250, 249, 247, 0.56) 0%,
            rgba(250, 249, 247, 0.66) 50%,
            rgba(250, 249, 247, 0.78) 100%
          );
        "
      ></div>
    </div>

    <Navbar />
    <div class="flex-1">
      <router-view v-slot="{ Component }">
        <transition name="page-fade" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </div>

    <!-- Floating Toast Notification -->
    <transition name="page-fade">
      <div
        v-if="cart.toast"
        class="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 z-50 flex items-center justify-between gap-3 bg-zinc-900/95 backdrop-blur-md text-white px-4 py-3 rounded-xl shadow-2xl border border-white/10 max-w-sm sm:ml-auto"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-2 h-2 rounded-full bg-violet-400 shrink-0"></span>
          <p class="text-xs font-semibold truncate">{{ cart.toast.message }}</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <router-link
            v-if="cart.toast.actionTo"
            :to="cart.toast.actionTo"
            @click="cart.dismissToast()"
            class="text-xs font-bold text-violet-300 hover:text-violet-200 whitespace-nowrap"
          >
            {{ cart.toast.actionLabel }} →
          </router-link>
          <button
            @click="cart.dismissToast()"
            class="text-zinc-300 hover:text-white p-1 rounded"
            :aria-label="locale.t('common.close')"
          >
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </transition>

    <footer class="border-t border-stone-200 bg-white/95 backdrop-blur-sm mt-12 sm:mt-16">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div class="grid grid-cols-2 md:grid-cols-12 gap-6 sm:gap-8 pb-8 border-b border-stone-100">
          <div class="col-span-2 md:col-span-5 space-y-3">
            <router-link to="/" :aria-label="locale.t('nav.logoAria')" class="inline-flex items-center">
              <img src="/logo.png" alt="E-gallery logo" loading="lazy" decoding="async" class="h-9 sm:h-10 w-auto object-contain" />
            </router-link>
            <p class="text-sm text-zinc-600 max-w-sm leading-relaxed">
              {{ locale.t('footer.tagline') }}
            </p>
          </div>

          <div class="col-span-1 md:col-span-2 space-y-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-zinc-600">{{ locale.t('footer.exploreTitle') }}</p>
            <ul class="space-y-2 text-sm text-zinc-700">
              <li><router-link to="/marketplace" class="hover:text-violet-700 transition">{{ locale.t('footer.browseMarketplace') }}</router-link></li>
              <li><router-link to="/commissions" class="hover:text-violet-700 transition">{{ locale.t('footer.hireCommission') }}</router-link></li>
              <li><router-link to="/artists" class="hover:text-violet-700 transition">{{ locale.t('footer.featuredArtists') }}</router-link></li>
            </ul>
          </div>

          <div class="col-span-1 md:col-span-2 space-y-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-zinc-600">{{ locale.t('footer.systemTitle') }}</p>
            <ul class="space-y-2 text-sm text-zinc-700">
              <li><router-link to="/cart" class="hover:text-violet-700 transition">{{ locale.t('footer.cartOrders') }}</router-link></li>
              <li><router-link to="/artist/studio" class="hover:text-violet-700 transition">{{ locale.t('footer.artistStudio') }}</router-link></li>
              <li><router-link to="/terms" class="hover:text-violet-700 transition">{{ locale.t('footer.terms') }}</router-link></li>
            </ul>
          </div>

          <div class="col-span-2 md:col-span-3 space-y-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-zinc-600">{{ locale.t('footer.trustTitle') }}</p>
            <ul class="space-y-2 text-xs text-zinc-600">
              <li>{{ locale.t('footer.trust1') }}</li>
              <li>{{ locale.t('footer.trust2') }}</li>
              <li>{{ locale.t('footer.trust3') }}</li>
            </ul>
          </div>
        </div>

        <div class="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3 text-xs text-zinc-600 text-center sm:text-left">
          <p>{{ locale.t('footer.copyright', { year: new Date().getFullYear() }) }}</p>
          <p>{{ locale.t('footer.supportNote') }}</p>
        </div>
      </div>
    </footer>
  </div>
</template>
