import supabase from './db-client.js';

export { supabase };

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function fail(status, message) {
  throw new HttpError(status, message);
}

export function handle(fn) {
  return async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') return res.status(204).end();
    try {
      await fn(req, res);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error('API error:', err);
      res.status(status).json({ error: err.message || 'Server error' });
    }
  };
}

// Simple per-instance sliding window rate limiter (defence in depth; DB checks enforce hard limits)
const buckets = new Map();
export function rateLimit(req, key, max, windowMs) {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'local';
  const k = `${key}:${ip}`;
  const now = Date.now();
  const b = buckets.get(k) || { count: 0, reset: now + windowMs };
  if (now > b.reset) {
    b.count = 0;
    b.reset = now + windowMs;
  }
  b.count += 1;
  buckets.set(k, b);
  if (b.count > max) fail(429, 'Too many requests. Please wait a moment and try again.');
}

export function clean(v, max = 500) {
  if (v === undefined || v === null) return null;
  const s = String(v).replace(/[<>]/g, '').trim().slice(0, max);
  return s.length ? s : null;
}

export function int(v, { min = 0, max = 1e9, name = 'value' } = {}) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `Invalid ${name}`);
  return n;
}

export function num(v, { min = -1e9, max = 1e9, name = 'value' } = {}) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) fail(400, `Invalid ${name}`);
  return n;
}

export const normPhone = (p) => String(p || '').replace(/[\s.()-]/g, '').replace(/^\+213/, '0').replace(/^00213/, '0');
export const validPhone = (p) => /^0[567]\d{8}$/.test(normPhone(p));

export function discountPct(original, price) {
  return original > 0 ? Math.max(0, Math.round(((original - price) / original) * 100)) : 0;
}

export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function isLive(o, now = Date.now()) {
  const r = o.restaurants;
  return Boolean(
    o.active &&
      o.moderation === 'approved' &&
      r &&
      r.status === 'approved' &&
      r.active &&
      (!o.starts_at || new Date(o.starts_at).getTime() <= now) &&
      (!o.ends_at || new Date(o.ends_at).getTime() > now)
  );
}

export const FLOW = ['pending', 'accepted', 'preparing', 'ready', 'picked_up', 'on_the_way', 'delivered'];

export async function getSettings() {
  const { data, error } = await supabase.from('platform_settings').select('*').eq('id', 1).single();
  if (error) throw error;
  return data;
}

export async function notify(user_id, title, body, link) {
  if (!user_id) return;
  await supabase.from('notifications').insert({ user_id, title, body, link, read: false });
  await sendPush(user_id, title, body, link);
}

/**
 * Best-effort Expo push. Never throws and never delays the request for long:
 * a missing push_tokens table, no tokens, or an Expo outage must not break an order.
 */
async function sendPush(user_id, title, body, link) {
  try {
    const { data: rows, error } = await supabase.from('push_tokens').select('token').eq('user_id', user_id).limit(10);
    if (error || !rows?.length) return;
    const messages = rows.map((r) => ({ to: r.token, title, body, sound: 'default', data: { link: link || null }, channelId: 'default' }));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    const json = await res.json().catch(() => null);
    // Visible in the Vercel runtime logs so a device test can tell "Expo refused" from "nothing sent".
    if (!res.ok) console.error('Expo push HTTP error:', res.status, JSON.stringify(json?.errors ?? json)?.slice(0, 300));
    const tickets = Array.isArray(json?.data) ? json.data : [];
    for (const t of tickets) if (t?.status === 'error' && t?.details?.error !== 'DeviceNotRegistered') console.error('Expo push ticket error:', t.details?.error || t.message);
    const dead = tickets.map((t, i) => (t?.details?.error === 'DeviceNotRegistered' ? rows[i].token : null)).filter(Boolean);
    if (dead.length) await supabase.from('push_tokens').delete().in('token', dead);
  } catch {
    /* push is optional */
  }
}

export async function getAuth(req) {
  const token = String(req.headers.authorization || '').replace('Bearer ', '');
  if (!token) fail(401, 'Please sign in to continue');
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user) fail(401, 'Your session has expired. Please sign in again.');

  let { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (!profile) {
    const meta = user.user_metadata || {};
    const role = meta.role === 'livreur' ? 'livreur' : 'customer';
    const { data: created, error: e2 } = await supabase
      .from('profiles')
      .insert({
        id: user.id,
        email: user.email,
        full_name: clean(meta.full_name || meta.name || (user.email || 'user').split('@')[0], 80),
        phone: validPhone(meta.phone) ? normPhone(meta.phone) : null,
        role,
        status: role === 'livreur' ? 'pending' : 'active',
        plan: 'free',
        language: 'fr',
      })
      .select()
      .single();
    if (e2) {
      const { data: again } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (!again) throw e2;
      profile = again;
    } else profile = created;
  }
  if (profile.status === 'suspended') fail(403, 'This account is suspended. Please contact support.');
  return { user, profile };
}

export async function requireRole(req, roles) {
  const auth = await getAuth(req);
  if (!roles.includes(auth.profile.role)) fail(403, 'You do not have access to this area');
  return auth;
}

export function dayKey(d) {
  return new Date(d).toISOString().slice(0, 10);
}

export function daySeries(days) {
  const out = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() - i);
    out.push({ date: dayKey(d), orders: 0, delivered: 0, revenue: 0, commission: 0 });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Coupons (platform-created, admin-managed). A coupon discounts the FOOD subtotal
// only — never the delivery fee. Commission is computed on (subtotal - discount),
// so the platform and the Livreur share the discount proportionally.
// ---------------------------------------------------------------------------
export function couponDiscount(coupon, subtotal) {
  let d = coupon.kind === 'percent' ? Math.round((subtotal * coupon.value) / 100) : coupon.value;
  if (coupon.kind === 'percent' && coupon.max_discount) d = Math.min(d, coupon.max_discount);
  return Math.max(0, Math.min(d, subtotal));
}

/** Validates a coupon code for this customer and subtotal. Fails with a 400/409 and a clear message. */
export async function resolveCoupon(rawCode, subtotal, userId) {
  const code = String(rawCode || '').trim().toUpperCase();
  const { data: coupon } = await supabase.from('coupons').select('*').eq('code', code).maybeSingle();
  if (!coupon || !coupon.active) fail(400, 'Invalid coupon code');
  const now = Date.now();
  if (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) fail(400, 'This coupon is not active yet');
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() < now) fail(400, 'This coupon has expired');
  if (coupon.max_uses && coupon.used_count >= coupon.max_uses) fail(400, 'This coupon is no longer available');
  if (subtotal < coupon.min_subtotal) fail(400, `Minimum order for this coupon is ${coupon.min_subtotal} DA`);
  const { data: used } = await supabase.from('coupon_redemptions').select('id').eq('coupon_id', coupon.id).eq('user_id', userId).maybeSingle();
  if (used) fail(400, 'You already used this coupon');
  return { coupon, discount: couponDiscount(coupon, subtotal) };
}

/** Gives the coupon back (order cancelled / rejected): removes the redemption and decrements the counter. */
export async function releaseCoupon(orderId) {
  const { data: red } = await supabase.from('coupon_redemptions').select('id,coupon_id').eq('order_id', orderId).maybeSingle();
  if (!red) return;
  await supabase.from('coupon_redemptions').delete().eq('id', red.id);
  const { data: c } = await supabase.from('coupons').select('used_count').eq('id', red.coupon_id).maybeSingle();
  if (c && c.used_count > 0) await supabase.from('coupons').update({ used_count: c.used_count - 1 }).eq('id', red.coupon_id).eq('used_count', c.used_count);
}
