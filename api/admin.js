import { supabase, handle, fail, requireRole, clean, int, num, notify, FLOW, daySeries, dayKey } from './_lib.js';

export default handle(async (req, res) => {
  const { user } = await requireRole(req, ['admin']);
  const r = req.query.r;
  const m = req.method;
  const b = req.body || {};

  if (r === 'overview') {
    const since = new Date(Date.now() - 14 * 86400000).toISOString();
    const [{ data: profiles }, { data: rests }, { data: offers }, { data: orders }, { data: comms }, { data: subs }, { data: recent }, { data: complaints }] =
      await Promise.all([
        supabase.from('profiles').select('role,status,plan'),
        supabase.from('restaurants').select('id,name,status'),
        supabase.from('offers').select('id,moderation,active'),
        supabase.from('orders').select('status,total,commission,restaurant_id'),
        supabase.from('commissions').select('amount,status'),
        supabase.from('subscriptions').select('status,price'),
        supabase.from('orders').select('created_at,status,total,commission').gte('created_at', since),
        supabase.from('complaints').select('status'),
      ]);
    const series = daySeries(14);
    const map = Object.fromEntries(series.map((d) => [d.date, d]));
    for (const o of recent) {
      const d = map[dayKey(o.created_at)];
      if (!d) continue;
      d.orders += 1;
      if (o.status === 'delivered') {
        d.revenue += o.total;
        d.commission += o.commission;
      }
    }
    const byStatus = {};
    for (const o of orders) byStatus[o.status] = (byStatus[o.status] || 0) + 1;
    const delivered = orders.filter((o) => o.status === 'delivered');
    const perRest = {};
    for (const o of delivered) perRest[o.restaurant_id] = (perRest[o.restaurant_id] || 0) + o.total;
    const top = rests
      .map((x) => ({ name: x.name, revenue: perRest[x.id] || 0 }))
      .sort((a, c) => c.revenue - a.revenue)
      .slice(0, 5);
    return res.status(200).json({
      users: {
        customers: profiles.filter((p) => p.role === 'customer').length,
        livreurs: profiles.filter((p) => p.role === 'livreur').length,
        pending_livreurs: profiles.filter((p) => p.role === 'livreur' && p.status === 'pending').length,
        suspended: profiles.filter((p) => p.status === 'suspended').length,
        premium: profiles.filter((p) => p.plan === 'premium').length,
      },
      restaurants: { total: rests.length, pending: rests.filter((x) => x.status === 'pending').length },
      offers: { total: offers.length, pending: offers.filter((o) => o.moderation === 'pending').length, live: offers.filter((o) => o.active && o.moderation === 'approved').length },
      orders: { total: orders.length, byStatus },
      gmv: delivered.reduce((s, o) => s + o.total, 0),
      commission: {
        due: comms.filter((c) => c.status === 'due').reduce((s, c) => s + c.amount, 0),
        paid: comms.filter((c) => c.status === 'paid').reduce((s, c) => s + c.amount, 0),
      },
      subscriptions: { active: subs.filter((s) => s.status === 'active').length, pending: subs.filter((s) => s.status === 'pending').length, mrr: subs.filter((s) => s.status === 'active').reduce((a, s) => a + s.price, 0) },
      complaints_open: complaints.filter((c) => c.status === 'open').length,
      days: series,
      top,
    });
  }

  if (r === 'users') {
    if (m === 'GET') {
      let q = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(500);
      if (req.query.role) q = q.eq('role', req.query.role);
      const { data, error } = await q;
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      if (b.id === user.id) fail(400, 'You cannot modify your own admin account here');
      const patch = {};
      if (b.status) {
        if (!['active', 'pending', 'suspended'].includes(b.status)) fail(400, 'Invalid status');
        patch.status = b.status;
      }
      if (b.plan) {
        if (!['free', 'premium', 'pro'].includes(b.plan)) fail(400, 'Invalid plan');
        patch.plan = b.plan;
      }
      const { data, error } = await supabase.from('profiles').update(patch).eq('id', b.id).select().single();
      if (error) throw error;
      if (b.status === 'active') await notify(b.id, 'Account approved', 'Your account is active. Welcome to Wajba!', data.role === 'livreur' ? '/livreur' : '/');
      if (b.status === 'suspended') await notify(b.id, 'Account suspended', 'Contact support for details.', '/support');
      return res.status(200).json(data);
    }
  }

  if (r === 'restaurants') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('restaurants')
        .select('*, profiles!owner_id(full_name,email,phone), delivery_zones(wilaya_id)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const patch = {};
      if (b.status) {
        if (!['approved', 'rejected', 'pending'].includes(b.status)) fail(400, 'Invalid status');
        patch.status = b.status;
        patch.admin_note = clean(b.admin_note, 300);
      }
      if (b.sponsored !== undefined) patch.sponsored = Boolean(b.sponsored);
      if (b.active !== undefined) patch.active = Boolean(b.active);
      const { data, error } = await supabase.from('restaurants').update(patch).eq('id', Number(b.id)).select().single();
      if (error) throw error;
      if (b.status) await notify(data.owner_id, `Restaurant ${b.status}`, `${data.name}: ${b.status}${patch.admin_note ? ` — ${patch.admin_note}` : ''}`, '/livreur/restaurants');
      return res.status(200).json(data);
    }
  }

  if (r === 'offers') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('offers')
        .select('*, restaurants(id,name,owner_id), categories(name_en,name_fr,name_ar,icon)')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const patch = {};
      if (b.moderation) {
        if (!['approved', 'rejected', 'pending'].includes(b.moderation)) fail(400, 'Invalid moderation status');
        patch.moderation = b.moderation;
      }
      if (b.featured !== undefined) {
        patch.featured = Boolean(b.featured);
        if (b.featured) patch.featured_request = false;
      }
      if (b.active !== undefined) patch.active = Boolean(b.active);
      const { data, error } = await supabase.from('offers').update(patch).eq('id', Number(b.id)).select('*, restaurants(owner_id)').single();
      if (error) throw error;
      if (b.moderation) await notify(data.restaurants?.owner_id, `Offer ${b.moderation}`, data.title, '/livreur/offers');
      return res.status(200).json(data);
    }
    if (m === 'DELETE') {
      const { error } = await supabase.from('offers').delete().eq('id', Number(req.query.id));
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'orders') {
    if (m === 'GET') {
      let q = supabase.from('orders').select('*, order_items(*), restaurants!restaurant_id(id,name)').order('created_at', { ascending: false }).limit(300);
      if (req.query.status) q = q.eq('status', req.query.status);
      const { data, error } = await q;
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const { data: order } = await supabase.from('orders').select('*').eq('id', Number(b.id)).single();
      if (!['cancelled', ...FLOW, 'rejected'].includes(b.status)) fail(400, 'Invalid status');
      if (order.status === 'delivered') fail(400, 'Delivered orders are final');
      const now = new Date().toISOString();
      const { data, error } = await supabase
        .from('orders')
        .update({ status: b.status, updated_at: now, status_history: [...(order.status_history || []), { status: b.status, at: now, by: 'admin' }] })
        .eq('id', order.id)
        .select()
        .single();
      if (error) throw error;
      if (['cancelled', 'rejected'].includes(b.status) && !['cancelled', 'rejected'].includes(order.status)) {
        const { data: items } = await supabase.from('order_items').select('offer_id,quantity').eq('order_id', order.id);
        for (const it of items || []) {
          if (!it.offer_id) continue;
          const { data: o } = await supabase.from('offers').select('stock').eq('id', it.offer_id).maybeSingle();
          if (o) await supabase.from('offers').update({ stock: o.stock + it.quantity }).eq('id', it.offer_id);
        }
      }
      if (b.status === 'delivered') {
        await supabase.from('commissions').insert({ order_id: order.id, livreur_id: order.livreur_id, restaurant_id: order.restaurant_id, amount: order.commission, rate: order.commission_rate, status: 'due' });
      }
      await notify(order.customer_id, `Order ${order.code}`, `Status updated by support: ${b.status}`, `/orders/${order.id}`);
      await notify(order.livreur_id, `Order ${order.code}`, `Status updated by admin: ${b.status}`, '/livreur/orders');
      return res.status(200).json(data);
    }
  }

  if (r === 'categories') {
    const row = () => {
      const x = {
        slug: clean(b.slug, 40)?.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
        name_en: clean(b.name_en, 40),
        name_fr: clean(b.name_fr, 40),
        name_ar: clean(b.name_ar, 40),
        icon: clean(b.icon, 8) || '🍽️',
        sort: int(b.sort ?? 0, { min: 0, max: 999, name: 'sort' }),
        active: b.active !== false,
      };
      if (!x.slug || !x.name_en || !x.name_fr || !x.name_ar) fail(400, 'Slug and all three names are required');
      return x;
    };
    if (m === 'GET') {
      const { data, error } = await supabase.from('categories').select('*').order('sort');
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      const { data, error } = await supabase.from('categories').insert(row()).select().single();
      if (error) fail(400, error.message.includes('duplicate') ? 'Slug already exists' : error.message);
      return res.status(201).json(data);
    }
    if (m === 'PUT') {
      const { data, error } = await supabase.from('categories').update(row()).eq('id', Number(b.id)).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'DELETE') {
      const { count } = await supabase.from('offers').select('id', { count: 'exact', head: true }).eq('category_id', Number(req.query.id));
      if (count) fail(400, `This category is used by ${count} offers. Deactivate it instead.`);
      await supabase.from('categories').delete().eq('id', Number(req.query.id));
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'coupons') {
    const row = () => {
      const code = String(clean(b.code, 30) || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (code.length < 3) fail(400, 'Code must be at least 3 characters (A-Z, 0-9)');
      const kind = b.kind === 'fixed' ? 'fixed' : 'percent';
      const value = int(b.value, { min: 1, max: kind === 'percent' ? 100 : 100000, name: 'value' });
      const date = (v, name) => {
        if (!v) return null;
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) fail(400, `Invalid ${name}`);
        return d.toISOString();
      };
      return {
        code,
        kind,
        value,
        max_discount: kind === 'percent' && b.max_discount ? int(b.max_discount, { min: 1, max: 100000, name: 'max discount' }) : null,
        min_subtotal: int(b.min_subtotal ?? 0, { min: 0, max: 1000000, name: 'minimum order' }),
        max_uses: b.max_uses ? int(b.max_uses, { min: 1, max: 1000000, name: 'max uses' }) : null,
        starts_at: date(b.starts_at, 'start date'),
        expires_at: date(b.expires_at, 'expiry date'),
        active: b.active !== false,
      };
    };
    if (m === 'GET') {
      const { data, error } = await supabase.from('coupons').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      const { data, error } = await supabase.from('coupons').insert(row()).select().single();
      if (error) fail(error.code === '23505' ? 409 : 400, error.code === '23505' ? 'This code already exists' : error.message);
      return res.status(201).json(data);
    }
    if (m === 'PUT') {
      // Only the on/off switch is editable: amounts of a coupon already in use never change.
      const { data, error } = await supabase.from('coupons').update({ active: b.active === true }).eq('id', Number(b.id)).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'DELETE') {
      const { data: c } = await supabase.from('coupons').select('used_count').eq('id', Number(req.query.id)).maybeSingle();
      if (c && c.used_count > 0) fail(400, 'This coupon was already used. Deactivate it instead.');
      await supabase.from('coupons').delete().eq('id', Number(req.query.id));
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'banners') {
    const row = () => {
      const x = {
        title: clean(b.title, 80),
        subtitle: clean(b.subtitle, 160),
        image_url: clean(b.image_url, 500),
        link: clean(b.link, 200) || '/search',
        sort: int(b.sort ?? 0, { min: 0, max: 999, name: 'sort' }),
        active: b.active !== false,
      };
      if (!x.title || !x.image_url) fail(400, 'Title and image are required');
      if (!x.link.startsWith('/')) fail(400, 'Link must be an internal path starting with /');
      return x;
    };
    if (m === 'GET') {
      const { data, error } = await supabase.from('banners').select('*').order('sort');
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'POST') {
      const { data, error } = await supabase.from('banners').insert(row()).select().single();
      if (error) throw error;
      return res.status(201).json(data);
    }
    if (m === 'PUT') {
      const { data, error } = await supabase.from('banners').update(row()).eq('id', Number(b.id)).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'DELETE') {
      await supabase.from('banners').delete().eq('id', Number(req.query.id));
      return res.status(200).json({ ok: true });
    }
  }

  if (r === 'commissions') {
    if (m === 'GET') {
      const { data, error } = await supabase
        .from('commissions')
        .select('*, restaurants(name), profiles(full_name,email), orders(code,total)')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const { data, error } = await supabase
        .from('commissions')
        .update({ status: b.status === 'due' ? 'due' : 'paid', paid_at: b.status === 'due' ? null : new Date().toISOString() })
        .eq('id', Number(b.id))
        .select()
        .single();
      if (error) throw error;
      return res.status(200).json(data);
    }
  }

  if (r === 'subscriptions') {
    if (m === 'GET') {
      const { data, error } = await supabase.from('subscriptions').select('*, profiles(full_name,email)').order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      if (!['active', 'cancelled', 'expired'].includes(b.status)) fail(400, 'Invalid status');
      const patch = { status: b.status };
      if (b.status === 'active') {
        patch.starts_at = new Date().toISOString();
        patch.ends_at = new Date(Date.now() + 30 * 86400000).toISOString();
      }
      const { data, error } = await supabase.from('subscriptions').update(patch).eq('id', Number(b.id)).select().single();
      if (error) throw error;
      await supabase.from('profiles').update({ plan: b.status === 'active' ? 'pro' : 'free' }).eq('id', data.user_id);
      await notify(data.user_id, `Subscription ${b.status}`, b.status === 'active' ? 'Pro plan active: reduced commission for 30 days.' : 'Your Pro subscription ended.', '/livreur/plan');
      return res.status(200).json(data);
    }
  }

  if (r === 'complaints') {
    if (m === 'GET') {
      const { data, error } = await supabase.from('complaints').select('*, profiles(full_name,email,phone), orders(code)').order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const patch = { status: b.status === 'open' ? 'open' : 'resolved', response: clean(b.response, 1000) };
      const { data, error } = await supabase.from('complaints').update(patch).eq('id', Number(b.id)).select().single();
      if (error) throw error;
      await notify(data.user_id, `Support: ${data.subject}`, patch.response || `Ticket ${patch.status}`, '/support');
      return res.status(200).json(data);
    }
  }

  if (r === 'settings') {
    if (m === 'GET') {
      const { data, error } = await supabase.from('platform_settings').select('*').eq('id', 1).single();
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (m === 'PUT') {
      const patch = {
        commission_pct: num(b.commission_pct, { min: 0, max: 50, name: 'commission' }),
        pro_commission_pct: num(b.pro_commission_pct, { min: 0, max: 50, name: 'pro commission' }),
        subscription_price: int(b.subscription_price, { min: 0, max: 100000, name: 'subscription price' }),
        featured_fee: int(b.featured_fee, { min: 0, max: 100000, name: 'featured fee' }),
        sponsored_fee: int(b.sponsored_fee, { min: 0, max: 100000, name: 'sponsored fee' }),
        premium_price: int(b.premium_price, { min: 0, max: 100000, name: 'premium price' }),
        premium_delivery_discount_pct: int(b.premium_delivery_discount_pct, { min: 0, max: 100, name: 'premium discount' }),
        max_pending_orders: int(b.max_pending_orders, { min: 1, max: 20, name: 'max pending orders' }),
        auto_approve_offers: Boolean(b.auto_approve_offers),
        maintenance: Boolean(b.maintenance),
        support_phone: clean(b.support_phone, 20),
        support_email: clean(b.support_email, 80),
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await supabase.from('platform_settings').update(patch).eq('id', 1).select().single();
      if (error) throw error;
      return res.status(200).json(data);
    }
  }

  fail(400, 'Unknown resource');
});
