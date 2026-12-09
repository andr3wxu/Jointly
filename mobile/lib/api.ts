const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

export const API_URL = configured || 'http://127.0.0.1:4242';

export async function request<T>(path: string, body?: unknown, method = 'POST'): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method: body === undefined ? 'GET' : method,
      headers: { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error(`Cannot reach Jointly at ${API_URL}. Check EXPO_PUBLIC_API_URL and that the API is running.`);
  }
  const contentType = response.headers.get('content-type');
  if (!contentType?.includes('application/json')) throw new Error('The Jointly API returned an unexpected response.');
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Could not complete this action.');
  return data as T;
}
