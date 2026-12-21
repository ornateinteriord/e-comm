const API_BASE = import.meta.env.VITE_ODOTAXI_API_URL || '';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiRequest<T>(
  path: string,
  options?: RequestInit,
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const errorMsg =
      typeof body?.error === 'string'
        ? body.error
        : body?.error?.message || body?.message || `Request failed (${res.status})`;
    throw new ApiError(errorMsg, res.status);
  }

  return res.json() as Promise<T>;
}
