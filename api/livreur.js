import {
  supabase,
  handle,
  fail,
  requireRole,
  clean,
  int,
  num,
  normPhone,
  validPhone,
  discountPct,
  getSettings,
  notify,
  FLOW,
  daySeries,
  dayKey,
  rateLimit,
} from './_lib.js';
import { ACTIVE_REQUIRED_MESSAGE, isActiveProfile, needsActiveAccount } from './_authz.js';
import { completeDelivery, createOffer, createRestaurant, rejectSideEffects, saveImages, saveZones } from './_livreurOps.js';

function validateRestaurant(b, creating) {
  const row = {
    name: clean(b.name, 80),
    description: clean(b.description, 600),
    phone: b.phone ? normPhone(b.phone) : null,
    wilaya_id: int(b.wilaya_id, { min: 1, max: 58, name: 'wilaya' }),
    commune: clean(b.commune, 60),
    address: clean(b.address, 200),
    lat: num(b.lat, { min: 18, max: 38, name: 'latitude (must be in Algeria)' }),
    lng: num(b.lng, { min: -9, max: 12, name: 'longitude (must be in Algeria)' }),
    delivery_radius_km: int(b.delivery_radius_km ?? 10, { min: 1, max: 100, name: 'delivery radius' }),
    logo_url: clean(b.logo_url, 500),
    cover_url: clean(b.cover_url, 500),
    rc_number: clean(b.rc_number, 30),
    opening_hours: clean(b.opening_hours, 60),
  };
  if (!row.name || row.name.length < 2) fail(400, 'Restaurant name is required');
  if (!row.phone || !validPhone(row.phone)) fail(400, 'A valid restaurant phone is required');
  if (!row.commune) fail(400, 'Commune is required');
  if (!row.address || row.address.length < 5) fail(400, 'Address is required');
  if (!row.rc_number || row.rc_number.length < 5) fail(400, 'Commercial register (RC) number is required for authorization');
  if (creating && b.authorized !== true) fail(400, 'You must confirm you are authorized to represent this restaurant');
  return row;
}

function validateOffer(b, settings) {
  const original_price = int(b.original_price, { min: 50, max: 100000, name: 'original price' });
  const offer_price = int(b.offer_price, { min: 10, max: 100000, name: 'offer price' });
  if (offer_price > original_price) fail(400, 'Offer price cannot exceed the original price');
  const starts_at = b.starts_at ? new Date(b.starts_at) : null;
  const ends_at = b.ends_at ? new Date(b.ends_at) : null;
  if (starts_at && isNaN(starts_at)) fail(400, 'Invalid start date');
  if (ends_at && isNaN(ends_at)) fail(400, 'Invalid expiration date');
  if (starts_at && ends_at && ends_at <= starts_at) fail(400, 'Expiration must be after the start date');
  const extras = (Array.isArray(b.extras) ? b.extras : [])
    .slice(0, 12)
    .map((e) => ({ name: clean(e.name, 40), price: int(e.price ?? 0, { min: 0, max: 5000, name: 'extra price' }) }))
    .filter((e) => e.name);
  const row = {
    restaurant_id: int(b.restaurant_id, { min: 1, name: 'restaurant' }),
    category_id: int(b.category_id, { min: 1, name: 'category' }),
    product_id: b.product_id ? int(b.product_id, { min: 1, name: 'product' }) : null,
    title: clean(b.title, 100),
    description: clean(b.description, 1000),
    image_url: clean(b.image_url, 500),
    original_price,
    offer_price,
    discount_pct: discountPct(original_price, offer_price),
    delivery_fee: int(b.delivery_fee ?? 0, { min: 0, max: 5000, name: 'delivery fee' }),
    prep_minutes: int(b.prep_minutes ?? 20, { min: 5, max: 240, name: 'preparation time' }),
    max_qty: int(b.max_qty ?? 5, { min: 1, max: 50, name: 'maximum quantity' }),
    stock: int(b.stock ?? 0, { min: 0, max: 100000, name: 'stock' }),
    starts_at: starts_at ? starts_at.toISOString() : null,
    ends_at: ends_at ? ends_at.toISOString() : null,
    active: b.active !== false,
    featured_request: Boolean(b.featured_request),
    extras,
  };
  if (!row.title || row.title.length < 3) fail(400, 'Offer title is required (3+ characters)');
  if (!row.image_url) fail(400, 'Please upload a food image');
  return row;
}

