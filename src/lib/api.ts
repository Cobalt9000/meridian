import type {
  ApiErrorPayload,
  AppConfig,
  CreateRoomRequest,
  ErrorCode,
  JoinRoomRequest,
  RoomInfoResponse,
  RoomSession,
} from '@shared/types';

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;

  constructor(message: string, code: ErrorCode, status: number) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(path, {
      ...init,
      signal: controller.signal,
      headers: {
        accept: 'application/json',
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
        ...init?.headers,
      },
    });

    const text = await response.text();
    let body: unknown = null;
    if (text) {
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
    }

    if (!response.ok) {
      const payload = (body ?? {}) as Partial<ApiErrorPayload>;
      throw new ApiError(
        payload.error ?? 'The server could not complete that request.',
        payload.code ?? 'INTERNAL',
        response.status,
      );
    }

    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiError('The server took too long to respond. Try again.', 'INTERNAL', 0);
    }
    throw new ApiError(
      'Could not reach the game server. Check your connection and try again.',
      'INTERNAL',
      0,
    );
  } finally {
    window.clearTimeout(timeout);
  }
}

export function fetchConfig(): Promise<AppConfig> {
  return request<AppConfig>('/api/config');
}

export function fetchRoomInfo(code: string): Promise<RoomInfoResponse> {
  return request<RoomInfoResponse>(`/api/rooms/${encodeURIComponent(code)}`);
}

export function createRoom(input: CreateRoomRequest): Promise<RoomSession> {
  return request<RoomSession>('/api/rooms', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function joinRoom(code: string, input: JoinRoomRequest): Promise<RoomSession> {
  return request<RoomSession>(`/api/rooms/${encodeURIComponent(code)}/join`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
