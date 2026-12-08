import assert from 'node:assert/strict';
import { test } from 'node:test';

process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-key';

const lib = await import('../api/_lib.js');
const { default: handler } = await import('../api/livreur.js');
const { makeDb } = await import('./fakeDb.js');

/** Runs the real handler against an in-memory database. `who` is the signed-in profile. */
async function call({ who, seed = {}, opts = {}, method = 'GET', query = {}, body = {} }) {
  const db = makeDb(
    {
      profiles: [who],
      restaurant_permissions: [{ restaurant_id: 1, user_id: who.id, role: 'owner' }],
      ...seed,
    },
    { unique: { commissions: ['order_id'] }, ...opts }
  );
  lib.supabase.from = db.from;
  lib.supabase.auth.getUser = async () => ({ data: { user: { id: who.id, email: 'x@y.z', user_metadata: {} } }, error: null });
  let status = 200;
  let json;
  const res = {
    setHeader() {},
    status(c) { status = c; return res; },
    json(j) { json = j; return res; },
    end() { return res; },
  };
  const req = { method, query, body, headers: { authorization: 'Bearer t', 'x-forwarded-for': `ip-${Math.random()}` } };
  await handler(req, res);
  return { status, json, db };
}
const livreur = (status) => ({ id: 'L1', role: 'livreur', status, full_name: 'Test', plan: 'free' });
const baseOrder = (status, extra = {}) => ({
  id: 10, code: 'WJ-10', customer_id: 'C1', restaurant_id: 1, livreur_id: 'L1', status,
  status_history: [{ status: 'pending', at: 't0' }], commission: 100, commission_rate: 10, total: 1000, ...extra,
});

test('suspended account is refused everywhere', async () => {
  const r = await call({ who: livreur('suspended'), query: { r: 'restaurants' } });
  assert.equal(r.status, 403);
});

test('pending account can READ (empty data) but cannot MUTATE', async () => {
  const get = await call({ who: livreur('pending'), query: { r: 'restaurants' } });
  assert.equal(get.status, 200);
  const mutations = [
    { method: 'POST', query: { r: 'restaurants' }, body: {} },
    { method: 'PUT', query: { r: 'restaurants' }, body: { id: 1, toggle_active: false } },
    { method: 'DELETE', query: { r: 'restaurants', id: '1' } },
    { method: 'POST', query: { r: 'products' }, body: {} },
    { method: 'DELETE', query: { r: 'products', id: '1' } },
    { method: 'POST', query: { r: 'offers' }, body: {} },
    { method: 'PUT', query: { r: 'offers' }, body: { id: 1, quick: true, stock: 99 } },
    { method: 'DELETE', query: { r: 'offers', id: '1' } },
    { method: 'PUT', query: { r: 'orders' }, body: { id: 10, status: 'accepted' } },
    { method: 'PUT', query: { r: 'location' }, body: { order_id: 10, lat: 36, lng: 3 } },
    { method: 'POST', query: { r: 'subscription' }, body: {} },
  ];
  for (const m of mutations) {
    const r = await call({ who: livreur('pending'), seed: { orders: [baseOrder('pending')] }, ...m });
    assert.equal(r.status, 403, `${m.method} ${m.query.r} must be refused for a pending account`);
    assert.match(r.json.error, /awaiting admin approval/);
  }
});

test('pending account cannot change an order even if it has a permission row', async () => {
  const r = await call({ who: livreur('pending'), seed: { orders: [baseOrder('pending')] }, method: 'PUT', query: { r: 'orders' }, body: { id: 10, status: 'accepted' } });
  assert.equal(r.status, 403);
  assert.equal(r.db.tables.orders[0].status, 'pending');
});

test('a customer cannot use the livreur API', async () => {
  const r = await call({ who: { id: 'C1', role: 'customer', status: 'active' }, query: { r: 'orders' } });
  assert.equal(r.status, 403);
});

// ------------------------------------------------------------------ GPS
const loc = (over = {}) => ({ method: 'PUT', query: { r: 'location' }, body: { order_id: 10, lat: 36.7, lng: 3.05, ...over } });

test('GPS: stores the position for the caller and confirms { ok: true }', async () => {
  const r = await call({ who: livreur('active'), seed: { orders: [baseOrder('on_the_way')] }, ...loc() });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.equal(r.db.tables.driver_locations[0].livreur_id, 'L1');
  assert.equal(r.db.tables.driver_locations[0].order_id, 10);
});

test("GPS: refuses an order of another livreur's restaurant", async () => {
  const r = await call({ who: livreur('active'), seed: { orders: [baseOrder('on_the_way', { restaurant_id: 2 })] }, ...loc() });
  assert.equal(r.status, 403);
  assert.equal((r.db.tables.driver_locations || []).length, 0);
});

test('GPS: refuses when the order is not being delivered', async () => {
  for (const st of ['pending', 'accepted', 'preparing', 'ready', 'delivered', 'rejected', 'cancelled']) {
    const r = await call({ who: livreur('active'), seed: { orders: [baseOrder(st)] }, ...loc() });
    assert.equal(r.status, 400, st);
  }
});

