<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import api from '@/api/client';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import ArtworkCard from '@/components/ArtworkCard.vue';
import PasswordInput from '@/components/PasswordInput.vue';
import { formatCompactCount } from '@/data/mockShowcase';

const auth = useAuthStore();
const locale = useLocaleStore();
const isEditing = ref(false);
const showPasswordForm = ref(false);
const publicData = ref(null);

const displayName = ref(auth.user?.display_name || '');
const bio = ref(auth.user?.bio || '');
const avatarFile = ref(null);
const previewUrl = ref('');
const message = ref('');
const errorMsg = ref('');
const saving = ref(false);

const pwdForm = reactive({
  current_password: '',
  new_password: '',
  confirm_password: '',
});
const pwdMsg = ref('');
const pwdErr = ref('');
const changingPwd = ref(false);

const currentAvatar = computed(() => previewUrl.value || auth.user?.avatar_url || '');
const isVerified = computed(() => Boolean(auth.user?.is_verified || auth.role === 'admin'));

const loadProfileData = async () => {
  const me = await auth.fetchMe();
  if (me) {
    displayName.value = me.display_name || '';
    bio.value = me.bio || '';
    try {
      const { data } = await api.get(`/auth/users/${me.id}`);
      publicData.value = data.data;
    } catch {
      publicData.value = null;
    }
  }
};

onMounted(loadProfileData);

const openEdit = () => {
  message.value = '';
  errorMsg.value = '';
  displayName.value = auth.user?.display_name || '';
  bio.value = auth.user?.bio || '';
  isEditing.value = true;
};

const cancelEdit = () => {
  isEditing.value = false;
  avatarFile.value = null;
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = '';
  }
};

const onFileChange = (e) => {
  const file = e.target.files?.[0] || null;
  avatarFile.value = file;
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value);
    previewUrl.value = '';
  }
  if (file) {
    previewUrl.value = URL.createObjectURL(file);
  }
};

const handleSave = async () => {
  saving.value = true;
  message.value = '';
  errorMsg.value = '';
  try {
    const fd = new FormData();
    fd.append('display_name', displayName.value);
    fd.append('bio', bio.value);
    if (avatarFile.value) fd.append('avatar', avatarFile.value);

    const { data } = await api.put('/auth/profile', fd);
    auth.user = data.data;
    localStorage.setItem('egallery_user', JSON.stringify(data.data));
    message.value = locale.t('profile.savedSuccess');
    isEditing.value = false;
    avatarFile.value = null;
    if (previewUrl.value) {
      URL.revokeObjectURL(previewUrl.value);
      previewUrl.value = '';
    }
    await loadProfileData();
  } catch (err) {
    errorMsg.value = err.response?.data?.message || locale.t('profile.saveError');
  } finally {
    saving.value = false;
  }
};

const handleChangePassword = async () => {
  pwdMsg.value = '';
  pwdErr.value = '';
  if (pwdForm.new_password !== pwdForm.confirm_password) {
    pwdErr.value = locale.t('profile.pwMismatch');
    return;
  }
  changingPwd.value = true;
  try {
    await api.put('/auth/change-password', {
      current_password: pwdForm.current_password,
      new_password: pwdForm.new_password,
    });
    pwdMsg.value = locale.t('profile.pwSuccess');
    pwdForm.current_password = '';
    pwdForm.new_password = '';
    pwdForm.confirm_password = '';
  } catch (err) {
    pwdErr.value = err.response?.data?.message || locale.t('profile.pwError');
  } finally {
    changingPwd.value = false;
  }
};
</script>

