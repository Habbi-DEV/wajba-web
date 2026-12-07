import {
  supabase,
  handle,
  fail,
  getAuth,
  clean,
  int,
  num,
  normPhone,
  validPhone,
  isLive,
  haversine,
  getSettings,
  notify,
  rateLimit,
  resolveCoupon,
  releaseCoupon,
} from './_lib.js';

async function buildOrder(body, profile) {
  const raw = Array.isArray(body.items) ? body.items.slice(0, 20) : [];
  if (!raw.length) fail(400, 'Your cart is empty');
  const ids = [...new Set(raw.map((i) => int(i.offer_id, { min: 1, name: 'offer' })))];
  const { data: offers, error } = await supabase.from('offers').select('*, restaurants(*)').in('id', ids);
  if (error) throw error;
  const settings = await getSettings();
  const now = Date.now();

  let restaurant = null;
  let subtotal = 0;
  let baseDelivery = 0;
  let savings = 0;
  const lines = [];
  const qtyByOffer = {};

  for (const it of raw) {
    const o = offers.find((x) => x.id === Number(it.offer_id));
    if (!o) fail(400, 'An item in your cart no longer exists');
    if (!isLive(o, now)) fail(409, `"${o.title}" is no longer available`);
    if (restaurant && restaurant.id !== o.restaurant_id) fail(400, 'All items must come from the same restaurant');
    restaurant = o.restaurants;
    const qty = int(it.quantity, { min: 1, max: o.max_qty || 20, name: `quantity for "${o.title}" (max ${o.max_qty})` });
    qtyByOffer[o.id] = (qtyByOffer[o.id] || 0) + qty;
    if (qtyByOffer[o.id] > o.stock) fail(409, `Only ${o.stock} left for "${o.title}"`);
    if (qtyByOffer[o.id] > o.max_qty) fail(400, `Maximum ${o.max_qty} per order for "${o.title}"`);
    const available = Array.isArray(o.extras) ? o.extras : [];
    const chosen = (Array.isArray(it.extras) ? it.extras : [])
      .map((n) => available.find((e) => e.name === n))
      .filter(Boolean)
      .map((e) => ({ name: e.name, price: Math.max(0, Math.round(Number(e.price) || 0)) }));
    const extrasTotal = chosen.reduce((s, e) => s + e.price, 0);
    const unit = o.offer_price + extrasTotal;
    lines.push({
      offer: o,
      offer_id: o.id,
      title: o.title,
      image_url: o.image_url,
      unit_price: unit,
      base_price: o.offer_price,
      original_price: o.original_price,
      quantity: qty,
      extras: chosen,
      line_total: unit * qty,
    });
    subtotal += unit * qty;
    savings += (o.original_price - o.offer_price) * qty;
    baseDelivery = Math.max(baseDelivery, o.delivery_fee || 0);
  }

  // Delivery zones (served wilayas + optional surcharge)
  const wilaya_id = body.wilaya_id ? int(body.wilaya_id, { min: 1, max: 58, name: 'wilaya' }) : null;
  let zoneFee = 0;
  const { data: zones } = await supabase.from('delivery_zones').select('*').eq('restaurant_id', restaurant.id);
  if (wilaya_id && zones && zones.length) {
    const z = zones.find((x) => x.wilaya_id === wilaya_id);
    if (!z) fail(400, `${restaurant.name} does not deliver to this wilaya yet`);
    zoneFee = z.extra_fee || 0;
  }

  // Radius check when a precise map location is provided
  const lat = num(body.lat, { min: -90, max: 90, name: 'latitude' });
  const lng = num(body.lng, { min: -180, max: 180, name: 'longitude' });
  let distance_km = null;
  if (lat !== null && lng !== null && restaurant.lat != null && restaurant.lng != null) {
    distance_km = Math.round(haversine(lat, lng, restaurant.lat, restaurant.lng) * 10) / 10;
    if (restaurant.delivery_radius_km && distance_km > restaurant.delivery_radius_km) {
      fail(400, `Outside delivery area: ${distance_km} km away (max ${restaurant.delivery_radius_km} km)`);
    }
  }

  let delivery_fee = baseDelivery + zoneFee;
  let delivery_discount = 0;
  if (profile.plan === 'premium') {
    delivery_discount = Math.round((delivery_fee * Number(settings.premium_delivery_discount_pct || 0)) / 100);
    delivery_fee -= delivery_discount;
  }

  // Optional platform coupon: discounts the food subtotal only (never the delivery fee).
  let coupon = null;
  let coupon_discount = 0;
  if (body.coupon) {
    const rc = await resolveCoupon(body.coupon, subtotal, profile.id);
    coupon = rc.coupon;
    coupon_discount = rc.discount;
  }

  const { data: owner } = await supabase.from('profiles').select('id,plan').eq('id', restaurant.owner_id).maybeSingle();
  const commission_rate = Number(owner?.plan === 'pro' ? settings.pro_commission_pct : settings.commission_pct);
  const commission = Math.round(((subtotal - coupon_discount) * commission_rate) / 100);
  const total = subtotal - coupon_discount + delivery_fee;

  return {
    restaurant,
    lines,
    subtotal,
    delivery_fee,
    delivery_discount,
    commission,
    commission_rate,
    livreur_earnings: total - commission,
    total,
    savings,
    coupon,
    coupon_discount,
    distance_km,
    wilaya_id,
    lat,
    lng,
    settings,
  };
}

