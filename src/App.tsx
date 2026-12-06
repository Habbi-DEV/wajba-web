import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import supabase from './lib/supabase';
import { PrefsProvider } from './contexts/PrefsContext';
import { AuthProvider } from './contexts/AuthContext';
import { MetaProvider } from './contexts/MetaContext';
import { CartProvider } from './contexts/CartContext';
import { ToastProvider } from './contexts/ToastContext';
import { FavProvider } from './contexts/FavContext';
import { RequireAuth, RoleRoute } from './components/guards';
import { FullLoader } from './components/ui';
import CustomerLayout from './layouts/CustomerLayout';
import Home from './pages/customer/Home';
import SearchPage from './pages/customer/Search';
import OfferDetail from './pages/customer/OfferDetail';
import RestaurantPage from './pages/customer/RestaurantPage';
import Login from './pages/Login';
import NotFound from './pages/NotFound';

const Checkout = lazy(() => import('./pages/customer/Checkout'));
const Orders = lazy(() => import('./pages/customer/Orders'));
const OrderTrack = lazy(() => import('./pages/customer/OrderTrack'));
const Profile = lazy(() => import('./pages/customer/Profile'));
const Favorites = lazy(() => import('./pages/customer/Favorites'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Notifications = lazy(() => import('./pages/customer/Notifications'));
const Addresses = lazy(() => import('./pages/customer/Addresses'));
const Support = lazy(() => import('./pages/customer/Support'));
const About = lazy(() => import('./pages/About'));
const Privacy = lazy(() => import('./pages/Privacy'));

const LivreurLayout = lazy(() => import('./pages/livreur/LivreurLayout'));
const LivreurOverview = lazy(() => import('./pages/livreur/Overview'));
const LivreurRestaurants = lazy(() => import('./pages/livreur/Restaurants'));
const LivreurOffers = lazy(() => import('./pages/livreur/Offers'));
const LivreurOrders = lazy(() => import('./pages/livreur/Orders'));
const LivreurAnalytics = lazy(() => import('./pages/livreur/Analytics'));
const LivreurPlan = lazy(() => import('./pages/livreur/Plan'));

const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminOverview = lazy(() => import('./pages/admin/Overview'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const AdminRestaurants = lazy(() => import('./pages/admin/Restaurants'));
const AdminOffers = lazy(() => import('./pages/admin/Offers'));
const AdminOrders = lazy(() => import('./pages/admin/Orders'));
const AdminCatalog = lazy(() => import('./pages/admin/Catalog'));
const AdminFinance = lazy(() => import('./pages/admin/Finance'));
const AdminCoupons = lazy(() => import('./pages/admin/Coupons'));
const AdminComplaints = lazy(() => import('./pages/admin/Complaints'));
const AdminSettings = lazy(() => import('./pages/admin/Settings'));

/** If a recovery link lands on any other page (Site URL fallback), forward to the reset form. */
function RecoveryRedirect() {
  const nav = useNavigate();
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((ev) => {
      if (ev === 'PASSWORD_RECOVERY') nav('/reset-password', { replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [nav]);
  return null;
}

const auth = (el: React.ReactNode) => <RequireAuth>{el}</RequireAuth>;

export default function App() {
  return (
    <BrowserRouter>
      <RecoveryRedirect />
      <PrefsProvider>
        <ToastProvider>
          <AuthProvider>
            <MetaProvider>
              <CartProvider>
                <FavProvider>
                  <Suspense fallback={<FullLoader />}>
                    <Routes>
                      <Route path="/login" element={<Login />} />
                      <Route path="/reset-password" element={<ResetPassword />} />
                      <Route element={<CustomerLayout />}>
                        <Route index element={<Home />} />
                        <Route path="search" element={<SearchPage />} />
                        <Route path="offer/:id" element={<OfferDetail />} />
                        <Route path="restaurant/:id" element={<RestaurantPage />} />
                        <Route path="checkout" element={auth(<Checkout />)} />
                        <Route path="orders" element={auth(<Orders />)} />
                        <Route path="orders/:id" element={auth(<OrderTrack />)} />
                        <Route path="favorites" element={auth(<Favorites />)} />
                        <Route path="notifications" element={auth(<Notifications />)} />
                        <Route path="addresses" element={auth(<Addresses />)} />
                        <Route path="support" element={auth(<Support />)} />
                        <Route path="profile" element={<Profile />} />
                        <Route path="about" element={<About />} />
                        <Route path="privacy" element={<Privacy />} />
                      </Route>
                      <Route
                        path="/livreur"
                        element={
                          <RoleRoute roles={['livreur']}>
                            <LivreurLayout />
                          </RoleRoute>
                        }
                      >
                        <Route index element={<LivreurOverview />} />
                        <Route path="restaurants" element={<LivreurRestaurants />} />
                        <Route path="offers" element={<LivreurOffers />} />
                        <Route path="orders" element={<LivreurOrders />} />
                        <Route path="analytics" element={<LivreurAnalytics />} />
                        <Route path="plan" element={<LivreurPlan />} />
                      </Route>
                      <Route
                        path="/admin"
                        element={
                          <RoleRoute roles={['admin']}>
                            <AdminLayout />
                          </RoleRoute>
                        }
                      >
                        <Route index element={<AdminOverview />} />
                        <Route path="users" element={<AdminUsers />} />
                        <Route path="restaurants" element={<AdminRestaurants />} />
                        <Route path="offers" element={<AdminOffers />} />
                        <Route path="orders" element={<AdminOrders />} />
                        <Route path="catalog" element={<AdminCatalog />} />
                        <Route path="finance" element={<AdminFinance />} />
                        <Route path="coupons" element={<AdminCoupons />} />
                        <Route path="complaints" element={<AdminComplaints />} />
                        <Route path="settings" element={<AdminSettings />} />
                      </Route>
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Suspense>
                </FavProvider>
              </CartProvider>
            </MetaProvider>
          </AuthProvider>
        </ToastProvider>
      </PrefsProvider>
    </BrowserRouter>
  );
}
