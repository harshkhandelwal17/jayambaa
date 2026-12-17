export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(message: string, status: number, code = 'ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const API_BASE = (import.meta.env.VITE_API_BASE || '/api/v1').replace(/\/+$/, '');

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/api/v1') ? path.slice('/api/v1'.length) : path;
  return `${API_BASE}${normalized.startsWith('/') ? normalized : `/${normalized}`}`;
}

let refreshingPromise: Promise<boolean> | null = null;

async function attemptRefresh(): Promise<boolean> {
  if (!refreshingPromise) {
    refreshingPromise = fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshingPromise = null;
      });
  }
  return refreshingPromise;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; skipRefresh?: boolean } = {}
): Promise<T> {
  const { timeoutMs = 15000, skipRefresh = false, headers, body, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const isFormData = body instanceof FormData;
  const mergedHeaders: HeadersInit = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...headers,
  };

  try {
    let response = await fetch(`${API_BASE}${path}`, {
      ...rest,
      body,
      headers: mergedHeaders,
      credentials: 'include',
      signal: controller.signal,
    });

    if (response.status === 401 && !skipRefresh && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
      const refreshed = await attemptRefresh();
      if (refreshed) {
        response = await fetch(`${API_BASE}${path}`, {
          ...rest,
          body,
          headers: mergedHeaders,
          credentials: 'include',
        });
      }
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ApiError(
        data?.message || `Request failed (${response.status})`,
        response.status,
        data?.code || 'API_ERROR',
        data?.details
      );
    }

    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export function formatINR(paise?: number): string {
  if (typeof paise !== 'number') return '';
  return `₹${(paise / 100).toFixed(2)}`;
}

export async function printPdfUrl(pdfPath: string): Promise<void> {
  const resolvedUrl = apiUrl(pdfPath);
  try {
    const res = await fetch(resolvedUrl, { credentials: 'include' });
    if (!res.ok) throw new Error(`PDF fetch failed (${res.status})`);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = blobUrl;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(blobUrl, '_blank', 'noreferrer');
      }
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(blobUrl);
      }, 60_000);
    };
    document.body.appendChild(iframe);
  } catch {
    window.open(resolvedUrl, '_blank', 'noreferrer');
  }
}
