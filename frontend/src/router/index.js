import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useLocaleStore } from '@/stores/locale';
import { applySeoMeta, ROUTE_SEO } from '@/utils/seo';
import HomeView from '@/views/HomeView.vue';
import LoginView from '@/views/LoginView.vue';
import RegisterView from '@/views/RegisterView.vue';
import ProfileView from '@/views/ProfileView.vue';
import PublicProfileView from '@/views/PublicProfileView.vue';
import TermsView from '@/views/TermsView.vue';
import MarketplaceView from '@/views/MarketplaceView.vue';
import ArtworkDetailView from '@/views/ArtworkDetailView.vue';
import ArtistsView from '@/views/ArtistsView.vue';
import CommissionsView from '@/views/CommissionsView.vue';
import CartOrdersView from '@/views/CartOrdersView.vue';
import PaymentView from '@/views/PaymentView.vue';
import ArtistStudioView from '@/views/ArtistStudioView.vue';
import AdminDashboardView from '@/views/AdminDashboardView.vue';

const router = createRouter({
  history: createWebHistory(),
  scrollBehavior(to) {
    if (to.hash) {
      return { el: to.hash, behavior: 'smooth' };
    }
    return { top: 0 };
  },
  routes: [
    { path: '/', name: 'home', component: HomeView, meta: { seoKey: 'home' } },
    { path: '/login', name: 'login', component: LoginView, meta: { seoKey: 'login' } },
    { path: '/register', name: 'register', component: RegisterView, meta: { seoKey: 'register' } },
    { path: '/terms', name: 'terms', component: TermsView, meta: { seoKey: 'terms' } },
    { path: '/profile', name: 'profile', component: ProfileView, meta: { requiresAuth: true } },
    { path: '/users/:id', name: 'user-profile', component: PublicProfileView },
    { path: '/artists/:id', name: 'artist-profile', component: PublicProfileView },
    { path: '/marketplace', name: 'marketplace', component: MarketplaceView, meta: { seoKey: 'marketplace' } },
    { path: '/artworks/:id', name: 'artwork-detail', component: ArtworkDetailView },
    { path: '/artists', name: 'artists', component: ArtistsView, meta: { seoKey: 'artists' } },
    { path: '/commissions', name: 'commissions', component: CommissionsView, meta: { seoKey: 'commissions' } },
    { path: '/cart', name: 'cart', component: CartOrdersView, meta: { seoKey: 'cart' } },
    { path: '/orders', name: 'orders', component: CartOrdersView, meta: { requiresAuth: true, seoKey: 'cart' } },
    { path: '/payment', name: 'payment', component: PaymentView, meta: { requiresAuth: true } },
    {
      path: '/artist/studio',
      name: 'artist-studio',
      component: ArtistStudioView,
      meta: { requiresAuth: true, roles: ['artist', 'admin'] },
    },
    {
      path: '/admin',
      name: 'admin',
      component: AdminDashboardView,
      meta: { requiresAuth: true, roles: ['admin'] },
    },
  ],
});

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }
  if (to.meta.roles && !to.meta.roles.includes(auth.role)) {
    return { name: 'home' };
  }
  return true;
});

router.afterEach((to) => {
  const locale = useLocaleStore();
  const lang = locale.lang === 'en' ? 'en' : 'th';
  const seoKey = to.meta?.seoKey;
  if (seoKey && ROUTE_SEO[lang]?.[seoKey]) {
    applySeoMeta({
      ...ROUTE_SEO[lang][seoKey],
      path: to.path,
      lang,
    });
  } else if (!['artwork-detail', 'user-profile', 'artist-profile'].includes(to.name)) {
    applySeoMeta({
      ...ROUTE_SEO[lang].home,
      path: to.path,
      lang,
    });
  }
});

export default router;