export default handle(async (req, res) => {
  const { user, profile } = await requireRole(req, ['livreur']);
  const r = req.query.r;
  const m = req.method;
  const b = req.body || {};
  if (m !== 'GET') rateLimit(req, 'livreur-write', 60, 60_000);

  const { data: perms } = await supabase.from('restaurant_permissions').select('restaurant_id,role').eq('user_id', user.id);
  const ids = (perms || []).map((p) => p.restaurant_id);
  const assertRestaurant = (id) => {
    if (!ids.includes(Number(id))) fail(403, 'You are not authorized to manage this restaurant');
  };
  // One rule for the whole endpoint (see _authz.js): reads are open to pending accounts,
  // every mutation (restaurants, products, offers, orders, GPS, subscription) needs an active one.
  if (needsActiveAccount(m) && !isActiveProfile(profile)) fail(403, ACTIVE_REQUIRED_MESSAGE);
  const safeIds = ids.length ? ids : [-1];

  if (r === 'overview') {
    const [{ data: orders }, { data: offers }, settings] = await Promise.all([
      supabase.from('orders').select('*, order_items(*)').in('restaurant_id', safeIds).order('created_at', { ascending: false }).limit(1000),
      supabase.from('offers').select('id,title,image_url,offer_price,original_price,discount_pct,orders_count,views,active,moderation,stock,restaurant_id').in('restaurant_id', safeIds),
      getSettings(),
    ]);
    const delivered = orders.filter((o) => o.status === 'delivered');
    const { data: rests } = await supabase.from('restaurants').select('id,status').in('id', safeIds);
    return res.status(200).json({
      profile,
      stats: {
        total: orders.length,
        pending: orders.filter((o) => o.status === 'pending').length,
        active: orders.filter((o) => FLOW.slice(1, -1).includes(o.status)).length,
        completed: delivered.length,
        rejected: orders.filter((o) => ['rejected', 'cancelled'].includes(o.status)).length,
        active_offers: offers.filter((o) => o.active && o.moderation === 'approved').length,
        sales: delivered.reduce((s, o) => s + o.total, 0),
        earnings: delivered.reduce((s, o) => s + o.livreur_earnings, 0),
        commission: delivered.reduce((s, o) => s + o.commission, 0),
        restaurants: rests.length,
        pending_restaurants: rests.filter((x) => x.status === 'pending').length,
      },
      recent: orders.slice(0, 6),
      popular: [...offers].sort((a, b2) => b2.orders_count - a.orders_count).slice(0, 5),
      commission_pct: Number(profile.plan === 'pro' ? settings.pro_commission_pct : settings.commission_pct),
    });
  }

  if (r === 'restaurants') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('restaurants')
        .select('*, delivery_zones(*), products(*)')
        .in('id', safeIds)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      const row = validateRestaurant(b, true);
      if (ids.length >= 10) fail(400, 'Maximum 10 restaurants per Livreur account');
      const data = await createRestaurant(supabase, { row, ownerId: user.id, zones: b.zones });
      const { data: admins } = await supabase.from('profiles').select('id').eq('role', 'admin');
      for (const a of admins || []) await notify(a.id, 'Restaurant awaiting authorization', `${data.name} was submitted by ${profile.full_name}`, '/admin/restaurants');
      return res.status(201).json(data);
    }
    if (m === 'PUT') {
      assertRestaurant(b.id);
      const { data: current, error: curErr } = await supabase.from('restaurants').select('*').eq('id', b.id).maybeSingle();
      if (curErr) throw curErr;
      if (!current) fail(404, 'Restaurant not found');
      let patch;
      if (b.toggle_active !== undefined) patch = { active: Boolean(b.toggle_active) };
      else {
        patch = validateRestaurant({ ...current, ...b }, false);
        if (current.status === 'rejected' || patch.rc_number !== current.rc_number || patch.name !== current.name) patch.status = 'pending';
      }
      const { data, error } = await supabase.from('restaurants').update(patch).eq('id', b.id).select().single();
      if (error) throw error;
      if (b.zones) {
        try {
          await saveZones(supabase, b.id, b.zones);
        } catch (e) {
          // zones failed: put the restaurant fields back so the record is not half-updated
          const back = Object.fromEntries(Object.keys(patch).map((k) => [k, current[k]]));
          const { error: re } = await supabase.from('restaurants').update(back).eq('id', b.id);
          if (re) console.error('restaurant revert failed:', re);
          throw e;
        }
      }
      return res.status(200).json(data);
    }
    if (m === 'DELETE') {
      const id = Number(req.query.id);
      assertRestaurant(id);
      const { count } = await supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', id)
        .in('status', FLOW.slice(0, -1));
      if (count) fail(400, 'This restaurant has active orders. Complete them before deleting.');
      const { error } = await supabase.from('restaurants').delete().eq('id', id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'products') {
    if (m === 'POST' || m === 'PUT') {
      const row = {
        restaurant_id: int(b.restaurant_id, { min: 1, name: 'restaurant' }),
        name: clean(b.name, 80),
        description: clean(b.description, 300),
        price: int(b.price, { min: 10, max: 100000, name: 'price' }),
        category_id: b.category_id ? int(b.category_id, { min: 1 }) : null,
        available: b.available !== false,
      };
      assertRestaurant(row.restaurant_id);
      if (!row.name) fail(400, 'Product name is required');
      if (m === 'POST') {
        const { data, error } = await supabase.from('products').insert(row).select().single();
        if (error) throw error;
        return res.status(201).json(data);
      }
      const { data: cur } = await supabase.from('products').select('restaurant_id').eq('id', Number(b.id)).maybeSingle();
      if (!cur) fail(404, 'Product not found');
      assertRestaurant(cur.restaurant_id);
      const { data, error } = await supabase.from('products').update(row).eq('id', b.id).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'DELETE') {
      const { data: cur } = await supabase.from('products').select('restaurant_id').eq('id', Number(req.query.id)).single();
      if (!cur) fail(404, 'Product not found');
      assertRestaurant(cur.restaurant_id);
      const { error } = await supabase.from('products').delete().eq('id', Number(req.query.id));
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'offers') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('offers')
        .select('*, offer_images(*), restaurants(id,name,status,active), categories(id,slug,name_en,name_fr,name_ar,icon)')
        .in('restaurant_id', safeIds)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    const settings = await getSettings();
    if (m === 'POST') {
      const row = validateOffer(b, settings);
      assertRestaurant(row.restaurant_id);
      const data = await createOffer(supabase, {
        row: { ...row, moderation: settings.auto_approve_offers ? 'approved' : 'pending', featured: false, views: 0, orders_count: 0 },
        images: b.images,
      });
      return res.status(201).json(data);
    }
    if (m === 'PUT') {
      const { data: cur } = await supabase.from('offers').select('*').eq('id', Number(b.id)).maybeSingle();
      if (!cur) fail(404, 'Offer not found');
      assertRestaurant(cur.restaurant_id);
      let patch;
      if (b.quick) {
        patch = {};
        if (b.active !== undefined) patch.active = Boolean(b.active);
        if (b.stock !== undefined) patch.stock = int(b.stock, { min: 0, max: 100000, name: 'stock' });
        if (b.featured_request !== undefined) patch.featured_request = Boolean(b.featured_request);
      } else {
        patch = validateOffer({ ...cur, ...b }, settings);
        assertRestaurant(patch.restaurant_id);
        const sensitive = patch.title !== cur.title || patch.offer_price !== cur.offer_price || patch.image_url !== cur.image_url;
        if (sensitive && !settings.auto_approve_offers) patch.moderation = 'pending';
        if (cur.moderation === 'rejected') patch.moderation = settings.auto_approve_offers ? 'approved' : 'pending';
      }
      const { data, error } = await supabase.from('offers').update(patch).eq('id', cur.id).select().single();
      if (error) throw error;
      if (Array.isArray(b.images)) {
        try {
          await saveImages(supabase, cur.id, b.images);
        } catch (e) {
          const back = Object.fromEntries(Object.keys(patch).map((k) => [k, cur[k]]));
          const { error: re } = await supabase.from('offers').update(back).eq('id', cur.id);
          if (re) console.error('offer revert failed:', re);
          throw e;
        }
      }
      return res.status(200).json(data);
    }
    if (m === 'DELETE') {
      const id = Number(req.query.id);
      const { data: cur } = await supabase.from('offers').select('restaurant_id').eq('id', id).maybeSingle();
      if (!cur) fail(404, 'Offer not found');
      assertRestaurant(cur.restaurant_id);
      const { error } = await supabase.from('offers').delete().eq('id', id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'orders') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*), restaurants!restaurant_id(id,name,logo_url)')
        .in('restaurant_id', safeIds)
        .order('created_at', { ascending: false })
        .limit(300);
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const { data: order, error: orderErr } = await supabase.from('orders').select('*').eq('id', Number(b.id)).maybeSingle();
      if (orderErr) throw orderErr;
      if (!order) fail(404, 'Order not found');
      assertRestaurant(order.restaurant_id);
      const target = String(b.status);
      // Retry of a delivery: the side effects are idempotent (commission is UNIQUE per order).
      if (target === 'delivered' && order.status === 'delivered') {
        try {
          await completeDelivery(supabase, order);
        } catch (e) {
          console.error('delivery retry failed:', e);
          fail(500, 'The delivery could not be recorded completely. Please try again.');
        }
        return res.status(200).json(order);
      }
      const idx = FLOW.indexOf(order.status);
      const valid = (target === 'rejected' && order.status === 'pending') || (idx >= 0 && FLOW[idx + 1] === target);
      if (!valid) fail(400, `Cannot move order from ${order.status} to ${target}`);
      const now = new Date().toISOString();
      const patch = {
        status: target,
        updated_at: now,
        status_history: [...(order.status_history || []), { status: target, at: now }],
      };
      if (target === 'rejected') patch.reject_reason = clean(b.reason, 200) || 'Unavailable';
      const { data, error } = await supabase.from('orders').update(patch).eq('id', order.id).eq('status', order.status).select().single();
      if (error || !data) fail(409, 'Order was updated by someone else. Refresh and try again.');

      if (target === 'rejected' || target === 'delivered') {
        try {
          if (target === 'rejected') await rejectSideEffects(supabase, order.id);
          else await completeDelivery(supabase, data);
        } catch (e) {
          // A dependent step failed: put the order back so nothing is half-done, and tell the caller.
          console.error(`order ${order.id} ${target} side effects failed:`, e);
          const { error: re } = await supabase
            .from('orders')
            .update({ status: order.status, status_history: order.status_history || [], reject_reason: order.reject_reason ?? null, updated_at: order.updated_at })
            .eq('id', order.id)
            .eq('status', target);
          if (re) console.error('order revert failed:', re);
          fail(500, 'The order could not be updated completely and was left unchanged. Please try again.');
        }
      }
      const labels = {
        accepted: 'was accepted',
        preparing: 'is being prepared',
        ready: 'is ready',
        picked_up: 'was picked up',
        on_the_way: 'is on the way',
        delivered: 'was delivered. Enjoy!',
        rejected: `was rejected: ${patch.reject_reason || ''}`,
      };
      await notify(order.customer_id, `Order ${order.code}`, `Your order ${labels[target]}`, `/orders/${order.id}`);
      return res.status(200).json(data);
    }
  }

  // Reviews of the Livreur's own restaurants (reviewer shown by first name only).
  if (r === 'reviews' && m === 'GET') {
    const { data, error } = await supabase
      .from('reviews')
      .select('id,restaurant_id,rating,comment,created_at,profiles(full_name),orders(code)')
      .in('restaurant_id', safeIds)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw error;
    return res.status(200).json(
      (data || []).map((x) => ({
        id: x.id,
        restaurant_id: x.restaurant_id,
        rating: x.rating,
        comment: x.comment,
        created_at: x.created_at,
        reviewer: String(x.profiles?.full_name || '').trim().split(/\s+/)[0] || null,
        order_code: x.orders?.code ?? null,
      }))
    );
  }

  // Live location: the Livreur app posts its position only while one of its orders is on the way.
  if (r === 'location' && m === 'PUT') {
    rateLimit(req, 'driver-loc', 20, 60_000);
    const { data: order } = await supabase.from('orders').select('id,status,restaurant_id').eq('id', int(b.order_id, { min: 1, name: 'order' })).maybeSingle();
    if (!order) fail(404, 'Order not found');
    assertRestaurant(order.restaurant_id);
    if (!['picked_up', 'on_the_way'].includes(order.status)) fail(400, 'Location is shared only while the order is being delivered');
    const lat = num(b.lat, { min: -90, max: 90, name: 'latitude' });
    const lng = num(b.lng, { min: -180, max: 180, name: 'longitude' });
    if (lat === null || lng === null) fail(400, 'Invalid position');
    const { error } = await supabase
      .from('driver_locations')
      .upsert({ order_id: order.id, livreur_id: user.id, lat, lng, updated_at: new Date().toISOString() });
    if (error) throw error;
    return res.status(200).json({ ok: true });
  }

  if (r === 'analytics') {
    const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const [{ data: orders }, { data: offers }, { data: rests }] = await Promise.all([
      supabase.from('orders').select('*, order_items(*)').in('restaurant_id', safeIds).gte('created_at', since),
      supabase.from('offers').select('id,title,views,orders_count,restaurant_id').in('restaurant_id', safeIds),
      supabase.from('restaurants').select('id,name').in('id', safeIds),
    ]);
    const series = daySeries(days);
    const map = Object.fromEntries(series.map((d) => [d.date, d]));
    const best = {};
    const perRest = Object.fromEntries(rests.map((x) => [x.id, { name: x.name, orders: 0, revenue: 0 }]));
    for (const o of orders) {
      const d = map[dayKey(o.created_at)];
      if (d) d.orders += 1;
      if (perRest[o.restaurant_id]) perRest[o.restaurant_id].orders += 1;
      if (o.status === 'delivered') {
        if (d) {
          d.delivered += 1;
          d.revenue += o.total;
          d.commission += o.commission;
        }
        if (perRest[o.restaurant_id]) perRest[o.restaurant_id].revenue += o.total;
      }
      if (!['rejected', 'cancelled'].includes(o.status)) {
        for (const it of o.order_items) {
          best[it.title] = best[it.title] || { title: it.title, qty: 0, revenue: 0 };
          best[it.title].qty += it.quantity;
          best[it.title].revenue += it.line_total;
        }
      }
    }
    const delivered = orders.filter((o) => o.status === 'delivered');
    const views = offers.reduce((s, o) => s + (o.views || 0), 0);
    const totalOrdersLifetime = offers.reduce((s, o) => s + (o.orders_count || 0), 0);
    return res.status(200).json({
      days: series,
      totals: {
        orders: orders.length,
        delivered: delivered.length,
        revenue: delivered.reduce((s, o) => s + o.total, 0),
        earnings: delivered.reduce((s, o) => s + o.livreur_earnings, 0),
        commission: delivered.reduce((s, o) => s + o.commission, 0),
        views,
        conversion: views ? Math.round((totalOrdersLifetime / views) * 1000) / 10 : 0,
        acceptance: orders.length ? Math.round((orders.filter((o) => !['rejected', 'pending'].includes(o.status)).length / orders.length) * 100) : 0,
      },
      best: Object.values(best).sort((a, b2) => b2.qty - a.qty).slice(0, 8),
      restaurants: Object.values(perRest).sort((a, b2) => b2.revenue - a.revenue),
      offers: offers
        .map((o) => ({ title: o.title, views: o.views, orders: o.orders_count, conversion: o.views ? Math.round((o.orders_count / o.views) * 1000) / 10 : 0 }))
        .sort((a, b2) => b2.views - a.views)
        .slice(0, 10),
    });
  }

  if (r === 'subscription') {
    if (m === 'GET') {
      const [{ data }, settings] = await Promise.all([
        supabase.from('subscriptions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        getSettings(),
      ]);
      return res.status(200).json({
        subscriptions: data,
        plan: profile.plan,
        price: settings.subscription_price,
        commission_pct: Number(settings.commission_pct),
        pro_commission_pct: Number(settings.pro_commission_pct),
        featured_fee: settings.featured_fee,
        sponsored_fee: settings.sponsored_fee,
      });
    }
    if (m === 'POST') {
      const { data: open } = await supabase.from('subscriptions').select('id').eq('user_id', user.id).in('status', ['pending', 'active']);
      if (open && open.length) fail(400, 'You already have a pending or active subscription');
      const settings = await getSettings();
      const { data, error } = await supabase
        .from('subscriptions')
        .insert({ user_id: user.id, plan: 'pro', price: settings.subscription_price, status: 'pending' })
        .select()
        .single();
      if (error) throw error;
      return res.status(201).json(data);
    }
  }

  fail(400, 'Unknown resource');
});
