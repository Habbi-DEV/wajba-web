import assert from 'node:assert/strict';
import { test } from 'node:test';

// _lib.js builds a Supabase client at import time; dummy values are enough (no request is made).
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'test-key';

const ops = await import('../api/_livreurOps.js');
const authz = await import('../api/_authz.js');
const { makeDb } = await import('./fakeDb.js');

// ---------------------------------------------------------------- account status model
test('authz: pending accounts may read but not mutate; active may do both', () => {
  assert.equal(authz.needsActiveAccount('GET'), false);
  for (const m of ['POST', 'PUT', 'DELETE', 'put']) assert.equal(authz.needsActiveAccount(m), true, m);
  assert.equal(authz.isActiveProfile({ status: 'active' }), true);
  assert.equal(authz.isActiveProfile({ status: 'pending' }), false);
  assert.equal(authz.isActiveProfile({ status: 'suspended' }), false);
  assert.equal(authz.isActiveProfile(null), false);
});

// ---------------------------------------------------------------- restaurant creation
const rest = { name: 'Chez Ali' };

test('createRestaurant: success creates restaurant + owner permission + zones', async () => {
  const db = makeDb();
  const r = await ops.createRestaurant(db, { row: rest, ownerId: 'u1', zones: [{ wilaya_id: 16, extra_fee: 100 }] });
  assert.equal(db.tables.restaurants.length, 1);
  assert.equal(db.tables.restaurant_permissions[0].role, 'owner');
  assert.equal(db.tables.delivery_zones.length, 1);
  assert.equal(r.status, 'pending');
});

test('createRestaurant: permission insert fails → restaurant removed, error thrown', async () => {
  const db = makeDb({}, { fails: [{ table: 'restaurant_permissions', op: 'insert' }] });
  await assert.rejects(() => ops.createRestaurant(db, { row: rest, ownerId: 'u1', zones: [] }), (e) => e.status === 500);
  assert.equal(db.tables.restaurants.length, 0, 'orphan restaurant left behind');
});

test('createRestaurant: zones insert fails → permission AND restaurant removed', async () => {
  const db = makeDb({}, { fails: [{ table: 'delivery_zones', op: 'insert' }] });
  await assert.rejects(() => ops.createRestaurant(db, { row: rest, ownerId: 'u1', zones: [{ wilaya_id: 16 }] }), (e) => e.status === 500);
  assert.equal(db.tables.restaurants.length, 0);
  assert.equal(db.tables.restaurant_permissions.length, 0);
});

test('createRestaurant: invalid zone is rejected before anything is written', async () => {
  const db = makeDb();
  await assert.rejects(() => ops.createRestaurant(db, { row: rest, ownerId: 'u1', zones: [{ wilaya_id: 999 }] }), (e) => e.status === 400);
  assert.equal(db.log.length, 0, 'no database call may happen before validation passes');
});

// ---------------------------------------------------------------- zones / images replacement
test('saveZones: failed insert restores the previous zones', async () => {
  const db = makeDb({ delivery_zones: [{ id: 1, restaurant_id: 7, wilaya_id: 16, extra_fee: 0 }] }, { fails: [{ table: 'delivery_zones', op: 'insert', times: 1 }] });
  await assert.rejects(() => ops.saveZones(db, 7, [{ wilaya_id: 31, extra_fee: 50 }]), (e) => e.status === 500);
  assert.deepEqual(db.tables.delivery_zones.map((z) => z.wilaya_id), [16]);
});

test('saveZones: failed delete changes nothing and fails', async () => {
  const db = makeDb({ delivery_zones: [{ id: 1, restaurant_id: 7, wilaya_id: 16, extra_fee: 0 }] }, { fails: [{ table: 'delivery_zones', op: 'delete' }] });
  await assert.rejects(() => ops.saveZones(db, 7, [{ wilaya_id: 31 }]), (e) => e.status === 500);
  assert.equal(db.tables.delivery_zones.length, 1);
});

test('saveZones: non-array input leaves zones untouched', async () => {
  const db = makeDb({ delivery_zones: [{ id: 1, restaurant_id: 7, wilaya_id: 16, extra_fee: 0 }] });
  await ops.saveZones(db, 7, undefined);
  assert.equal(db.tables.delivery_zones.length, 1);
});

test('createOffer: image insert fails → offer removed, error thrown', async () => {
  const db = makeDb({}, { fails: [{ table: 'offer_images', op: 'insert' }] });
  await assert.rejects(() => ops.createOffer(db, { row: { title: 'Menu' }, images: ['https://x/a.jpg'] }), (e) => e.status === 500);
  assert.equal(db.tables.offers.length, 0);
});

test('saveImages: failed insert restores the previous images', async () => {
  const db = makeDb({ offer_images: [{ id: 1, offer_id: 3, url: 'old.jpg', sort: 0 }] }, { fails: [{ table: 'offer_images', op: 'insert', times: 1 }] });
  await assert.rejects(() => ops.saveImages(db, 3, ['new.jpg']), (e) => e.status === 500);
  assert.deepEqual(db.tables.offer_images.map((i) => i.url), ['old.jpg']);
});

// ---------------------------------------------------------------- delivery / commission
const order = { id: 10, livreur_id: 'u1', restaurant_id: 2, commission: 120, commission_rate: 10 };
const seedDelivery = () => ({
  order_items: [{ id: 1, order_id: 10, offer_id: 5, quantity: 2 }],
  offers: [{ id: 5, stock: 8, orders_count: 3 }],
});

