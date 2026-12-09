export async function api(path, body, method = 'POST') {
  if (__STATIC_DEMO__) {
    const { demoApi } = await import('./demo.js');
    return demoApi(path, body);
  }
  let response;
  try {
    response = await fetch(`/api${path}`, { method: body === undefined ? 'GET' : method,
      headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  } catch { throw new Error('Cannot reach Jointly. Check that the local app is running, then retry.'); }
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('The local API is unavailable. Restart npm run dev and retry.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not complete this action.');
  return data;
}
export const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format((cents || 0) / 100);
export const dateLabel = timestamp => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(timestamp));
// A calendar day (YYYY-MM-DD) with no time of day, so it reads the same in every timezone.
export const dayLabel = day => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`));
