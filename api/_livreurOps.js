/**
 * Multi-step Livreur operations with explicit error handling and compensation.
 *
 * Every function takes the database client (`db`) so tests can inject a fake. A step
 * that fails is NEVER swallowed: earlier steps are undone (best effort) and an HttpError
 * is thrown, so the API cannot answer "success" for a half-written record.
 *
 * Without a PostgreSQL function these are compensating rollbacks, not true transactions;
 * supabase/migrations/20261208_harden_orders_and_privileges.sql proposes atomic RPCs
 * for the remaining windows (see the audit report).
 */
import { HttpError, clean, int } from './_lib.js';

const fail = (status, message) => {
  throw new HttpError(status, message);
};

export const isUniqueViolation = (error) => error?.code === '23505';

/** Best-effort undo: never throws (the original failure is what the caller must see). */
async function undo(label, fn) {
  try {
    const r = await fn();
    if (r?.error) console.error(`rollback failed (${label}):`, r.error);
  } catch (e) {
    console.error(`rollback failed (${label}):`, e);
  }
}

// ---- delivery zones -----------------------------------------------------------------
export function parseZones(zones) {
  if (!Array.isArray(zones)) return null;
  const rows = zones.slice(0, 58).map((z) => ({
    wilaya_id: int(z.wilaya_id, { min: 1, max: 58, name: 'zone wilaya' }),
    extra_fee: int(z.extra_fee ?? 0, { min: 0, max: 5000, name: 'zone fee' }),
  }));
  return Object.values(Object.fromEntries(rows.map((r) => [r.wilaya_id, r])));
}

/** Replaces the zones of a restaurant. Validation happens BEFORE anything is deleted; a failed insert restores the old zones. */
export async function saveZones(db, restaurantId, zones) {
  const next = parseZones(zones);
  if (next === null) return;
  const { data: old, error: readErr } = await db.from('delivery_zones').select('*').eq('restaurant_id', restaurantId);
  if (readErr) fail(500, 'Could not read the delivery zones. Nothing was changed.');
  const { error: delErr } = await db.from('delivery_zones').delete().eq('restaurant_id', restaurantId);
  if (delErr) fail(500, 'Could not update the delivery zones. Nothing was changed.');
  if (!next.length) return;
  const { error: insErr } = await db.from('delivery_zones').insert(next.map((z) => ({ ...z, restaurant_id: restaurantId })));
  if (insErr) {
    if (old?.length) await undo('zones restore', () => db.from('delivery_zones').insert(old.map(({ id, ...r }) => r)));
    fail(500, 'Could not save the delivery zones. The previous zones were kept.');
  }
}

// ---- offer images -------------------------------------------------------------------
export function parseImages(images) {
  if (!Array.isArray(images)) return null;
  return images
    .slice(0, 4)
    .map((u, i) => ({ url: clean(u, 500), sort: i }))
    .filter((x) => x.url);
}

export async function saveImages(db, offerId, images) {
  const next = parseImages(images);
  if (next === null) return;
  const { data: old, error: readErr } = await db.from('offer_images').select('*').eq('offer_id', offerId);
  if (readErr) fail(500, 'Could not read the offer images. Nothing was changed.');
  const { error: delErr } = await db.from('offer_images').delete().eq('offer_id', offerId);
  if (delErr) fail(500, 'Could not update the offer images. Nothing was changed.');
  if (!next.length) return;
  const { error: insErr } = await db.from('offer_images').insert(next.map((x) => ({ ...x, offer_id: offerId })));
  if (insErr) {
    if (old?.length) await undo('images restore', () => db.from('offer_images').insert(old.map(({ id, ...r }) => r)));
    fail(500, 'Could not save the offer images. The previous images were kept.');
  }
}

// ---- restaurant / offer creation ----------------------------------------------------
export async function createRestaurant(db, { row, ownerId, zones }) {
  parseZones(zones); // validate before writing anything
  const { data, error } = await db
    .from('restaurants')
    .insert({ ...row, owner_id: ownerId, status: 'pending', active: true, sponsored: false, rating: 0, rating_count: 0 })
    .select()
    .single();
  if (error || !data) fail(500, 'Could not create the restaurant. Please try again.');
  const { error: permErr } = await db.from('restaurant_permissions').insert({ restaurant_id: data.id, user_id: ownerId, role: 'owner' });
  if (permErr) {
    await undo('restaurant', () => db.from('restaurants').delete().eq('id', data.id));
    fail(500, 'Could not create the restaurant. Please try again.');
  }
  try {
    await saveZones(db, data.id, zones);
  } catch (e) {
    await undo('permission', () => db.from('restaurant_permissions').delete().eq('restaurant_id', data.id));
    await undo('restaurant', () => db.from('restaurants').delete().eq('id', data.id));
    throw e;
  }
  return data;
}

export async function createOffer(db, { row, images }) {
  parseImages(images);
  const { data, error } = await db.from('offers').insert(row).select().single();
  if (error || !data) fail(500, 'Could not create the offer. Please try again.');
  try {
    await saveImages(db, data.id, images);
  } catch (e) {
    await undo('offer', () => db.from('offers').delete().eq('id', data.id));
    throw e;
  }
  return data;
}

