import type { ConditionType, TransactionType, UserRole } from '@/types';

const labels: Record<string, string> = {
  first_hand: 'First-Hand', second_hand: 'Gently Used',
  individual_seller: 'Individual Seller', vendor: 'Local Business', buyer: 'Community Member', admin: 'Administrator',
  pending_pickup: 'Pending Pickup', held_in_escrow: 'Deposit Protected', not_collected: 'Not Collected',
  refunded_to_buyer: 'Refunded', deducted_for_damage: 'Deducted for Damage',
  completed: 'Completed', reviewed: 'Reviewed', dismissed: 'Dismissed', under_review: 'Under Review',
  buy: 'Buy', sell: 'Sell', swap: 'Swap', rent: 'Rent', approved: 'Approved', active: 'Active', inactive: 'Inactive', sold: 'Sold', rented: 'Rented',
};

export function formatLabel(value: string | ConditionType | TransactionType | UserRole | undefined): string {
  if (!value) return '';
  return labels[value] ?? value.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number.isFinite(amount) ? amount : 0);
}

export function formatRelativeTime(value: string | Date, now = Date.now()): string {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' }).format(timestamp);
}

export function formatDistance(kilometers: number): string {
  if (!Number.isFinite(kilometers) || kilometers < 0) return '';
  const distance = kilometers < 1 ? `${Math.max(1, Math.round(kilometers * 1000))} m` : `${kilometers.toFixed(1)} km`;
  return `${distance} away`;
}

export function formatResponseTime(minutes?: number): string {
  if (minutes === undefined || !Number.isFinite(minutes) || minutes < 0) return 'Not enough chat history';
  if (minutes < 60) return `Replies within ~${Math.max(1, Math.round(minutes))} min`;
  if (minutes < 24 * 60) return `Replies within ~${Math.max(1, Math.round(minutes / 60))} hr`;
  return `Replies within ~${Math.max(1, Math.round(minutes / (24 * 60)))} days`;
}

