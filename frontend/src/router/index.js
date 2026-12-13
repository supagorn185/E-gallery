import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import HomeView from '@/views/HomeView.vue';
import LoginView from '@/views/LoginView.vue';
import RegisterView from '@/views/RegisterView.vue';
import ProfileView from '@/views/ProfileView.vue';
import PublicProfileView from '@/views/PublicProfileView.vue';
import TermsView from '@/views/TermsView.vue';
import MarketplaceView from '@/views/MarketplaceView.vue';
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
    { path: '/', name: 'home', component: HomeView },
    { path: '/login', name: 'login', component: LoginView },
    { path: '/register', name: 'register', component: RegisterView },
    { path: '/terms', name: 'terms', component: TermsView },
    { path: '/profile', name: 'profile', component: ProfileView, meta: { requiresAuth: true } },
    { path: '/users/:id', name: 'user-profile', component: PublicProfileView },
    { path: '/artists/:id', name: 'artist-profile', component: PublicProfileView },
    { path: '/marketplace', name: 'marketplace', component: MarketplaceView },
    { path: '/artists', name: 'artists', component: ArtistsView },
    { path: '/commissions', name: 'commissions', component: CommissionsView },
    { path: '/cart', name: 'cart', component: CartOrdersView },
    { path: '/orders', name: 'orders', component: CartOrdersView, meta: { requiresAuth: true } },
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
    return { name: 'login' };
  }
  if (to.meta.roles && !to.meta.roles.includes(auth.role)) {
    return { name: 'home' };
  }
  return true;
});

export default router;
