export type Lang = 'en' | 'fr' | 'ar';
export type Role = 'customer' | 'livreur' | 'admin';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: Role;
  status: 'active' | 'pending' | 'suspended';
  plan: 'free' | 'premium' | 'pro';
  language: Lang;
  created_at: string;
}

export interface Category {
  id: number;
  slug: string;
  name_en: string;
  name_fr: string;
  name_ar: string;
  icon: string;
  sort: number;
  active: boolean;
}

export interface Wilaya { id: number; name_fr: string; name_ar: string; lat: number; lng: number }
export interface Commune { id: number; wilaya_id: number; name: string }
export interface Banner { id: number; title: string; subtitle: string | null; image_url: string; link: string; sort: number; active: boolean }

export interface Zone { id?: number; wilaya_id: number; extra_fee: number }
export interface Product { id: number; restaurant_id: number; name: string; description: string | null; price: number; category_id: number | null; available: boolean }

export interface Restaurant {
  id: number;
  owner_id?: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  phone: string | null;
  wilaya_id: number;
  commune: string;
  address: string;
  lat: number | null;
  lng: number | null;
  delivery_radius_km: number;
  rc_number?: string;
  opening_hours?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  active: boolean;
  sponsored: boolean;
  rating: number;
  rating_count: number;
  admin_note?: string | null;
  created_at?: string;
  distance_km?: number | null;
  offers_count?: number;
  max_discount?: number;
  min_price?: number | null;
  delivery_zones?: Zone[];
  products?: Product[];
  profiles?: { full_name: string; email: string; phone: string | null };
}

export interface Extra { name: string; price: number }

export interface Offer {
  id: number;
  restaurant_id: number;
  category_id: number;
  product_id: number | null;
  title: string;
  description: string | null;
  image_url: string;
  original_price: number;
  offer_price: number;
  discount_pct: number;
  delivery_fee: number;
  prep_minutes: number;
  max_qty: number;
  stock: number;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  moderation: 'pending' | 'approved' | 'rejected';
  featured: boolean;
  featured_request: boolean;
  extras: Extra[];
  views: number;
  orders_count: number;
  created_at: string;
  restaurants?: Restaurant;
  categories?: Category;
  offer_images?: { id: number; url: string; sort: number }[];
  distance_km?: number | null;
  available?: boolean;
}

export interface OrderItem {
  id: number;
  order_id: number;
  offer_id: number | null;
  title: string;
  image_url: string | null;
  unit_price: number;
  original_price: number;
  quantity: number;
  extras: Extra[];
  line_total: number;
}

export type OrderStatus = 'pending' | 'accepted' | 'preparing' | 'ready' | 'picked_up' | 'on_the_way' | 'delivered' | 'rejected' | 'cancelled';

export interface Order {
  id: number;
  code: string;
  customer_id: string;
  restaurant_id: number;
  livreur_id: string;
  status: OrderStatus;
  customer_name: string;
  phone: string;
  wilaya_id: number;
  commune: string;
  address: string;
  lat: number | null;
  lng: number | null;
  notes: string | null;
  subtotal: number;
  delivery_fee: number;
  delivery_discount: number;
  commission: number;
  commission_rate: number;
  livreur_earnings: number;
  total: number;
  savings: number;
  payment_method: string;
  reject_reason: string | null;
  status_history: { status: OrderStatus; at: string; by?: string }[];
  created_at: string;
  updated_at: string;
  order_items: OrderItem[];
  restaurants?: Partial<Restaurant>;
  livreur?: { full_name: string; phone: string | null } | null;
  review?: { rating: number; comment: string | null } | null;
}

export interface Address { id: number; label: string; wilaya_id: number; commune: string; address: string; lat: number | null; lng: number | null }
export interface Notification { id: number; title: string; body: string; link: string | null; read: boolean; created_at: string }
export interface Review { id: number; rating: number; comment: string | null; created_at: string; profiles?: { full_name: string } }

export interface PublicSettings {
  commission_pct: number;
  pro_commission_pct: number;
  subscription_price: number;
  featured_fee: number;
  sponsored_fee: number;
  premium_price: number;
  premium_delivery_discount_pct: number;
  max_pending_orders: number;
  support_phone: string | null;
  support_email: string | null;
  maintenance: boolean;
}
