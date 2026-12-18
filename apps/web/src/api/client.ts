import type { ApiResponse } from '@celebration/shared';

const RAW_API_URL = import.meta.env.VITE_API_URL?.trim() ?? '';
const API_BASE_URL = RAW_API_URL.replace(/\/+$/, '');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

export function getApiBaseMode(): { mode: 'same-origin' | 'cors'; baseUrl: string } {
  return API_BASE_URL
    ? { mode: 'cors', baseUrl: API_BASE_URL }
    : { mode: 'same-origin', baseUrl: '(relative)' };
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(buildApiUrl(path), {
    ...init,
    headers,
    credentials: 'include',
  });

  const json = (await response.json()) as ApiResponse<T>;

  if (response.status === 401 && path.startsWith('/api/admin') && typeof window !== 'undefined') {
    if (window.location.pathname !== '/admin/login') {
      window.location.assign('/admin/login');
    }
  }

  if (!response.ok && json.ok === false) {
    throw new ApiClientError(
      response.status,
      json.error.code,
      json.error.message,
      json.error.details,
    );
  }

  if (json.ok === false) {
    throw new ApiClientError(
      response.status,
      json.error.code,
      json.error.message,
      json.error.details,
    );
  }

  return json.data;
}

export async function apiUpload<T>(path: string, file: File): Promise<T> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(buildApiUrl(path), {
    method: 'POST',
    body: formData,
    credentials: 'include',
  });

  const json = (await response.json()) as ApiResponse<T>;

  if (response.status === 401 && path.startsWith('/api/admin') && typeof window !== 'undefined') {
    if (window.location.pathname !== '/admin/login') {
      window.location.assign('/admin/login');
    }
  }

  if (!response.ok || json.ok === false) {
    if (json.ok === false) {
      throw new ApiClientError(
        response.status,
        json.error.code,
        json.error.message,
        json.error.details,
      );
    }
    throw new ApiClientError(response.status, 'UPLOAD_FAILED', 'Upload failed');
  }

  return json.data;
}
