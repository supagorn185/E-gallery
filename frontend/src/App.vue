<script setup>
import { onMounted } from 'vue';
import Navbar from '@/components/Navbar.vue';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';

const auth = useAuthStore();
const locale = useLocaleStore();

onMounted(() => {
  if (auth.token) {
    auth.fetchMe();
  }
});
</script>

<template>
  <div class="min-h-screen flex flex-col bg-[#FAF9F7] text-zinc-900 overflow-x-hidden">
    <Navbar />
    <div class="flex-1">
      <router-view />
    </div>

    <footer class="border-t border-stone-200 bg-white mt-16">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div class="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-stone-100">
          <div class="md:col-span-5 space-y-3">
            <router-link to="/" class="inline-flex items-center">
              <img src="/logo.png" alt="E-gallery" class="h-10 w-auto object-contain" />
            </router-link>
            <p class="text-sm text-zinc-600 max-w-sm leading-relaxed">
              {{ locale.t('footer.tagline') }}
            </p>
          </div>

          <div class="md:col-span-2 space-y-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-zinc-400">{{ locale.t('footer.exploreTitle') }}</p>
            <ul class="space-y-2 text-sm text-zinc-600">
              <li><router-link to="/marketplace" class="hover:text-violet-700 transition">{{ locale.t('footer.browseMarketplace') }}</router-link></li>
              <li><router-link to="/commissions" class="hover:text-violet-700 transition">{{ locale.t('footer.hireCommission') }}</router-link></li>
              <li><router-link to="/artists" class="hover:text-violet-700 transition">{{ locale.t('footer.featuredArtists') }}</router-link></li>
            </ul>
          </div>

          <div class="md:col-span-2 space-y-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-zinc-400">{{ locale.t('footer.systemTitle') }}</p>
            <ul class="space-y-2 text-sm text-zinc-600">
              <li><router-link to="/cart" class="hover:text-violet-700 transition">{{ locale.t('footer.cartOrders') }}</router-link></li>
              <li><router-link to="/artist/studio" class="hover:text-violet-700 transition">{{ locale.t('footer.artistStudio') }}</router-link></li>
              <li><router-link to="/terms" class="hover:text-violet-700 transition">{{ locale.t('footer.terms') }}</router-link></li>
            </ul>
          </div>

          <div class="md:col-span-3 space-y-2.5">
            <p class="text-xs font-bold uppercase tracking-wider text-zinc-400">{{ locale.t('footer.trustTitle') }}</p>
            <ul class="space-y-2 text-xs text-zinc-500">
              <li>{{ locale.t('footer.trust1') }}</li>
              <li>{{ locale.t('footer.trust2') }}</li>
              <li>{{ locale.t('footer.trust3') }}</li>
            </ul>
          </div>
        </div>

        <div class="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <p>{{ locale.t('footer.copyright', { year: new Date().getFullYear() }) }}</p>
          <p>{{ locale.t('footer.supportNote') }}</p>
        </div>
      </div>
    </footer>
  </div>
</template>
