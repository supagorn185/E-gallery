<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import api from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';

const router = useRouter();
const auth = useAuthStore();
const locale = useLocaleStore();

const mode = ref('login'); // 'login' | 'forgot-request' | 'forgot-reset'
const email = ref('');
const password = ref('');
const errorMsg = ref('');
const successMsg = ref('');

const resetUsername = ref('');
const resetOtp = ref('');
const otpPreview = ref('');
const deliveryType = ref('screen');
const newPassword = ref('');
const confirmPassword = ref('');
const resetLoading = ref(false);

const handleSubmit = async () => {
  errorMsg.value = '';
  successMsg.value = '';
  try {
    await auth.login({ email: email.value, password: password.value });
    router.push('/');
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('auth.loginError');
  }
};

const openForgotMode = () => {
  errorMsg.value = '';
  successMsg.value = '';
  resetOtp.value = '';
  otpPreview.value = '';
  newPassword.value = '';
  confirmPassword.value = '';
  mode.value = 'forgot-request';
};

const backToLogin = () => {
  errorMsg.value = '';
  otpPreview.value = '';
  mode.value = 'login';
};

const requestOtp = async () => {
  errorMsg.value = '';
  successMsg.value = '';
  resetLoading.value = true;
  try {
    const { data } = await api.post('/auth/forgot-password', {
      email: email.value,
      username: resetUsername.value,
    });
    deliveryType.value = data.delivery || 'screen';
    otpPreview.value = data.otp_preview || '';
    if (data.otp_preview) {
      resetOtp.value = data.otp_preview;
    }
    successMsg.value = data.message || locale.t('auth.otpSentMsg');
    mode.value = 'forgot-reset';
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('auth.forgotError');
  } finally {
    resetLoading.value = false;
  }
};

const handleResetPassword = async () => {
  errorMsg.value = '';
  successMsg.value = '';
  if (newPassword.value !== confirmPassword.value) {
    errorMsg.value = locale.t('auth.resetPwMismatch');
    return;
  }
  resetLoading.value = true;
  try {
    const { data } = await api.post('/auth/reset-password', {
      email: email.value,
      otp: resetOtp.value,
      new_password: newPassword.value,
    });
    password.value = '';
    resetOtp.value = '';
    otpPreview.value = '';
    newPassword.value = '';
    confirmPassword.value = '';
    resetUsername.value = '';
    mode.value = 'login';
    successMsg.value = data.message || locale.t('auth.resetSuccessMsg');
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('auth.resetError');
  } finally {
    resetLoading.value = false;
  }
};
</script>

<template>
  <div class="min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-4rem)] flex items-center justify-center px-3.5 sm:px-4 py-8 sm:py-12">
    <div class="w-full max-w-md surface-panel p-5 sm:p-8 shadow-card">
      <div class="mb-6">
        <img src="/logo.png" alt="E-gallery" class="h-11 w-auto object-contain" />
        <h1 class="mt-4 text-2xl font-extrabold text-zinc-900">
          {{ mode === 'login' ? locale.t('auth.loginTitle') : locale.t('auth.forgotTitle') }}
        </h1>
        <p class="text-sm text-zinc-500 mt-1">
          {{ mode === 'login' ? locale.t('auth.loginSub') : locale.t('auth.forgotSub') }}
        </p>
      </div>

      <div v-if="successMsg" class="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
        {{ successMsg }}
      </div>
      <div v-if="errorMsg" class="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
        {{ errorMsg }}
      </div>

      <!-- Mode 1: Login Form -->
      <form v-if="mode === 'login'" @submit.prevent="handleSubmit" class="space-y-4">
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
          <div class="flex items-center justify-between mb-1.5">
            <label class="block text-xs font-bold text-zinc-700">{{ locale.t('auth.password') }}</label>
            <button
              type="button"
              @click="openForgotMode"
              class="text-xs font-bold text-violet-700 hover:underline"
            >
              {{ locale.t('auth.forgotLink') }}
            </button>
          </div>
          <input
            v-model="password"
            type="password"
            required
            placeholder="••••••••"
            class="field-input"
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

      <!-- Mode 2: Request OTP for Password Reset -->
      <form v-else-if="mode === 'forgot-request'" @submit.prevent="requestOtp" class="space-y-4">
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
          <label class="block text-xs font-bold text-zinc-700 mb-1.5">{{ locale.t('auth.usernameVerifyLabel') }}</label>
          <input
            v-model="resetUsername"
            type="text"
            required
            :placeholder="locale.t('auth.usernameVerifyPlaceholder')"
            class="field-input"
          />
          <p class="text-[11px] text-zinc-500 mt-1">{{ locale.t('auth.usernameVerifyHint') }}</p>
        </div>

        <button
          type="submit"
          :disabled="resetLoading"
          class="btn-primary w-full py-3"
        >
          {{ resetLoading ? locale.t('auth.requestingOtp') : locale.t('auth.requestOtpBtn') }}
        </button>

        <button
          type="button"
          @click="backToLogin"
          class="btn-secondary w-full py-2.5 text-xs"
        >
          {{ locale.t('auth.backToLogin') }}
        </button>
      </form>

      <!-- Mode 3: Enter OTP & Set New Password -->
      <form v-else @submit.prevent="handleResetPassword" class="space-y-4">
        <div
          v-if="otpPreview"
          class="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1"
        >
          <p class="font-bold">{{ locale.t('auth.otpPreviewTitle') }}</p>
          <p class="font-mono text-lg font-extrabold tracking-widest text-amber-800">{{ otpPreview }}</p>
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1.5">{{ locale.t('auth.otpCodeLabel') }}</label>
          <input
            v-model="resetOtp"
            type="text"
            inputmode="numeric"
            maxlength="6"
            required
            placeholder="6-digit OTP"
            class="field-input font-mono tracking-widest"
          />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1.5">{{ locale.t('auth.newPasswordLabel') }}</label>
          <input
            v-model="newPassword"
            type="password"
            minlength="6"
            required
            placeholder="••••••••"
            class="field-input"
          />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1.5">{{ locale.t('auth.confirmNewPasswordLabel') }}</label>
          <input
            v-model="confirmPassword"
            type="password"
            minlength="6"
            required
            placeholder="••••••••"
            class="field-input"
          />
        </div>

        <button
          type="submit"
          :disabled="resetLoading"
          class="btn-primary w-full py-3"
        >
          {{ resetLoading ? locale.t('auth.resettingPw') : locale.t('auth.resetPwBtn') }}
        </button>

        <div class="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            @click="mode = 'forgot-request'"
            class="text-xs font-bold text-violet-700 hover:underline"
          >
            {{ locale.t('auth.resendOtpLink') }}
          </button>
          <button
            type="button"
            @click="backToLogin"
            class="text-xs font-semibold text-zinc-500 hover:text-zinc-800"
          >
            {{ locale.t('auth.backToLogin') }}
          </button>
        </div>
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
