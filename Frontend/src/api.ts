export const API_BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? 'http://localhost:4000/v1' : '/v1');

export interface ApiFieldError { field: string; message: string }
export class ApiRequestError extends Error {
  code?: string;
  details: ApiFieldError[];
  constructor(message: string, code?: string, details: ApiFieldError[] = []) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.details = details;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: T;
    error?: { message?: string; code?: string; details?: ApiFieldError[] };
  };
  if (!response.ok) {
    const message = payload.error?.message ?? `Request failed (${response.status})`;
    const details = payload.error?.details ?? [];
    console.error(`[HEMS API] ${init.method ?? 'GET'} ${path}: ${message}`, { code: payload.error?.code, details });
    throw new ApiRequestError(message, payload.error?.code, details);
  }
  return payload.data as T;
}
