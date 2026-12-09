export const CATEGORIES = ['Meals', 'Transit', 'Lodging', 'Activities', 'Groceries', 'Other'];

export function money(cents = 0) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function dateLabel(timestamp: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
}
