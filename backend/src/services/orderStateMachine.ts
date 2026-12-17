import { OrderStatus } from '../models/Order';
import { AppError } from '../utils/errors';

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  RECEIVED: ['UNDER_REVIEW', 'CONFIRMED', 'CANCELLED'],
  UNDER_REVIEW: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['RELEASED_TO_PRODUCTION', 'UNDER_REVIEW', 'CANCELLED'],
  RELEASED_TO_PRODUCTION: ['IN_PRODUCTION', 'CONFIRMED', 'CANCELLED'],
  IN_PRODUCTION: ['READY', 'RELEASED_TO_PRODUCTION', 'CANCELLED'],
  READY: ['COMPLETED', 'IN_PRODUCTION'],
  COMPLETED: [],
  CANCELLED: [],
};

export function assertValidOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (from === to) return;
  const allowed = ALLOWED_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new AppError(
      `Invalid order status transition from ${from} to ${to}`,
      400,
      'INVALID_STATUS_TRANSITION',
      { from, to, allowed }
    );
  }
}

export function isReleasedOrInProduction(status: OrderStatus): boolean {
  return status === 'RELEASED_TO_PRODUCTION' || status === 'IN_PRODUCTION' || status === 'READY';
}
