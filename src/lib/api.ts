import { auth } from './firebase';

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set('X-Requested-With', 'fetch');

  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    } catch {
      // Non-fatal: falls back to HttpOnly guest session cookie
    }
  }

  return fetch(input, {
    ...init,
    headers,
    credentials: 'include',
  });
}