// ---- counters with optimistic concurrency -------------------------------------------
/**
 * Adds `delta` to `table.column` for one row without a lost update: the write only
 * succeeds if the value is still the one we read (compare-and-set), otherwise it re-reads.
 */
export async function adjustCounter(db, table, id, column, delta, { min = 0, attempts = 6 } = {}) {
  for (let i = 0; i < attempts; i++) {
    const { data: cur, error } = await db.from(table).select(column).eq('id', id).maybeSingle();
    if (error) throw new Error(`read ${table}.${column}: ${error.message}`);
    if (!cur) return null; // row deleted meanwhile: nothing to adjust
    const before = Number(cur[column] || 0);
    const after = Math.max(min, before + delta);
    const { data: upd, error: updErr } = await db.from(table).update({ [column]: after }).eq('id', id).eq(column, before).select(column);
    if (updErr) throw new Error(`write ${table}.${column}: ${updErr.message}`);
    if (upd && upd.length) return after;
  }
  throw new Error(`write ${table}.${column}: too much concurrent activity`);
}

// ---- order side effects -------------------------------------------------------------
/** Gives the reserved stock back. On failure restores nothing partially: already-restored items are taken back. */
export async function restoreStock(db, orderId) {
  const { data: items, error } = await db.from('order_items').select('offer_id,quantity').eq('order_id', orderId);
  if (error) throw new Error(`read order items: ${error.message}`);
  const done = [];
  try {
    for (const it of items || []) {
      if (!it.offer_id) continue;
      const r = await adjustCounter(db, 'offers', it.offer_id, 'stock', it.quantity, { min: 0 });
      if (r !== null) done.push(it);
    }
  } catch (e) {
    for (const it of done) await undo('stock', () => adjustCounter(db, 'offers', it.offer_id, 'stock', -it.quantity, { min: 0 }));
    throw e;
  }
}

/**
 * Delivery side effects. The commission row (UNIQUE order_id) is the idempotency token:
 *  - first run inserts it and bumps the offers' order counters;
 *  - a retry hits the unique violation → `alreadyDone: true`, counters are NOT bumped twice.
 * A commission failure other than "already exists" is thrown (never reported as success).
 * Counters are statistics: a failure there is logged and does not fail the delivery.
 */
export async function completeDelivery(db, order) {
  const { error } = await db.from('commissions').insert({
    order_id: order.id,
    livreur_id: order.livreur_id,
    restaurant_id: order.restaurant_id,
    amount: order.commission,
    rate: order.commission_rate,
    status: 'due',
  });
  if (error && !isUniqueViolation(error)) throw new Error(`commission: ${error.message}`);
  if (isUniqueViolation(error)) return { alreadyDone: true };

  await db.from('driver_locations').delete().eq('order_id', order.id); // stale position: harmless if it fails
  const { data: items } = await db.from('order_items').select('offer_id,quantity').eq('order_id', order.id);
  for (const it of items || []) {
    if (!it.offer_id) continue;
    try {
      await adjustCounter(db, 'offers', it.offer_id, 'orders_count', it.quantity, { min: 0 });
    } catch (e) {
      console.error('orders_count not updated:', e);
    }
  }
  return { alreadyDone: false };
}

// ---- coupons (strict variant used when a Livreur rejects an order) -------------------
/**
 * Like _lib.releaseCoupon but never silent. The redemption delete is the atomic claim (only
 * one caller can delete the row); the counter is then decremented with compare-and-set. If the
 * counter step fails, the redemption is put back and the error is thrown.
 * Returns `{ undo }` so the caller can put everything back if a LATER step fails.
 */
export async function releaseCouponStrict(db, orderId) {
  const { data: rows, error } = await db.from('coupon_redemptions').select('*').eq('order_id', orderId);
  if (error) throw new Error(`read redemption: ${error.message}`);
  const red = rows?.[0];
  if (!red) return { undo: async () => {} };
  const { data: gone, error: delErr } = await db.from('coupon_redemptions').delete().eq('id', red.id).select('id');
  if (delErr) throw new Error(`release coupon: ${delErr.message}`);
  if (!gone?.length) return { undo: async () => {} }; // someone else already released it
  const putBack = async () => {
    const { id, ...rest } = red;
    await db.from('coupon_redemptions').insert(rest);
  };
  try {
    await adjustCounter(db, 'coupons', red.coupon_id, 'used_count', -1, { min: 0 });
  } catch (e) {
    await undo('redemption', putBack);
    throw e;
  }
  return {
    undo: async () => {
      await undo('redemption', putBack);
      await undo('coupon counter', () => adjustCounter(db, 'coupons', red.coupon_id, 'used_count', 1, { min: 0 }));
    },
  };
}

/**
 * Side effects of REJECTING an order (coupon back, stock back). All or nothing:
 * if the stock step fails the coupon release is undone and the error is thrown.
 */
export async function rejectSideEffects(db, orderId) {
  const coupon = await releaseCouponStrict(db, orderId);
  try {
    await restoreStock(db, orderId);
  } catch (e) {
    await coupon.undo();
    throw e;
  }
}