<template>
  <main class="max-w-5xl mx-auto px-3.5 sm:px-6 py-6 sm:py-10 space-y-6">
    <!-- Profile Overview Card -->
    <section class="surface-panel p-4 sm:p-8 shadow-card space-y-5">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6">
        <div class="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0">
          <div class="relative shrink-0">
            <img
              v-if="currentAvatar"
              :src="currentAvatar"
              loading="lazy"
              decoding="async"
              class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-stone-200"
              :alt="locale.t('card.avatarAlt', { name: auth.user?.display_name || 'User' })"
            />
            <div
              v-else
              class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-zinc-900 text-white text-xl sm:text-2xl font-extrabold flex items-center justify-center"
            >
              {{ (auth.user?.display_name || 'U').charAt(0) }}
            </div>
            <span
              v-if="isVerified"
              class="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white flex items-center justify-center shadow"
              :title="locale.t('common.verifiedTooltip')"
            >
              <svg class="w-5 h-5" :class="auth.role === 'admin' ? 'text-amber-500' : 'text-sky-500'" viewBox="0 0 20 20" fill="currentColor">
                <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
              </svg>
            </span>
          </div>

          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900 break-words">{{ auth.user?.display_name }}</h1>
              <span
                v-if="isVerified"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold"
                :class="auth.role === 'admin' ? 'bg-amber-50 text-amber-700 border border-amber-300' : 'bg-sky-50 text-sky-700 border border-sky-200'"
              >
                <svg class="w-3.5 h-3.5" viewBox="0 0 20 20" fill="currentColor">
                  <path fill-rule="evenodd" d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z" clip-rule="evenodd" />
                </svg>
                {{ auth.role === 'admin' ? locale.t('profile.verifiedAdmin') : locale.t('profile.verifiedCelebrity') }}
              </span>
              <span class="text-[11px] px-2 py-0.5 rounded-md bg-stone-100 text-zinc-600 uppercase font-bold">
                {{ auth.role }}
              </span>
            </div>
            <p class="text-xs text-zinc-500 break-all">@{{ auth.user?.username }} · {{ auth.user?.email }}</p>
            <p class="text-sm text-zinc-600 max-w-2xl leading-relaxed pt-1">
              {{ auth.user?.bio || locale.t('profile.noBio') }}
            </p>
          </div>
        </div>

        <div class="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full md:w-auto">
          <button
            v-if="!isEditing"
            @click="openEdit"
            class="btn-primary text-xs px-4 py-2.5 w-full sm:w-auto"
          >
            {{ locale.t('profile.editProfileBtn') }}
          </button>
          <button
            v-else
            @click="cancelEdit"
            class="btn-secondary text-xs px-4 py-2.5 w-full sm:w-auto"
          >
            {{ locale.t('profile.cancelEditBtn') }}
          </button>
          <button
            @click="showPasswordForm = !showPasswordForm"
            class="btn-secondary text-xs px-4 py-2.5 w-full sm:w-auto"
          >
            {{ showPasswordForm ? locale.t('profile.hidePwBtn') : locale.t('profile.showPwBtn') }}
          </button>
        </div>
      </div>

      <div v-if="message" class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
        {{ message }}
      </div>
      <div v-if="errorMsg" class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
        {{ errorMsg }}
      </div>

      <!-- Edit Profile Form (shown when Edit clicked) -->
      <form v-if="isEditing" @submit.prevent="handleSave" class="pt-5 border-t border-stone-100 space-y-4">
        <h2 class="text-base font-extrabold text-zinc-900">{{ locale.t('profile.editProfileTitle') }}</h2>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('profile.changeAvatar') }}</label>
          <input
            type="file"
            accept="image/png,image/jpeg"
            @change="onFileChange"
            class="block w-full text-xs text-zinc-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-stone-200 file:bg-white file:text-zinc-700 file:font-semibold hover:file:bg-stone-50"
          />
          <p v-if="previewUrl" class="text-[11px] text-violet-700 font-medium mt-1">
            {{ locale.t('profile.previewHint') }}
          </p>
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('profile.displayNameLabel') }}</label>
          <input v-model="displayName" type="text" required class="field-input" />
        </div>

        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('profile.bioLabel') }}</label>
          <textarea v-model="bio" rows="3" class="field-input"></textarea>
        </div>

        <div class="flex items-center gap-2.5">
          <button type="submit" :disabled="saving" class="btn-primary px-6 py-2.5">
            {{ saving ? locale.t('profile.savingBtn') : locale.t('profile.saveProfileBtn') }}
          </button>
          <button type="button" @click="cancelEdit" class="btn-secondary px-5 py-2.5">
            {{ locale.t('profile.cancelEditBtn') }}
          </button>
        </div>
      </form>
    </section>

    <!-- Change Password Card (toggled) -->
    <section v-if="showPasswordForm" class="surface-panel p-6 sm:p-8 space-y-4">
      <h2 class="text-base font-extrabold text-zinc-900 pb-3 border-b border-stone-100">{{ locale.t('profile.changePwTitle') }}</h2>

      <div v-if="pwdMsg" class="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
        {{ pwdMsg }}
      </div>
      <div v-if="pwdErr" class="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
        {{ pwdErr }}
      </div>

      <form @submit.prevent="handleChangePassword" class="space-y-3.5">
        <div>
          <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('profile.currentPw') }}</label>
          <PasswordInput v-model="pwdForm.current_password" required />
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('profile.newPw') }}</label>
            <PasswordInput v-model="pwdForm.new_password" minlength="6" required />
          </div>
          <div>
            <label class="block text-xs font-bold text-zinc-700 mb-1">{{ locale.t('profile.confirmPw') }}</label>
            <PasswordInput v-model="pwdForm.confirm_password" minlength="6" required />
          </div>
        </div>
        <button type="submit" :disabled="changingPwd" class="btn-primary px-6 py-2.5">
          {{ changingPwd ? locale.t('profile.updatingPwBtn') : locale.t('profile.updatePwBtn') }}
        </button>
      </form>
    </section>

    <!-- Artist Portfolio Preview on Own Profile -->
    <section v-if="auth.role === 'artist' && publicData" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
          <h2 class="text-lg font-extrabold text-zinc-900">{{ locale.t('profile.myPortfolio', { count: publicData.artworks?.length || 0 }) }}</h2>
          <span>· {{ locale.t('profile.soldTimes', { count: formatCompactCount(publicData.total_sales || 0) }) }}</span>
          <span>· {{ locale.t('profile.queueSlots', { active: publicData.available_slots, max: publicData.max_queue }) }}</span>
        </div>
        <router-link to="/artist/studio" class="btn-secondary text-xs">{{ locale.t('profile.manageStudio') }}</router-link>
      </div>

      <div v-if="!publicData.artworks?.length" class="surface-panel p-10 text-center text-sm text-zinc-500">
        {{ locale.t('profile.noArtworks') }}
      </div>
      <div v-else class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <ArtworkCard v-for="art in publicData.artworks" :key="art.id" :artwork="art" />
      </div>
    </section>
  </main>
</template>
