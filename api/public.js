import { supabase, handle, fail, haversine, isLive } from './_lib.js';

const R_FIELDS =
  'id,name,description,logo_url,cover_url,wilaya_id,commune,address,lat,lng,rating,rating_count,sponsored,phone,status,active,delivery_radius_km,opening_hours';
const OFFER_SELECT = `*, restaurants!inner(${R_FIELDS}), categories(id,slug,name_en,name_fr,name_ar,icon)`;

const round1 = (n) => Math.round(n * 10) / 10;

function withDistance(list, lat, lng, pick) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return list;
  for (const x of list) {
    const r = pick(x);
    x.distance_km = r && r.lat != null && r.lng != null ? round1(haversine(lat, lng, r.lat, r.lng)) : null;
  }
  return list;
}

async function liveOffers(extra) {
  let q = supabase
    .from('offers')
    .select(OFFER_SELECT)
    .eq('active', true)
    .eq('moderation', 'approved')
    .eq('restaurants.status', 'approved')
    .eq('restaurants.active', true);
  if (extra) q = extra(q);
  const { data, error } = await q.limit(1000);
  if (error) throw error;
  const now = Date.now();
  return data.filter((o) => isLive(o, now));
}

function sortOffers(list, sort) {
  const sorters = {
    cheapest: (a, b) => a.offer_price - b.offer_price,
    discount: (a, b) => b.discount_pct - a.discount_pct,
    nearest: (a, b) => (a.distance_km ?? 1e9) - (b.distance_km ?? 1e9),
    popular: (a, b) => b.orders_count - a.orders_count || b.views - a.views,
    newest: (a, b) => new Date(b.created_at) - new Date(a.created_at),
  };
  const fallback = (a, b) =>
    Number(b.featured) - Number(a.featured) ||
    Number(b.restaurants.sponsored) - Number(a.restaurants.sponsored) ||
    b.discount_pct - a.discount_pct;
  return list.sort(sorters[sort] || fallback);
}

export default handle(async (req, res) => {
  if (req.method !== 'GET') fail(405, 'Method not allowed');
  const { r } = req.query;
  const lat = parseFloat(req.query.lat);
  const lng = parseFloat(req.query.lng);

  if (r === 'meta') {
    const [c, b, w, cm, s] = await Promise.all([
      supabase.from('categories').select('*').eq('active', true).order('sort'),
      supabase.from('banners').select('*').eq('active', true).order('sort'),
      supabase.from('wilayas').select('*').order('id'),
      supabase.from('communes').select('*').order('name'),
      supabase.from('platform_settings').select('*').eq('id', 1).single(),
    ]);
    for (const x of [c, b, w, cm, s]) if (x.error) throw x.error;
    const st = s.data;
    return res.status(200).json({
      categories: c.data,
      banners: b.data,
      wilayas: w.data,
      communes: cm.data,
      settings: {
        commission_pct: Number(st.commission_pct),
        pro_commission_pct: Number(st.pro_commission_pct),
        subscription_price: st.subscription_price,
        featured_fee: st.featured_fee,
        sponsored_fee: st.sponsored_fee,
        premium_price: st.premium_price,
        premium_delivery_discount_pct: st.premium_delivery_discount_pct,
        max_pending_orders: st.max_pending_orders,
        support_phone: st.support_phone,
        support_email: st.support_email,
        maintenance: st.maintenance,
      },
    });
  }

  if (r === 'offers') {
    const { q, category, sort, max, restaurant } = req.query;
    let list = await liveOffers();
    if (category) list = list.filter((o) => o.categories?.slug === category);
    if (restaurant) list = list.filter((o) => o.restaurant_id === Number(restaurant));
    if (max) list = list.filter((o) => o.offer_price <= Number(max));
    let restaurants = [];
    if (q) {
      const s = String(q).toLowerCase().trim();
      list = list.filter((o) =>
        [o.title, o.description, o.restaurants?.name, o.categories?.name_en, o.categories?.name_fr, o.categories?.name_ar]
          .filter(Boolean)
          .some((x) => x.toLowerCase().includes(s))
      );
      const { data } = await supabase
        .from('restaurants')
        .select(R_FIELDS)
        .eq('status', 'approved')
        .eq('active', true)
        .ilike('name', `%${s.replace(/[%_,()]/g, '')}%`)
        .limit(10);
      restaurants = withDistance(data || [], lat, lng, (x) => x);
    }
    withDistance(list, lat, lng, (o) => o.restaurants);
    sortOffers(list, sort);
    return res.status(200).json({ offers: list, restaurants });
  }

  if (r === 'offer') {
    const id = Number(req.query.id);
    if (!id) fail(400, 'Missing offer id');
    const { data: offer, error } = await supabase
      .from('offers')
      .select(`*, restaurants(${R_FIELDS}, delivery_zones(*)), categories(id,slug,name_en,name_fr,name_ar,icon), offer_images(*)`)
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!offer || offer.moderation !== 'approved' || offer.restaurants?.status !== 'approved') fail(404, 'Offer not found');
    offer.available = isLive(offer) && offer.stock > 0;
    withDistance([offer], lat, lng, (o) => o.restaurants);
    await supabase.from('offers').update({ views: (offer.views || 0) + 1 }).eq('id', id);
    const [{ data: reviews }, more] = await Promise.all([
      supabase
        .from('reviews')
        .select('id,rating,comment,created_at,profiles(full_name)')
        .eq('restaurant_id', offer.restaurant_id)
        .order('created_at', { ascending: false })
        .limit(8),
      liveOffers((q) => q.eq('restaurant_id', offer.restaurant_id).neq('id', id)),
    ]);
    return res.status(200).json({ offer, reviews: reviews || [], more: more.slice(0, 6) });
  }

  if (r === 'restaurants') {
    const { data, error } = await supabase.from('restaurants').select(R_FIELDS).eq('status', 'approved').eq('active', true);
    if (error) throw error;
    const offers = await liveOffers();
    for (const rest of data) {
      const own = offers.filter((o) => o.restaurant_id === rest.id);
      rest.offers_count = own.length;
      rest.max_discount = own.reduce((m, o) => Math.max(m, o.discount_pct), 0);
      rest.min_price = own.length ? Math.min(...own.map((o) => o.offer_price)) : null;
    }
    withDistance(data, lat, lng, (x) => x);
    data.sort((a, b) => Number(b.sponsored) - Number(a.sponsored) || Number(b.rating) - Number(a.rating));
    return res.status(200).json(data);
  }

  if (r === 'restaurant') {
    const id = Number(req.query.id);
    const { data: rest, error } = await supabase
      .from('restaurants')
      .select(`${R_FIELDS}, delivery_zones(*)`)
      .eq('id', id)
      .eq('status', 'approved')
      .maybeSingle();
    if (error) throw error;
    if (!rest) fail(404, 'Restaurant not found');
    withDistance([rest], lat, lng, (x) => x);
    const [offers, { data: products }, { data: reviews }] = await Promise.all([
      liveOffers((q) => q.eq('restaurant_id', id)),
      supabase.from('products').select('*').eq('restaurant_id', id).eq('available', true).order('name'),
      supabase
        .from('reviews')
        .select('id,rating,comment,created_at,profiles(full_name)')
        .eq('restaurant_id', id)
        .order('created_at', { ascending: false })
        .limit(20),
    ]);
    withDistance(offers, lat, lng, (o) => o.restaurants);
    return res.status(200).json({ restaurant: rest, offers, products: products || [], reviews: reviews || [] });
  }

  fail(400, 'Unknown resource');
});
