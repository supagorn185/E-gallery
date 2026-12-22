<script setup>
import { ref, onMounted } from 'vue';
import api from '@/api/client';
import { useLocaleStore } from '@/stores/locale';

const locale = useLocaleStore();
const feePercent = ref(5);
const terms = ref('');

onMounted(async () => {
  try {
    const { data } = await api.get('/settings/public');
    feePercent.value = Math.round(Number(data.data.fee_rate ?? 0.05) * 100);
    terms.value = data.data.terms_of_service || '';
  } catch {
    terms.value = '';
  }
});
</script>

<template>
  <main class="max-w-3xl mx-auto px-3.5 sm:px-6 py-6 sm:py-10">
    <div class="surface-panel p-4 sm:p-8 space-y-5 shadow-card">
      <div class="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
        <h1 class="text-xl sm:text-2xl font-extrabold text-zinc-900">{{ locale.t('terms.title') }}</h1>
        <span class="px-3 py-1 rounded-md bg-violet-50 border border-violet-200 text-violet-800 text-xs font-bold">
          {{ locale.t('terms.feeBadge', { percent: feePercent }) }}
        </span>
      </div>
      <div class="whitespace-pre-line text-sm text-zinc-700 leading-relaxed bg-[#FAF9F7] p-5 rounded-xl border border-stone-200/80">
        {{ terms || locale.t('terms.fallbackText') }}
      </div>
    </div>
  </main>
</template>
