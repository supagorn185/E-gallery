import { defineStore } from 'pinia';
import { ref, watchEffect } from 'vue';
import { messages } from '@/i18n/messages';

const STORAGE_KEY = 'egallery_lang';

const getNestedValue = (obj, path) => {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
};

export const useLocaleStore = defineStore('locale', () => {
  const saved = localStorage.getItem(STORAGE_KEY);
  const lang = ref(saved === 'en' ? 'en' : 'th');

  const setLang = (next) => {
    lang.value = next === 'en' ? 'en' : 'th';
    localStorage.setItem(STORAGE_KEY, lang.value);
  };

  const toggleLang = () => {
    setLang(lang.value === 'th' ? 'en' : 'th');
  };

  const t = (key, params = {}) => {
    const raw =
      getNestedValue(messages[lang.value], key) ??
      getNestedValue(messages.th, key) ??
      key;

    if (typeof raw !== 'string') return raw;

    return Object.entries(params).reduce(
      (str, [paramKey, paramVal]) => str.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramVal)),
      raw
    );
  };

  const catName = (cat) => {
    if (!cat) return '';
    if (lang.value === 'en') return cat.name_en || cat.en || cat.name || '';
    return cat.name || cat.name_en || cat.en || '';
  };

  watchEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang.value;
      document.title = t('meta.title');
    }
  });

  return {
    lang,
    setLang,
    toggleLang,
    t,
    catName,
  };
});
