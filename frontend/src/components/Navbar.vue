<script setup>
import { ref, computed, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { onClickOutside } from '@vueuse/core';
import { useAuthStore } from '@/stores/auth';
import { useCartStore } from '@/stores/cart';
import { useLocaleStore } from '@/stores/locale';

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const cart = useCartStore();
const locale = useLocaleStore();

const searchQuery = ref('');
const menuOpen = ref(false);
const mobileOpen = ref(false);
const dropdownRef = ref(null);

onClickOutside(dropdownRef, () => {
  menuOpen.value = false;
});

watch(
  () => route.fullPath,
  () => {
    mobileOpen.value = false;
    menuOpen.value = false;
  }
);

const handleSearch = () => {
  mobileOpen.value = false;
  router.push({
    name: 'marketplace',
    query: searchQuery.value.trim() ? { search: searchQuery.value.trim() } : {},
  });
};

const handleLogout = () => {
  auth.logout();
  menuOpen.value = false;
  mobileOpen.value = false;
  router.push({ name: 'home' });
};

const navLinks = computed(() => [
  { label: locale.t('nav.home'), to: '/' },
  { label: locale.t('nav.marketplace'), to: '/marketplace' },
  { label: locale.t('nav.commissions'), to: '/commissions' },
  { label: locale.t('nav.artists'), to: '/artists' },
  { label: locale.t('nav.terms'), to: '/terms' },
]);
</script>

<template>
  <header class="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-stone-200">
    <div class="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
      <div class="flex items-center gap-4 lg:gap-6 min-w-0">
        <router-link to="/" class="flex items-center shrink-0 group">
          <img
            src="/logo.png"
            alt="E-gallery"
            class="h-8 sm:h-10 w-auto object-contain transition group-hover:opacity-90"
          />
        </router-link>

        <nav class="hidden lg:flex items-center gap-1">
          <router-link
            v-for="item in navLinks"
            :key="item.label"
            :to="item.to"
            class="px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
            :class="
              route.path === item.to
                ? 'bg-stone-100 text-zinc-900 font-semibold'
                : 'text-zinc-600 hover:text-zinc-900 hover:bg-stone-50'
            "
          >
            {{ item.label }}
          </router-link>
        </nav>
      </div>

      <form @submit.prevent="handleSearch" class="hidden md:flex items-center flex-1 max-w-xs relative">
        <svg class="w-4 h-4 text-zinc-400 absolute left-3 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8">
          <path stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.05 6.05a7.5 7.5 0 0 0 10.6 10.6Z" />
        </svg>
        <input
          v-model="searchQuery"
          type="text"
          :placeholder="locale.t('nav.searchPlaceholder')"
          class="w-full pl-9 pr-3.5 py-2 text-sm bg-stone-100 border border-transparent focus:border-violet-600 focus:bg-white rounded-lg outline-none transition"
        />
      </form>

      <div class="flex items-center gap-2">
        <!-- Language Toggle (TH / EN) -->
        <div
          class="hidden sm:inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-[11px] font-bold"
          :title="locale.t('nav.languageLabel')"
        >
          <button
            type="button"
            @click="locale.setLang('th')"
            class="px-2 py-1 rounded-md transition"
            :class="locale.lang === 'th' ? 'bg-white text-violet-700 shadow-sm' : 'text-zinc-500 hover:text-zinc-900'"
          >
            TH
          </button>
          <button
            type="button"
            @click="locale.setLang('en')"
            class="px-2 py-1 rounded-md transition"
            :class="locale.lang === 'en' ? 'bg-white text-violet-700 shadow-sm' : 'text-zinc-500 hover:text-zinc-900'"
          >
            EN
          </button>
        </div>

        <router-link
          to="/cart"
          class="relative p-2 rounded-lg text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 transition"
          :title="locale.t('nav.cartAria')"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
            <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
          </svg>
          <span
            v-if="cart.count > 0"
            class="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-700 text-white text-[10px] font-bold flex items-center justify-center"
          >
            {{ cart.count }}
          </span>
        </router-link>

        <template v-if="auth.isAuthenticated">
          <div ref="dropdownRef" class="relative">
            <button
              @click="menuOpen = !menuOpen"
              class="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 transition"
            >
              <img
                v-if="auth.user?.avatar_url"
                :src="auth.user.avatar_url"
                class="w-7 h-7 rounded-md object-cover"
                alt="avatar"
              />
              <div
                v-else
                class="w-7 h-7 rounded-md bg-violet-700 text-white text-xs font-bold flex items-center justify-center"
              >
                {{ (auth.user?.display_name || 'U').charAt(0).toUpperCase() }}
              </div>
              <span class="hidden sm:inline text-xs font-semibold text-zinc-800 max-w-[100px] truncate">
                {{ auth.user?.display_name }}
              </span>
              <svg
                v-if="auth.user?.is_verified || auth.role === 'admin'"
                class="w-3.5 h-3.5 shrink-0"
                :class="auth.role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                viewBox="0 0 20 20"
                fill="currentColor"
                :title="locale.t('common.verifiedTooltip')"
              >
                <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
              </svg>
              <span
                class="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded uppercase font-bold"
                :class="auth.role === 'admin' ? 'bg-amber-50 text-amber-700 border border-amber-300' : 'bg-stone-100 text-zinc-600'"
              >
                {{ auth.role }}
              </span>
              <svg class="w-3.5 h-3.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
              </svg>
            </button>

            <div
              v-if="menuOpen"
              class="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-card border border-stone-200 py-1.5 z-50"
            >
              <div class="px-3.5 py-2 border-b border-stone-100">
                <div class="flex items-center gap-1">
                  <p class="text-xs font-semibold text-zinc-900 truncate">{{ auth.user?.display_name }}</p>
                  <svg
                    v-if="auth.user?.is_verified || auth.role === 'admin'"
                    class="w-3.5 h-3.5 shrink-0"
                    :class="auth.role === 'admin' ? 'text-amber-500' : 'text-sky-600'"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                  </svg>
                </div>
                <p class="text-[11px] text-zinc-500 truncate">{{ auth.user?.email }}</p>
              </div>
              <router-link to="/profile" @click="menuOpen = false" class="block px-3.5 py-2 text-sm text-zinc-700 hover:bg-stone-50">
                {{ locale.t('nav.profile') }}
              </router-link>
              <router-link to="/orders" @click="menuOpen = false" class="block px-3.5 py-2 text-sm text-zinc-700 hover:bg-stone-50">
                {{ locale.t('nav.orders') }}
              </router-link>
              <router-link to="/commissions" @click="menuOpen = false" class="block px-3.5 py-2 text-sm text-zinc-700 hover:bg-stone-50">
                {{ locale.t('nav.commissions') }}
              </router-link>
              <router-link
                v-if="auth.role === 'artist' || auth.role === 'admin'"
                to="/artist/studio"
                @click="menuOpen = false"
                class="block px-3.5 py-2 text-sm text-violet-700 font-semibold hover:bg-violet-50/70"
              >
                {{ locale.t('nav.studio') }}
              </router-link>
              <router-link
                v-if="auth.role === 'admin'"
                to="/admin"
                @click="menuOpen = false"
                class="block px-3.5 py-2 text-sm text-zinc-900 font-semibold hover:bg-stone-50"
              >
                {{ locale.t('nav.admin') }}
              </router-link>
              <button
                @click="handleLogout"
                class="w-full text-left px-3.5 py-2 text-sm text-rose-600 hover:bg-rose-50 mt-1 border-t border-stone-100"
              >
                {{ locale.t('nav.logout') }}
              </button>
            </div>
          </div>
        </template>

        <template v-else>
          <router-link to="/login" class="hidden sm:inline-flex px-3.5 py-1.5 rounded-lg text-sm font-semibold text-zinc-700 hover:bg-stone-100 transition">
            {{ locale.t('nav.login') }}
          </router-link>
          <router-link to="/register" class="hidden sm:inline-flex px-4 py-1.5 rounded-lg text-sm font-semibold text-white bg-violet-700 hover:bg-violet-800 transition">
            {{ locale.t('nav.register') }}
          </router-link>
        </template>

        <button
          @click="mobileOpen = !mobileOpen"
          class="lg:hidden p-2 rounded-lg text-zinc-700 hover:bg-stone-100"
          aria-label="Menu"
        >
          <svg v-if="!mobileOpen" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
          </svg>
          <svg v-else class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Mobile Drawer -->
    <div v-if="mobileOpen" class="lg:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-3 max-h-[calc(100vh-3.5rem)] overflow-y-auto shadow-lg">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-zinc-500">{{ locale.t('nav.languageLabel') }}</span>
        <div class="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs font-bold">
          <button
            type="button"
            @click="locale.setLang('th')"
            class="px-2.5 py-1 rounded-md transition"
            :class="locale.lang === 'th' ? 'bg-white text-violet-700 shadow-sm' : 'text-zinc-500'"
          >
            ไทย (TH)
          </button>
          <button
            type="button"
            @click="locale.setLang('en')"
            class="px-2.5 py-1 rounded-md transition"
            :class="locale.lang === 'en' ? 'bg-white text-violet-700 shadow-sm' : 'text-zinc-500'"
          >
            English (EN)
          </button>
        </div>
      </div>
      <form @submit.prevent="handleSearch" class="flex items-center gap-2 md:hidden">
        <input
          v-model="searchQuery"
          type="text"
          :placeholder="locale.t('nav.searchPlaceholder')"
          class="field-input flex-1 py-2"
        />
        <button type="submit" class="btn-secondary px-3 py-2 shrink-0" :aria-label="locale.t('marketplace.searchBtn')">
          <svg class="w-4 h-4 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="m21 21-4.35-4.35m0 0A7.5 7.5 0 1 0 6.05 6.05a7.5 7.5 0 0 0 10.6 10.6Z" />
          </svg>
        </button>
      </form>
      <nav class="flex flex-col gap-1">
        <router-link
          v-for="item in navLinks"
          :key="item.to"
          :to="item.to"
          @click="mobileOpen = false"
          class="px-3 py-2.5 rounded-lg text-sm font-medium"
          :class="route.path === item.to ? 'bg-stone-100 text-zinc-900 font-semibold' : 'text-zinc-600'"
        >
          {{ item.label }}
        </router-link>
        <template v-if="auth.isAuthenticated">
          <div class="my-1 border-t border-stone-100"></div>
          <router-link
            to="/profile"
            @click="mobileOpen = false"
            class="px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-stone-50"
          >
            {{ locale.t('nav.profile') }}
          </router-link>
          <router-link
            to="/orders"
            @click="mobileOpen = false"
            class="px-3 py-2.5 rounded-lg text-sm font-medium text-zinc-700 hover:bg-stone-50"
          >
            {{ locale.t('nav.orders') }}
          </router-link>
          <router-link
            v-if="auth.role === 'artist' || auth.role === 'admin'"
            to="/artist/studio"
            @click="mobileOpen = false"
            class="px-3 py-2.5 rounded-lg text-sm font-semibold text-violet-700 hover:bg-violet-50/70"
          >
            {{ locale.t('nav.studio') }}
          </router-link>
          <router-link
            v-if="auth.role === 'admin'"
            to="/admin"
            @click="mobileOpen = false"
            class="px-3 py-2.5 rounded-lg text-sm font-semibold text-zinc-900 hover:bg-stone-50"
          >
            {{ locale.t('nav.admin') }}
          </router-link>
          <button
            @click="handleLogout"
            class="text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-rose-600 hover:bg-rose-50"
          >
            {{ locale.t('nav.logout') }}
          </button>
        </template>
      </nav>
      <div v-if="!auth.isAuthenticated" class="grid grid-cols-2 gap-2 pt-2 border-t border-stone-100 sm:hidden">
        <router-link to="/login" @click="mobileOpen = false" class="btn-secondary text-center">{{ locale.t('nav.login') }}</router-link>
        <router-link to="/register" @click="mobileOpen = false" class="btn-primary text-center">{{ locale.t('nav.register') }}</router-link>
      </div>
    </div>
  </header>
</template>
