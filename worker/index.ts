import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '../shared/constants';
import { RoomCodeSchema } from '../shared/protocol';
import type { AppConfig, ErrorCode } from '../shared/types';
import type { Env } from './env';
import { apiError, json } from './http';
import { GameRoom } from './room';

export { GameRoom };

const ROOM_PATH = /^\/api\/rooms\/([^/]+)(?:\/(join|ws|info))?\/?$/;

function newRoomCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(ROOM_CODE_LENGTH));
  let code = '';
  for (const byte of bytes) {
    code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

function roomStub(env: Env, code: string): DurableObjectStub {
  return env.GAME_ROOM.get(env.GAME_ROOM.idFromName(code));
}

/**
 * Rewrites a request onto the room Durable Object while preserving method,
 * headers and body. WebSocket upgrades are forwarded untouched.
 */
function forward(stub: DurableObjectStub, request: Request, target: string): Promise<Response> {
  const url = new URL(request.url);
  url.pathname = target;
  url.protocol = 'https:';
  url.host = 'room.internal';
  const init: RequestInit = {
    method: request.method,
    headers: request.headers,
  };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    // @ts-expect-error Cloudflare requires this flag when streaming a body.
    init.duplex = 'half';
  }
  return stub.fetch(new Request(url.toString(), init));
}

async function routeApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path === '/api/config' && request.method === 'GET') {
    const config: AppConfig = {
      hasServerToken: Boolean(env.MAPILLARY_TOKEN?.trim()),
      demoMode: env.IMAGE_PROVIDER === 'demo',
    };
    return json(config);
  }

  if (path === '/api/rooms' && request.method === 'POST') {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const code = newRoomCode();
      const stub = roomStub(env, code);
      const createUrl = new URL('https://room.internal/create');
      createUrl.searchParams.set('code', code);
      const init: RequestInit = {
        method: 'POST',
        headers: request.headers,
      };
      if (request.body) {
        init.body = request.body;
        // @ts-expect-error Cloudflare requires this flag when streaming a body.
        init.duplex = 'half';
      }
      const response = await stub.fetch(new Request(createUrl.toString(), init));
      if (response.status !== 409) return response;
      // Extremely unlikely code collision: try a fresh code.
    }
    return apiError(503, 'INTERNAL', 'Could not allocate a room code. Try again.');
  }

  const match = ROOM_PATH.exec(path);
  if (!match) {
    return apiError(404, 'ROOM_NOT_FOUND', 'Unknown API route.');
  }

  const codeResult = RoomCodeSchema.safeParse(match[1]);
  if (!codeResult.success) {
    return apiError(400, 'INVALID_REQUEST', 'Invalid room code.');
  }
  const action = match[2] ?? 'info';
  const code = codeResult.data;
  const stub = roomStub(env, code);

  if (action === 'info') {
    if (request.method !== 'GET') {
      return apiError(405, 'INVALID_REQUEST', 'Method not allowed.');
    }
    return stub.fetch(new Request(`https://room.internal/info`, { headers: request.headers }));
  }

  if (action === 'join') {
    if (request.method !== 'POST') {
      return apiError(405, 'INVALID_REQUEST', 'Method not allowed.');
    }
    return forward(stub, request, '/join');
  }

  if (action === 'ws') {
    if (request.method !== 'GET') {
      return apiError(405, 'INVALID_REQUEST', 'Method not allowed.');
    }
    // Keep the original URL and Upgrade headers intact for the WebSocket handshake.
    return stub.fetch(request);
  }

  return apiError(404, 'ROOM_NOT_FOUND', 'Unknown room endpoint.');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Not found', { status: 404 });
    }

    try {
      return await routeApi(request, env);
    } catch (error) {
      console.error('api failure', error instanceof Error ? error.message : 'unknown');
      const code: ErrorCode = 'INTERNAL';
      return apiError(500, code, 'Something went wrong. Please try again.');
    }
  },
} satisfies ExportedHandler<Env>;
