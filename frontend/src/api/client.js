import axios from 'axios';

const envBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const baseURL = envBase ? `${envBase}/api` : '/api';

const api = axios.create({
  baseURL,
  timeout: 45000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('egallery_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const prefixUploadUrls = (val) => {
  if (!envBase || val == null) return val;
  if (typeof val === 'string') {
    return val.startsWith('/uploads/') ? `${envBase}${val}` : val;
  }
  if (Array.isArray(val)) {
    return val.map(prefixUploadUrls);
  }
  if (typeof val === 'object') {
    for (const key of Object.keys(val)) {
      val[key] = prefixUploadUrls(val[key]);
    }
  }
  return val;
};

api.interceptors.response.use(
  (response) => {
    if (envBase && response.data && typeof response.data === 'object' && !(response.data instanceof Blob)) {
      prefixUploadUrls(response.data);
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('egallery_token');
      localStorage.removeItem('egallery_user');
    }
    return Promise.reject(error);
  }
);

export default api;
