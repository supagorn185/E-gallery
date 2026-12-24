<script setup>
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import PasswordInput from '@/components/PasswordInput.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const locale = useLocaleStore();

const form = reactive({
  username: '',
  display_name: '',
  email: '',
  password: '',
  role: 'customer',
});

const errorMsg = ref('');

const handleSubmit = async () => {
  errorMsg.value = '';
  try {
    await auth.register(form);
    const rawRedirect = String(route.query.redirect || '');
    const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/';
    router.push(safeRedirect);
  } catch (err) {
    errorMsg.value =
      err.response?.data?.errors?.[0]?.msg ||
      err.response?.data?.message ||
      locale.t('auth.registerError');
  }
};
</script>

<template>
  <div class="min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] flex items-center justify-center px-3.5 sm:px-4 py-8 sm:py-12">
    <div class="w-full max-w-md surface-panel p-5 sm:p-8 shadow-card">
      <div class="mb-6">
        <h1 class="text-2xl font-extrabold text-zinc-900">{{ locale.t('auth.registerTitle') }}</h1>
        <p class="text-sm text-zinc-500 mt-1">{{ locale.t('auth.registerSub') }}</p>
      </div>

      <div v-if="errorMsg" class="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
        {{ errorMsg }}
      </div>

      <form @submit.prevent="handleSubmit" class="space-y-4">
        <div class="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            @click="form.role = 'customer'"
            class="p-3 rounded-lg border text-left transition"
            :class="
              form.role === 'customer'
                ? 'border-violet-600 bg-violet-50/70 text-violet-900'
                : 'border-stone-200 text-zinc-600 hover:bg-stone-50'
            "
          >
            <p class="text-xs font-extrabold">{{ locale.t('auth.customerCardTitle') }}</p>
            <p class="text-[11px] opacity-80">{{ locale.t('auth.customerCardSub') }}</p>
          </button>
          <button
            type="button"
            @click="form.role = 'artist'"
            class="p-3 rounded-lg border text-left transition"
            :class="
              form.role === 'artist'
                ? 'border-violet-600 bg-violet-50/70 text-violet-900'
                : 'border-stone-200 text-zinc-600 hover:bg-stone-50'
            "
          >
            <p class="text-xs font-extrabold">{{ locale.t('auth.artistCardTitle') }}</p>
            <p class="text-[11px] opacity-80">{{ locale.t('auth.artistCardSub') }}</p>
          </button>
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('auth.username') }}</label>
          <input v-model="form.username" type="text" required placeholder="mikoto_art" class="field-input" />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('auth.displayName') }}</label>
          <input v-model="form.display_name" type="text" required placeholder="Mikoto Art" class="field-input" />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('auth.email') }}</label>
          <input v-model="form.email" type="email" required placeholder="name@example.com" class="field-input" />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('auth.passwordMin') }}</label>
          <PasswordInput v-model="form.password" minlength="6" required placeholder="••••••••" />
        </div>

        <button type="submit" :disabled="auth.loading" class="btn-primary w-full py-3">
          {{ auth.loading ? locale.t('auth.registering') : locale.t('auth.registerBtn') }}
        </button>
      </form>

      <p class="mt-6 pt-5 border-t border-stone-100 text-center text-xs text-zinc-500">
        {{ locale.t('auth.hasAccount') }}
        <router-link to="/login" class="font-bold text-violet-700 hover:underline">
          {{ locale.t('auth.loginLink') }}
        </router-link>
      </p>
    </div>
  </div>
</template>