function code() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `WJ-${s}`;
}

async function restoreStock(orderId) {
  const { data: items } = await supabase.from('order_items').select('offer_id,quantity').eq('order_id', orderId);
  for (const it of items || []) {
    if (!it.offer_id) continue;
    const { data: o } = await supabase.from('offers').select('stock').eq('id', it.offer_id).maybeSingle();
    if (o) await supabase.from('offers').update({ stock: o.stock + it.quantity }).eq('id', it.offer_id);
  }
}

export default handle(async (req, res) => {
  const { user, profile } = await getAuth(req);
  const r = req.query.r;
  const m = req.method;
  const b = req.body || {};

  if (r === 'profile') {
    if (m === 'GET') return res.status(200).json(profile);
    if (m === 'PUT') {
      const patch = {};
      if (b.full_name !== undefined) {
        const n = clean(b.full_name, 80);
        if (!n || n.length < 2) fail(400, 'Please enter your full name');
        patch.full_name = n;
      }
      if (b.phone !== undefined) {
        if (b.phone && !validPhone(b.phone)) fail(400, 'Phone must be a valid Algerian mobile number (05/06/07 + 8 digits)');
        patch.phone = b.phone ? normPhone(b.phone) : null;
      }
      if (b.avatar_url !== undefined) {
        // Only a picture uploaded by this very user through /api/upload is accepted.
        const prefix = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/media/${user.id}/`;
        if (b.avatar_url && !(typeof b.avatar_url === 'string' && b.avatar_url.startsWith(prefix) && b.avatar_url.length < 400)) fail(400, 'Invalid picture');
        patch.avatar_url = b.avatar_url || null;
      }
      if (b.language !== undefined) {
        if (!['en', 'fr', 'ar'].includes(b.language)) fail(400, 'Invalid language');
        patch.language = b.language;
      }
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', user.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
  }

  if (r === 'addresses') {
    if (m === 'GET') {
      const { data, error } = await supabase.from('addresses').select('*').eq('user_id', user.id).order('id');
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const id = Number(req.query.id);
      if (!Number.isInteger(id) || id < 1) fail(400, 'Unknown resource');
      const patch = {
        label: clean(b.label, 30) || 'Home',
        wilaya_id: int(b.wilaya_id, { min: 1, max: 58, name: 'wilaya' }),
        commune: clean(b.commune, 60),
        address: clean(b.address, 200),
        lat: num(b.lat, { min: -90, max: 90 }),
        lng: num(b.lng, { min: -180, max: 180 }),
      };
      if (!patch.commune) fail(400, 'Commune is required');
      if (!patch.address || patch.address.length < 5) fail(400, 'Please enter a complete address');
      // Ownership is enforced here: only the caller's own row can match.
      const { data, error } = await supabase.from('addresses').update(patch).eq('id', id).eq('user_id', user.id).select().maybeSingle();
      if (error) throw error;
      if (!data) fail(404, 'Address not found');
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      const row = {
        user_id: user.id,
        label: clean(b.label, 30) || 'Home',
        wilaya_id: int(b.wilaya_id, { min: 1, max: 58, name: 'wilaya' }),
        commune: clean(b.commune, 60),
        address: clean(b.address, 200),
        lat: num(b.lat, { min: -90, max: 90 }),
        lng: num(b.lng, { min: -180, max: 180 }),
      };
      if (!row.commune) fail(400, 'Commune is required');
      if (!row.address || row.address.length < 5) fail(400, 'Please enter a complete address');
      const { count } = await supabase.from('addresses').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
      if ((count || 0) >= 10) fail(400, 'You can save up to 10 addresses');
      const { data, error } = await supabase.from('addresses').insert(row).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (m === 'DELETE') {
      const { error } = await supabase.from('addresses').delete().eq('id', Number(req.query.id)).eq('user_id', user.id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'account' && m === 'DELETE') {
    rateLimit(req, 'account_delete', 5, 60_000);
    if (profile.role !== 'customer') fail(403, 'Only customer accounts can be deleted here');
    if (b.confirm !== 'DELETE') fail(400, 'Confirmation required');
    const { data: active } = await supabase
      .from('orders')
      .select('id')
      .eq('customer_id', user.id)
      .not('status', 'in', '(delivered,rejected,cancelled)')
      .limit(1);
    if (active && active.length) fail(409, 'You have an order in progress. Please wait until it is delivered or cancel it.');
    // Related rows (profile, addresses, favorites, notifications, push tokens, complaints) cascade;
    // orders and reviews are kept as anonymous records (customer_id becomes null).
    const { error } = await supabase.auth.admin.deleteUser(user.id);
    if (error) throw error;
    return res.status(200).json({ ok: true });
  }

  if (r === 'favorites') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('favorites')
        .select('id, offer_id, offers(*, restaurants(id,name,logo_url,lat,lng,status,active,sponsored), categories(id,slug,name_en,name_fr,name_ar,icon))')
        .eq('user_id', user.id)
        .order('id', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      const offer_id = int(b.offer_id, { min: 1, name: 'offer' });
      const { data: existing } = await supabase.from('favorites').select('id').eq('user_id', user.id).eq('offer_id', offer_id).maybeSingle();
      if (existing) {
        await supabase.from('favorites').delete().eq('id', existing.id);
        return res.status(200).json({ favorite: false });
      }
      const { error } = await supabase.from('favorites').insert({ user_id: user.id, offer_id });
      if (error) throw error;
      return res.status(201).json({ favorite: true });
    }
  }

  if (r === 'notifications') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      let q = supabase.from('notifications').update({ read: true }).eq('user_id', user.id);
      if (b.id) q = q.eq('id', Number(b.id));
      const { error } = await q;
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'push_token') {
    rateLimit(req, 'push_token', 20, 60_000);
    const token = String(b.token || '').trim();
    if (!/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/.test(token)) fail(400, 'Invalid push token');
    if (m === 'POST') {
      const platform = ['ios', 'android', 'web'].includes(b.platform) ? b.platform : 'unknown';
      const { error } = await supabase
        .from('push_tokens')
        .upsert({ user_id: user.id, token, platform, updated_at: new Date().toISOString() }, { onConflict: 'token' });
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
    if (m === 'DELETE') {
      await supabase.from('push_tokens').delete().eq('user_id', user.id).eq('token', token);
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'quote' && m === 'POST') {
    const o = await buildOrder(b, profile);
    return res.status(200).json({
      restaurant: { id: o.restaurant.id, name: o.restaurant.name, lat: o.restaurant.lat, lng: o.restaurant.lng },
      lines: o.lines.map(({ offer, ...l }) => l),
      subtotal: o.subtotal,
      delivery_fee: o.delivery_fee,
      delivery_discount: o.delivery_discount,
      total: o.total,
      savings: o.savings,
      coupon: o.coupon ? { code: o.coupon.code, discount: o.coupon_discount } : null,
      distance_km: o.distance_km,
    });
  }

  if (r === 'orders') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*), restaurants!restaurant_id(id,name,logo_url,phone)')
        .eq('customer_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      rateLimit(req, 'order', 6, 60_000);
      const customer_name = clean(b.customer_name, 80);
      if (!customer_name || customer_name.length < 2) fail(400, 'Please enter your full name');
      if (!validPhone(b.phone)) fail(400, 'Phone must be a valid Algerian mobile number (05/06/07 + 8 digits)');
      const commune = clean(b.commune, 60);
      const address = clean(b.address, 200);
      if (!b.wilaya_id) fail(400, 'Please select your wilaya');
      if (!commune) fail(400, 'Please enter your commune');
      if (!address || address.length < 5) fail(400, 'Please enter a complete delivery address');

      const o = await buildOrder(b, profile);
      if (o.settings.maintenance) fail(503, 'Ordering is temporarily paused for maintenance');
      const { count } = await supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('customer_id', user.id)
        .eq('status', 'pending');
      if ((count || 0) >= (o.settings.max_pending_orders || 3)) fail(429, 'You already have too many pending orders. Please wait for them to be accepted.');

      // Reserve stock with optimistic concurrency
      const reserved = [];
      const grouped = {};
      for (const l of o.lines) grouped[l.offer_id] = { offer: l.offer, qty: (grouped[l.offer_id]?.qty || 0) + l.quantity };
      for (const { offer, qty } of Object.values(grouped)) {
        const { data: upd } = await supabase
          .from('offers')
          .update({ stock: offer.stock - qty })
          .eq('id', offer.id)
          .eq('stock', offer.stock)
          .select('id');
        if (!upd || !upd.length) {
          for (const rsv of reserved) {
            const { data: cur } = await supabase.from('offers').select('stock').eq('id', rsv.id).single();
            await supabase.from('offers').update({ stock: cur.stock + rsv.qty }).eq('id', rsv.id);
          }
          fail(409, 'Stock changed while ordering. Please try again.');
        }
        reserved.push({ id: offer.id, qty });
      }

      const nowIso = new Date().toISOString();
      const { data: order, error } = await supabase
        .from('orders')
        .insert({
          code: code(),
          customer_id: user.id,
          restaurant_id: o.restaurant.id,
          livreur_id: o.restaurant.owner_id,
          status: 'pending',
          customer_name,
          phone: normPhone(b.phone),
          wilaya_id: o.wilaya_id,
          commune,
          address,
          lat: o.lat,
          lng: o.lng,
          notes: clean(b.notes, 300),
          subtotal: o.subtotal,
          delivery_fee: o.delivery_fee,
          coupon_discount: o.coupon_discount,
          delivery_discount: o.delivery_discount,
          commission: o.commission,
          commission_rate: o.commission_rate,
          livreur_earnings: o.livreur_earnings,
          total: o.total,
          savings: o.savings,
          payment_method: 'cod',
          status_history: [{ status: 'pending', at: nowIso }],
          updated_at: nowIso,
        })
        .select()
        .single();
      if (error) throw error;

      const { error: e2 } = await supabase.from('order_items').insert(
        o.lines.map((l) => ({
          order_id: order.id,
          offer_id: l.offer_id,
          title: l.title,
          image_url: l.image_url,
          unit_price: l.unit_price,
          original_price: l.original_price,
          quantity: l.quantity,
          extras: l.extras,
          line_total: l.line_total,
        }))
      );
      if (e2) {
        await supabase.from('orders').delete().eq('id', order.id);
        for (const rsv of reserved) {
          const { data: cur } = await supabase.from('offers').select('stock').eq('id', rsv.id).single();
          await supabase.from('offers').update({ stock: cur.stock + rsv.qty }).eq('id', rsv.id);
        }
        throw e2;
      }

      if (o.coupon) {
        const undo = async (status, msg) => {
          await supabase.from('coupon_redemptions').delete().eq('order_id', order.id);
          await supabase.from('orders').delete().eq('id', order.id);
          for (const rsv of reserved) {
            const { data: cur } = await supabase.from('offers').select('stock').eq('id', rsv.id).single();
            await supabase.from('offers').update({ stock: cur.stock + rsv.qty }).eq('id', rsv.id);
          }
          fail(status, msg);
        };
        const { error: re } = await supabase
          .from('coupon_redemptions')
          .insert({ coupon_id: o.coupon.id, user_id: user.id, order_id: order.id, discount: o.coupon_discount });
        if (re) await undo(409, 'You already used this coupon');
        // Optimistic claim of one use (guards max_uses under concurrency)
        const { data: cur } = await supabase.from('coupons').select('used_count,max_uses').eq('id', o.coupon.id).single();
        if (cur.max_uses && cur.used_count >= cur.max_uses) await undo(409, 'This coupon is no longer available');
        const { data: claimed } = await supabase
          .from('coupons')
          .update({ used_count: cur.used_count + 1 })
          .eq('id', o.coupon.id)
          .eq('used_count', cur.used_count)
          .select('id');
        if (!claimed || !claimed.length) await undo(409, 'Coupon changed while ordering. Please try again.');
      }

      if (b.save_address) {
        await supabase.from('addresses').insert({
          user_id: user.id,
          label: clean(b.label, 30) || 'Home',
          wilaya_id: o.wilaya_id,
          commune,
          address,
          lat: o.lat,
          lng: o.lng,
        });
      }
      if (!profile.phone) await supabase.from('profiles').update({ phone: normPhone(b.phone) }).eq('id', user.id);

      await notify(o.restaurant.owner_id, `New order ${order.code}`, `${customer_name} • ${o.total} DA • ${o.restaurant.name}`, '/livreur/orders');
      await notify(user.id, `Order ${order.code} placed`, `${o.restaurant.name} will confirm your order shortly.`, `/orders/${order.id}`);
      return res.status(201).json(order);
    }
  }

  if (r === 'order') {
    const id = Number(req.query.id || b.id);
    const { data: order, error } = await supabase
      .from('orders')
      .select('*, order_items(*), restaurants!restaurant_id(id,name,logo_url,phone,address,commune,lat,lng)')
      .eq('id', id)
      .eq('customer_id', user.id)
      .maybeSingle();
    if (error) throw error;
    if (!order) fail(404, 'Order not found');
    if (m === 'GET') {
      const [{ data: livreur }, { data: review }, { data: red }] = await Promise.all([
        supabase.from('profiles').select('full_name,phone').eq('id', order.livreur_id).maybeSingle(),
        supabase.from('reviews').select('*').eq('order_id', id).maybeSingle(),
        supabase.from('coupon_redemptions').select('discount, coupons(code)').eq('order_id', id).maybeSingle(),
      ]);
      const coupon = red ? { code: red.coupons?.code ?? null, discount: red.discount } : null;
      return res.status(200).json({ ...order, livreur, review, coupon });
    }
    if (m === 'PUT' && b.action === 'cancel') {
      if (order.status !== 'pending') fail(400, 'Only pending orders can be cancelled');
      const history = [...(order.status_history || []), { status: 'cancelled', at: new Date().toISOString() }];
      const { data, error: e } = await supabase
        .from('orders')
        .update({ status: 'cancelled', status_history: history, updated_at: new Date().toISOString() })
        .eq('id', id)
        .eq('status', 'pending')
        .select()
        .single();
      if (e) throw e;
      await restoreStock(id);
      await releaseCoupon(id);
      await notify(order.livreur_id, `Order ${order.code} cancelled`, 'The customer cancelled this order.', '/livreur/orders');
      return res.status(200).json(data);
    }
  }

  // Live position of the Livreur while the customer's order is on its way (latest point only).
  if (r === 'tracking' && m === 'GET') {
    const id = int(req.query.id, { min: 1, name: 'order' });
    const { data: order } = await supabase.from('orders').select('id,status').eq('id', id).eq('customer_id', user.id).maybeSingle();
    if (!order) fail(404, 'Order not found');
    if (!['picked_up', 'on_the_way'].includes(order.status)) return res.status(200).json({ active: false });
    const { data: loc } = await supabase.from('driver_locations').select('lat,lng,updated_at').eq('order_id', id).maybeSingle();
    return res.status(200).json({ active: true, position: loc ? { lat: loc.lat, lng: loc.lng, updated_at: loc.updated_at } : null });
  }

  if (r === 'review' && m === 'POST') {
    const order_id = int(b.order_id, { min: 1, name: 'order' });
    const rating = int(b.rating, { min: 1, max: 5, name: 'rating' });
    const { data: order } = await supabase.from('orders').select('*').eq('id', order_id).eq('customer_id', user.id).maybeSingle();
    if (!order) fail(404, 'Order not found');
    if (order.status !== 'delivered') fail(400, 'You can review only delivered orders');
    const { data: existing } = await supabase.from('reviews').select('id').eq('order_id', order_id).maybeSingle();
    if (existing) fail(400, 'You already reviewed this order');
    const { data, error } = await supabase
      .from('reviews')
      .insert({ user_id: user.id, restaurant_id: order.restaurant_id, order_id, rating, comment: clean(b.comment, 500) })
      .select()
      .single();
    if (error) throw error;
    const { data: all } = await supabase.from('reviews').select('rating').eq('restaurant_id', order.restaurant_id);
    const avg = all.reduce((s, x) => s + x.rating, 0) / all.length;
    await supabase
      .from('restaurants')
      .update({ rating: Math.round(avg * 10) / 10, rating_count: all.length })
      .eq('id', order.restaurant_id);
    return res.status(201).json(data);
  }

  if (r === 'complaints') {
    if (m === 'GET') {
      const { data, error } = await supabase.from('complaints').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      rateLimit(req, 'complaint', 5, 60_000);
      const subject = clean(b.subject, 120);
      const message = clean(b.message, 2000);
      if (!subject || subject.length < 3) fail(400, 'Please add a subject');
      if (!message || message.length < 10) fail(400, 'Please describe the problem (10 characters minimum)');
      let order_id = null;
      if (b.order_id) {
        // A customer may report their own order; a Livreur may report an order of their own restaurants.
        const ownerCol = profile.role === 'livreur' ? 'livreur_id' : 'customer_id';
        const { data: o } = await supabase.from('orders').select('id').eq('id', Number(b.order_id)).eq(ownerCol, user.id).maybeSingle();
        if (!o) fail(400, 'Order not found');
        order_id = o.id;
      }
      const { data, error } = await supabase
        .from('complaints')
        .insert({ user_id: user.id, order_id, subject, message, status: 'open' })
        .select()
        .single();
      if (error) throw error;
      return res.status(201).json(data);
    }
  }

  fail(400, 'Unknown resource');
});
