import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import api from '@/api/client';

export const useAuthStore = defineStore('auth', () => {
  const token = ref(localStorage.getItem('egallery_token') || '');
  const user = ref(JSON.parse(localStorage.getItem('egallery_user') || 'null'));
  const loading = ref(false);

  const isAuthenticated = computed(() => Boolean(token.value && user.value));
  const role = computed(() => user.value?.role || 'guest');

  const setSession = (newToken, newUser) => {
    token.value = newToken;
    user.value = newUser;
    localStorage.setItem('egallery_token', newToken);
    localStorage.setItem('egallery_user', JSON.stringify(newUser));
  };

  const clearSession = () => {
    token.value = '';
    user.value = null;
    localStorage.removeItem('egallery_token');
    localStorage.removeItem('egallery_user');
  };

  const register = async (payload) => {
    loading.value = true;
    try {
      const { data } = await api.post('/auth/register', payload);
      setSession(data.data.token, data.data.user);
      return data;
    } finally {
      loading.value = false;
    }
  };

  const login = async (payload) => {
    loading.value = true;
    try {
      const { data } = await api.post('/auth/login', payload);
      setSession(data.data.token, data.data.user);
      return data;
    } finally {
      loading.value = false;
    }
  };

  const fetchMe = async () => {
    if (!token.value) return null;
    try {
      const { data } = await api.get('/auth/me');
      user.value = data.data;
      localStorage.setItem('egallery_user', JSON.stringify(data.data));
      return data.data;
    } catch {
      clearSession();
      return null;
    }
  };

  const logout = () => {
    clearSession();
  };

  return {
    token,
    user,
    loading,
    isAuthenticated,
    role,
    register,
    login,
    fetchMe,
    logout,
  };
});
