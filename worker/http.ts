import type { ErrorCode } from '../shared/types';

export const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
} as const;

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: JSON_HEADERS,
  });
}

export function apiError(status: number, code: ErrorCode, message: string): Response {
  return json({ error: message, code }, status);
}

export async function readJson(request: Request, maxBytes = 16_384): Promise<unknown> {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > maxBytes) throw new Error('Request body too large');
  const text = await request.text();
  if (text.length > maxBytes) throw new Error('Request body too large');
  if (!text) return null;
  return JSON.parse(text) as unknown;
}

export function randomHex(bytes = 24): string {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return [...data].map((value) => value.toString(16).padStart(2, '0')).join('');
}