test('GPS: validates coordinates', async () => {
  for (const bad of [{ lat: 91 }, { lng: 181 }, { lat: 'abc' }, { lat: null }, { order_id: 'x' }]) {
    const r = await call({ who: livreur('active'), seed: { orders: [baseOrder('on_the_way')] }, ...loc(bad) });
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
});

test('GPS: unknown order → 404; storage error → 500 (not ok)', async () => {
  assert.equal((await call({ who: livreur('active'), seed: { orders: [] }, ...loc() })).status, 404);
  const r = await call({ who: livreur('active'), seed: { orders: [baseOrder('on_the_way')] }, opts: { fails: [{ table: 'driver_locations', op: 'upsert' }] }, ...loc() });
  assert.equal(r.status, 500);
  assert.equal(r.json.ok, undefined);
});

// ------------------------------------------------------------------ order transitions
const move = (id, status, extra = {}) => ({ method: 'PUT', query: { r: 'orders' }, body: { id, status, ...extra } });

test('orders: valid forward steps only; skipping or going back is refused', async () => {
  const ok = await call({ who: livreur('active'), seed: { orders: [baseOrder('accepted')] }, ...move(10, 'preparing') });
  assert.equal(ok.status, 200);
  assert.equal(ok.db.tables.orders[0].status, 'preparing');
  for (const [from, to] of [['pending', 'ready'], ['accepted', 'delivered'], ['ready', 'accepted'], ['delivered', 'on_the_way'], ['accepted', 'rejected'], ['cancelled', 'accepted'], ['pending', 'cancelled']]) {
    const r = await call({ who: livreur('active'), seed: { orders: [baseOrder(from)] }, ...move(10, to) });
    assert.equal(r.status, 400, `${from} -> ${to}`);
    assert.equal(r.db.tables.orders[0].status, from);
  }
});

test('orders: another livreur cannot move the order', async () => {
  const r = await call({ who: livreur('active'), seed: { orders: [baseOrder('pending', { restaurant_id: 2 })] }, ...move(10, 'accepted') });
  assert.equal(r.status, 403);
});

test('orders: delivering writes one commission; a retry creates no duplicate', async () => {
  const seed = { orders: [baseOrder('on_the_way')], order_items: [{ id: 1, order_id: 10, offer_id: 5, quantity: 1 }], offers: [{ id: 5, stock: 1, orders_count: 0 }] };
  const first = await call({ who: livreur('active'), seed, ...move(10, 'delivered') });
  assert.equal(first.status, 200);
  assert.equal(first.db.tables.commissions.length, 1);
  // same request again on the already-delivered order (client retry after a timeout)
  const db2seed = { ...seed, orders: [baseOrder('delivered')], commissions: [{ id: 1, order_id: 10, amount: 100 }] };
  const again = await call({ who: livreur('active'), seed: db2seed, ...move(10, 'delivered') });
  assert.equal(again.status, 200);
  assert.equal(again.db.tables.commissions.length, 1);
  assert.equal(again.db.tables.offers[0].orders_count, 0, 'no second counter bump');
});

test('orders: commission failure → 500 and the order goes back to on_the_way (retry possible)', async () => {
  const r = await call({
    who: livreur('active'),
    seed: { orders: [baseOrder('on_the_way')] },
    opts: { fails: [{ table: 'commissions', op: 'insert', error: { message: 'db down' } }] },
    ...move(10, 'delivered'),
  });
  assert.equal(r.status, 500);
  assert.equal(r.db.tables.orders[0].status, 'on_the_way');
  assert.equal(r.db.tables.orders[0].status_history.length, 1);
  assert.equal((r.db.tables.commissions || []).length, 0);
});

test('orders: rejecting a pending order restores stock and coupon', async () => {
  const seed = {
    orders: [baseOrder('pending')],
    order_items: [{ id: 1, order_id: 10, offer_id: 5, quantity: 2 }],
    offers: [{ id: 5, stock: 3 }],
    coupon_redemptions: [{ id: 1, coupon_id: 9, order_id: 10, user_id: 'C1' }],
    coupons: [{ id: 9, used_count: 1 }],
  };
  const r = await call({ who: livreur('active'), seed, ...move(10, 'rejected', { reason: 'Out of stock' }) });
  assert.equal(r.status, 200);
  assert.equal(r.db.tables.orders[0].reject_reason, 'Out of stock');
  assert.equal(r.db.tables.offers[0].stock, 5);
  assert.equal(r.db.tables.coupons[0].used_count, 0);
});

test('orders: rejection side-effect failure → 500, order stays pending, nothing half-restored', async () => {
  const seed = {
    orders: [baseOrder('pending')],
    order_items: [{ id: 1, order_id: 10, offer_id: 5, quantity: 2 }],
    offers: [{ id: 5, stock: 3 }],
    coupon_redemptions: [{ id: 1, coupon_id: 9, order_id: 10, user_id: 'C1' }],
    coupons: [{ id: 9, used_count: 1 }],
  };
  const r = await call({ who: livreur('active'), seed, opts: { fails: [{ table: 'offers', op: 'update' }] }, ...move(10, 'rejected', { reason: 'x' }) });
  assert.equal(r.status, 500);
  assert.equal(r.db.tables.orders[0].status, 'pending');
  assert.equal(r.db.tables.coupons[0].used_count, 1);
  assert.equal(r.db.tables.coupon_redemptions.length, 1);
  assert.equal(r.db.tables.offers[0].stock, 3);
});
