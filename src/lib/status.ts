import { CheckCircle2, ChefHat, Clock3, PackageCheck, Bike, Home, ShoppingBag, XCircle, Ban } from 'lucide-react';
import type { OrderStatus } from './types';

export const FLOW: OrderStatus[] = ['pending', 'accepted', 'preparing', 'ready', 'picked_up', 'on_the_way', 'delivered'];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready',
  picked_up: 'Picked up',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const STATUS_TONE: Record<OrderStatus, 'brand' | 'green' | 'red' | 'amber' | 'zinc' | 'blue'> = {
  pending: 'amber',
  accepted: 'blue',
  preparing: 'blue',
  ready: 'blue',
  picked_up: 'brand',
  on_the_way: 'brand',
  delivered: 'green',
  rejected: 'red',
  cancelled: 'zinc',
};

export const STATUS_ICON = {
  pending: Clock3,
  accepted: CheckCircle2,
  preparing: ChefHat,
  ready: PackageCheck,
  picked_up: ShoppingBag,
  on_the_way: Bike,
  delivered: Home,
  rejected: XCircle,
  cancelled: Ban,
};

export const NEXT_ACTION: Partial<Record<OrderStatus, string>> = {
  accepted: 'Start preparing',
  preparing: 'Mark ready',
  ready: 'Picked up',
  picked_up: 'On the way',
  on_the_way: 'Mark delivered',
};

export const nextStatus = (s: OrderStatus): OrderStatus | undefined => {
  const i = FLOW.indexOf(s);
  return i >= 0 ? FLOW[i + 1] : undefined;
};
