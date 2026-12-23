<script setup>
import { computed } from 'vue';
import { useLocaleStore } from '@/stores/locale';

const props = defineProps({
  step: {
    type: Number,
    default: 1,
  },
  completed: {
    type: Boolean,
    default: false,
  },
});

const locale = useLocaleStore();

const steps = computed(() => [
  { num: 1, label: locale.t('checkoutSteps.cart') },
  { num: 2, label: locale.t('checkoutSteps.method') },
  { num: 3, label: locale.t('checkoutSteps.paySlip') },
  { num: 4, label: locale.t('checkoutSteps.done'), isDoneNode: true },
]);

const isStepDone = (num) => {
  if (props.completed) return true;
  return num < props.step;
};

const isStepActive = (num) => {
  if (props.completed) return false;
  return num === props.step;
};
</script>

<template>
  <div class="surface-panel px-3 py-4 sm:px-8 sm:py-5">
    <div class="flex items-start justify-between max-w-3xl mx-auto">
      <template v-for="(s, idx) in steps" :key="s.num">
        <!-- Step Circle + Label -->
        <div class="flex flex-col items-center text-center min-w-[60px] sm:min-w-[100px] shrink-0">
          <div
            class="w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-xs sm:text-sm font-extrabold transition-colors"
            :class="
              isStepDone(s.num)
                ? 'bg-emerald-500 text-white shadow-sm'
                : isStepActive(s.num)
                ? 'bg-violet-700 text-white shadow-sm ring-4 ring-violet-100'
                : 'bg-slate-200 text-zinc-600'
            "
          >
            <svg
              v-if="isStepDone(s.num) || s.isDoneNode"
              class="w-4 h-4 sm:w-5 sm:h-5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              stroke-width="2.6"
            >
              <path stroke-linecap="round" stroke-linejoin="round" d="m4.5 12.75 6 6 9-13.5" />
            </svg>
            <span v-else>{{ s.num }}</span>
          </div>

          <span
            class="mt-2 text-[10px] sm:text-xs leading-tight break-words max-w-[74px] sm:max-w-[120px]"
            :class="
              isStepDone(s.num)
                ? 'text-emerald-700 font-bold'
                : isStepActive(s.num)
                ? 'text-zinc-900 font-extrabold'
                : 'text-zinc-500 font-semibold'
            "
          >
            {{ s.label }}
          </span>
        </div>

        <!-- Connector Line -->
        <div
          v-if="idx < steps.length - 1"
          class="flex-1 h-0.5 mt-4 sm:mt-5 mx-1 sm:mx-3 rounded-full transition-colors"
          :class="isStepDone(s.num) ? 'bg-violet-600' : 'bg-slate-200'"
        ></div>
      </template>
    </div>
  </div>
</template>