test('completeDelivery: first run writes ONE commission and bumps the counter', async () => {
  const db = makeDb(seedDelivery(), { unique: { commissions: ['order_id'] } });
  const r = await ops.completeDelivery(db, order);
  assert.equal(r.alreadyDone, false);
  assert.equal(db.tables.commissions.length, 1);
  assert.equal(db.tables.commissions[0].amount, 120);
  assert.equal(db.tables.offers[0].orders_count, 5);
});

test('completeDelivery: retry is safe — no second commission, no double count', async () => {
  const db = makeDb(seedDelivery(), { unique: { commissions: ['order_id'] } });
  await ops.completeDelivery(db, order);
  const again = await ops.completeDelivery(db, order);
  assert.equal(again.alreadyDone, true);
  assert.equal(db.tables.commissions.length, 1);
  assert.equal(db.tables.offers[0].orders_count, 5);
});

test('completeDelivery: commission failure is thrown (never reported as success)', async () => {
  const db = makeDb(seedDelivery(), { unique: { commissions: ['order_id'] }, fails: [{ table: 'commissions', op: 'insert', error: { message: 'db down' } }] });
  await assert.rejects(() => ops.completeDelivery(db, order), /commission/);
  assert.equal(db.tables.offers[0].orders_count, 3, 'counter must not move when the commission failed');
});

test('completeDelivery: a failing statistics counter does not fail the delivery', async () => {
  const db = makeDb(seedDelivery(), { unique: { commissions: ['order_id'] }, fails: [{ table: 'offers', op: 'update' }] });
  const r = await ops.completeDelivery(db, order);
  assert.equal(r.alreadyDone, false);
  assert.equal(db.tables.commissions.length, 1);
});

// ---------------------------------------------------------------- stock / reject
test('adjustCounter: retries when the value changed under it (compare-and-set)', async () => {
  const db = makeDb({ offers: [{ id: 5, stock: 10 }] });
  // simulate a concurrent writer: bump stock right after our first read
  const realFrom = db.from;
  let raced = false;
  db.from = (t) => {
    const b = realFrom(t);
    if (t === 'offers' && !raced) {
      const origMaybe = b.maybeSingle.bind(b);
      b.maybeSingle = () => {
        const p = origMaybe();
        if (!raced) { raced = true; db.tables.offers[0].stock = 15; }
        return p;
      };
    }
    return b;
  };
  const after = await ops.adjustCounter(db, 'offers', 5, 'stock', 2);
  assert.equal(after, 17, 'must build on the concurrent change, not overwrite it');
  assert.equal(db.tables.offers[0].stock, 17);
});

test('adjustCounter: never goes below the minimum', async () => {
  const db = makeDb({ offers: [{ id: 5, stock: 1 }] });
  assert.equal(await ops.adjustCounter(db, 'offers', 5, 'stock', -4, { min: 0 }), 0);
});

test('rejectSideEffects: gives coupon + stock back', async () => {
  const db = makeDb({
    order_items: [{ id: 1, order_id: 10, offer_id: 5, quantity: 2 }],
    offers: [{ id: 5, stock: 3 }],
    coupon_redemptions: [{ id: 1, coupon_id: 9, order_id: 10, user_id: 'c1' }],
    coupons: [{ id: 9, used_count: 4 }],
  });
  await ops.rejectSideEffects(db, 10);
  assert.equal(db.tables.offers[0].stock, 5);
  assert.equal(db.tables.coupons[0].used_count, 3);
  assert.equal(db.tables.coupon_redemptions.length, 0);
});

test('rejectSideEffects: stock failure → coupon is put back (all or nothing)', async () => {
  const db = makeDb(
    {
      order_items: [{ id: 1, order_id: 10, offer_id: 5, quantity: 2 }],
      offers: [{ id: 5, stock: 3 }],
      coupon_redemptions: [{ id: 1, coupon_id: 9, order_id: 10, user_id: 'c1' }],
      coupons: [{ id: 9, used_count: 4 }],
    },
    { fails: [{ table: 'offers', op: 'update' }] }
  );
  await assert.rejects(() => ops.rejectSideEffects(db, 10));
  assert.equal(db.tables.coupons[0].used_count, 4, 'coupon counter must be restored');
  assert.equal(db.tables.coupon_redemptions.length, 1, 'redemption must be restored');
  assert.equal(db.tables.offers[0].stock, 3);
});

test('restoreStock: second item fails → first item is taken back', async () => {
  const db = makeDb(
    {
      order_items: [
        { id: 1, order_id: 10, offer_id: 5, quantity: 2 },
        { id: 2, order_id: 10, offer_id: 6, quantity: 1 },
      ],
      offers: [{ id: 5, stock: 3 }, { id: 6, stock: 3 }],
    },
    { fails: [] }
  );
  // fail only the update touching offer 6
  const realFrom = db.from;
  db.from = (t) => {
    const b = realFrom(t);
    if (t !== 'offers') return b;
    const upd = b.update.bind(b);
    b.update = (patch) => {
      const x = upd(patch);
      const eq = x.eq.bind(x);
      x.eq = (c, v) => {
        if (c === 'id' && v === 6) x.then = (res) => Promise.resolve({ data: null, error: { message: 'boom' } }).then(res);
        return eq(c, v);
      };
      return x;
    };
    return b;
  };
  await assert.rejects(() => ops.restoreStock(db, 10));
  assert.equal(db.tables.offers[0].stock, 3, 'item 5 must be back to its original value');
});
