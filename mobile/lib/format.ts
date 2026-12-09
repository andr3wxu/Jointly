export const CATEGORIES = ['Meals', 'Transit', 'Lodging', 'Activities', 'Groceries', 'Other'];

export function money(cents = 0) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function dateLabel(timestamp: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
}

// A calendar day (YYYY-MM-DD) with no time of day, so it reads the same in every timezone.
export function dayLabel(day: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
}

// Today's calendar day in a group's timezone, matching the server's "not in the future" check.
export function todayIn(timezone: string) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
