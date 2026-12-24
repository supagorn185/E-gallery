<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import PasswordInput from '@/components/PasswordInput.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const locale = useLocaleStore();

const email = ref('');
const password = ref('');
const errorMsg = ref('');

const handleSubmit = async () => {
  errorMsg.value = '';
  try {
    await auth.login({ email: email.value, password: password.value });
    const rawRedirect = String(route.query.redirect || '');
    const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/';
    router.push(safeRedirect);
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('auth.loginError');
  }
};
</script>

<template>
  <div class="min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] flex items-center justify-center px-3.5 sm:px-4 py-8 sm:py-12">
    <div class="w-full max-w-md surface-panel p-5 sm:p-8 shadow-card">
      <div class="mb-6">
        <img src="/logo.png" alt="E-gallery" class="h-11 w-auto object-contain" />
        <h1 class="mt-4 text-2xl font-extrabold text-zinc-900">{{ locale.t('auth.loginTitle') }}</h1>
        <p class="text-sm text-zinc-500 mt-1">{{ locale.t('auth.loginSub') }}</p>
      </div>

      <div v-if="errorMsg" class="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
        {{ errorMsg }}
      </div>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1.5">{{ locale.t('auth.email') }}</label>
          <input
            v-model="email"
            type="email"
            required
            placeholder="name@example.com"
            class="field-input"
          />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1.5">{{ locale.t('auth.password') }}</label>
          <PasswordInput
            v-model="password"
            required
            placeholder="••••••••"
          />
        </div>

        <button
          type="submit"
          :disabled="auth.loading"
          class="btn-primary w-full py-3"
        >
          {{ auth.loading ? locale.t('auth.loggingIn') : locale.t('auth.loginBtn') }}
        </button>
      </form>

      <p class="mt-6 pt-5 border-t border-stone-100 text-center text-xs text-zinc-500">
        {{ locale.t('auth.noAccount') }}
        <router-link to="/register" class="font-bold text-violet-700 hover:underline">
          {{ locale.t('auth.registerLink') }}
        </router-link>
      </p>
    </div>
  </div>
</template>
