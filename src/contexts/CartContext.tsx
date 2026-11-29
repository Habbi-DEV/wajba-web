import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Offer } from '../lib/types';

export interface CartOffer {
  id: number;
  title: string;
  image_url: string;
  offer_price: number;
  original_price: number;
  delivery_fee: number;
  max_qty: number;
  stock: number;
  restaurant_id: number;
  restaurant_name: string;
  extras: { name: string; price: number }[];
}
export interface CartItem { key: string; offer: CartOffer; qty: number; extras: string[] }

interface CartValue {
  items: CartItem[];
  count: number;
  restaurantId: number | null;
  add: (offer: Offer, qty: number, extras: string[]) => 'ok' | 'conflict';
  replace: (offer: Offer, qty: number, extras: string[]) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  clear: () => void;
}

const CartContext = createContext<CartValue>(null as unknown as CartValue);

const snapshot = (o: Offer): CartOffer => ({
  id: o.id,
  title: o.title,
  image_url: o.image_url,
  offer_price: o.offer_price,
  original_price: o.original_price,
  delivery_fee: o.delivery_fee,
  max_qty: o.max_qty,
  stock: o.stock,
  restaurant_id: o.restaurant_id,
  restaurant_name: o.restaurants?.name ?? '',
  extras: o.extras || [],
});

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('wajba.cart') || '[]');
    } catch {
      return [];
    }
  });
  useEffect(() => {
    localStorage.setItem('wajba.cart', JSON.stringify(items));
  }, [items]);

  const restaurantId = items[0]?.offer.restaurant_id ?? null;
  const keyOf = (id: number, extras: string[]) => `${id}:${[...extras].sort().join('|')}`;

  const merge = (prev: CartItem[], o: Offer, qty: number, extras: string[]) => {
    const key = keyOf(o.id, extras);
    const existing = prev.find((i) => i.key === key);
    const limit = Math.min(o.max_qty, o.stock);
    if (existing) return prev.map((i) => (i.key === key ? { ...i, qty: Math.min(limit, i.qty + qty) } : i));
    return [...prev, { key, offer: snapshot(o), qty: Math.min(limit, qty), extras }];
  };

  const add: CartValue['add'] = (o, qty, extras) => {
    if (restaurantId && restaurantId !== o.restaurant_id) return 'conflict';
    setItems((prev) => merge(prev, o, qty, extras));
    return 'ok';
  };
  const replace: CartValue['replace'] = (o, qty, extras) => setItems(merge([], o, qty, extras));
  const setQty = (key: string, qty: number) =>
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, qty: Math.max(1, Math.min(Math.min(i.offer.max_qty, i.offer.stock), qty)) } : i)));
  const remove = (key: string) => setItems((prev) => prev.filter((i) => i.key !== key));
  const clear = () => setItems([]);

  return (
    <CartContext.Provider value={{ items, count: items.reduce((s, i) => s + i.qty, 0), restaurantId, add, replace, setQty, remove, clear }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
