import { DEFAULT_SETTINGS, MAX_PLAYERS, ROOM_TTL_MS } from '../shared/constants';
import {
  addPlayer,
  advanceRoom,
  applyGuess,
  createRoomState,
  everyConnectedPlayerGuessed,
  findPlayer,
  isHost,
  pruneDisconnectedPlayers,
  publicState,
  resetToLobby,
  revealRound,
  startRound,
  transferHost,
} from '../shared/game';
import {
  parseClientMessage,
  parseCreateRoomRequest,
  parseJoinRoomRequest,
  RoomCodeSchema,
} from '../shared/protocol';
import type {
  ClientMessage,
  ErrorCode,
  LatLng,
  Location,
  PublicRoomState,
  RoomInfoResponse,
  RoomSession,
  RoomState,
  ServerMessage,
} from '../shared/types';
import type { Env } from './env';
import { apiError, json, randomHex, readJson } from './http';
import {
  createProvider,
  InvalidTokenError,
  NoImageryError,
  type LocationProvider,
} from './provider';

interface WebSocketAttachment {
  playerId: string;
}

const ALARM_GRACE_MS = 250;

function getAttachment(ws: WebSocket): WebSocketAttachment | null {
  try {
    return (ws.deserializeAttachment() as WebSocketAttachment | null) ?? null;
  } catch {
    return null;
  }
}

export class GameRoom implements DurableObject {
  private readonly ctx: DurableObjectState;
  private readonly env: Env;
  private room: RoomState | null = null;
  private mapillaryToken = '';
  private provider: LocationProvider | null = null;
  private prefetched: Location | null = null;
  private prefetchPromise: Promise<void> | null = null;
  private busy = false;

  constructor(ctx: DurableObjectState, env: Env) {
    this.ctx = ctx;
    this.env = env;

    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));

    this.ctx.blockConcurrencyWhile(async () => {
      this.room = (await this.ctx.storage.get<RoomState>('room')) ?? null;
      this.mapillaryToken = (await this.ctx.storage.get<string>('token')) ?? '';
      if (this.room) {
        this.provider = createProvider(this.env, this.mapillaryToken);
        await this.ensureAlarm();
      }
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/create' && request.method === 'POST') {
      return this.handleCreate(request, url);
    }
    if (url.pathname === '/join' && request.method === 'POST') {
      return this.handleJoin(request);
    }
    if (url.pathname === '/info' && request.method === 'GET') {
      return this.handleInfo();
    }
    if (url.pathname.endsWith('/ws') && request.method === 'GET') {
      return this.handleWebSocket(request, url);
    }

    return apiError(404, 'ROOM_NOT_FOUND', 'Unknown room endpoint.');
  }

  private async handleCreate(request: Request, url: URL): Promise<Response> {
    if (this.room) {
      return json({ error: 'Room code already in use.', code: 'INTERNAL' }, 409);
    }

    const codeResult = RoomCodeSchema.safeParse(url.searchParams.get('code') ?? '');
    if (!codeResult.success) {
      return apiError(400, 'INVALID_REQUEST', 'Invalid room code.');
    }

    let body: unknown;
    try {
      body = await readJson(request);
    } catch {
      return apiError(400, 'INVALID_REQUEST', 'Invalid JSON body.');
    }

    const parsed = parseCreateRoomRequest(body);
    if (!parsed) {
      return apiError(400, 'INVALID_REQUEST', 'Enter a name and try again.');
    }

    const effectiveToken = (this.env.MAPILLARY_TOKEN || parsed.token || '').trim();
    const demo = this.env.IMAGE_PROVIDER === 'demo';
    if (!effectiveToken && !demo) {
      return apiError(
        400,
        'TOKEN_REQUIRED',
        'A free Mapillary client token is required to create a room.',
      );
    }

    const now = Date.now();
    const hostId = crypto.randomUUID();
    const hostToken = randomHex(24);
    const settings = parsed.settings ?? DEFAULT_SETTINGS;

    this.room = createRoomState({
      code: codeResult.data,
      hostId,
      hostToken,
      hostName: parsed.name,
      solo: parsed.solo === true,
      settings,
      now,
    });
    this.mapillaryToken = effectiveToken;
    this.provider = createProvider(this.env, effectiveToken);
    await this.persist();
    await this.ctx.storage.put('token', effectiveToken);
    await this.ensureAlarm();

    const host = this.room.players[0]!;
    const session: RoomSession = {
      code: this.room.code,
      playerId: host.id,
      playerToken: host.token,
      mapillaryToken: effectiveToken,
      name: host.name,
      settings: this.room.settings,
    };
    return json(session, 201);
  }

  private async handleJoin(request: Request): Promise<Response> {
    if (!this.room) {
      return apiError(404, 'ROOM_NOT_FOUND', 'That room does not exist.');
    }
    if (this.room.phase !== 'lobby') {
      return apiError(409, 'ROOM_IN_PROGRESS', 'This game is already in progress.');
    }
    if (this.room.solo) {
      return apiError(409, 'ROOM_FULL', 'This is a solo room.');
    }
    if (this.room.players.length >= MAX_PLAYERS) {
      return apiError(409, 'ROOM_FULL', 'This room is full.');
    }

    let body: unknown;
    try {
      body = await readJson(request);
    } catch {
      return apiError(400, 'INVALID_REQUEST', 'Invalid JSON body.');
    }
    const parsed = parseJoinRoomRequest(body);
    if (!parsed) {
      return apiError(400, 'INVALID_REQUEST', 'Enter a name and try again.');
    }

    const now = Date.now();
    const player = addPlayer(this.room, {
      id: crypto.randomUUID(),
      token: randomHex(24),
      name: parsed.name,
      now,
    });
    await this.persist();
    await this.ensureAlarm();
    this.broadcastState();

    const session: RoomSession = {
      code: this.room.code,
      playerId: player.id,
      playerToken: player.token,
      mapillaryToken: this.mapillaryToken,
      name: player.name,
      settings: this.room.settings,
    };
    return json(session);
  }

  private async handleInfo(): Promise<Response> {
    if (!this.room) {
      const empty: RoomInfoResponse = {
        exists: false,
        phase: null,
        playerCount: 0,
        maxPlayers: MAX_PLAYERS,
        joinable: false,
        solo: false,
      };
      return json(empty);
    }

    const info: RoomInfoResponse = {
      exists: true,
      phase: this.room.phase,
      playerCount: this.room.players.length,
      maxPlayers: this.room.solo ? 1 : MAX_PLAYERS,
      joinable:
        this.room.phase === 'lobby' &&
        !this.room.solo &&
        this.room.players.length < MAX_PLAYERS,
      solo: this.room.solo,
    };
    return json(info);
  }

  private async handleWebSocket(request: Request, url: URL): Promise<Response> {
    if (!this.room) {
      return apiError(404, 'ROOM_NOT_FOUND', 'That room does not exist.');
    }
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return apiError(426, 'INVALID_REQUEST', 'Expected a WebSocket upgrade.');
    }

    const playerId = url.searchParams.get('playerId') ?? '';
    const token = url.searchParams.get('token') ?? '';
    const player = findPlayer(this.room, playerId);
    if (!player || player.token !== token) {
      return apiError(401, 'PLAYER_NOT_FOUND', 'Your session is no longer valid.');
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    server.serializeAttachment({ playerId } satisfies WebSocketAttachment);
    this.ctx.acceptWebSocket(server);

    player.connected = true;
    player.lastSeen = Date.now();
    transferHost(this.room);
    await this.persist();
    this.broadcastState();
    if (this.room.phase === 'playing' && this.room.guesses[playerId]) {
      this.send(server, { type: 'yourGuess', guess: this.room.guesses[playerId] ?? null });
    }

    if (this.room.solo && this.room.hostId === playerId && this.room.phase === 'lobby') {
      this.ctx.waitUntil(this.startGame());
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (!this.room || typeof message !== 'string') return;
    if (message === 'ping') return;

    const attachment = getAttachment(ws);
    const player = attachment ? findPlayer(this.room, attachment.playerId) : undefined;
    if (!player) {
      ws.close(1008, 'Unknown player');
      return;
    }

    const parsed = parseClientMessage(message);
    if (!parsed) {
      this.sendError(ws, 'INVALID_REQUEST', 'That message was not understood.');
      return;
    }

    player.lastSeen = Date.now();

    try {
      await this.handleMessage(ws, player.id, parsed);
    } catch (error) {
      console.error('room message failed', error instanceof Error ? error.message : 'unknown');
      this.sendError(ws, 'INTERNAL', 'Something went wrong on the server.');
    }
  }

  private async handleMessage(ws: WebSocket, playerId: string, message: ClientMessage): Promise<void> {
    if (!this.room) return;

    switch (message.type) {
      case 'ready': {
        if (this.room.phase !== 'lobby') {
          this.sendError(ws, 'WRONG_PHASE', 'The game has already started.');
          return;
        }
        const player = findPlayer(this.room, playerId);
        if (player) player.ready = message.ready;
        await this.persist();
        this.broadcastState();
        return;
      }

      case 'settings': {
        if (!isHost(this.room, playerId)) {
          this.sendError(ws, 'NOT_HOST', 'Only the host can change the settings.');
          return;
        }
        if (this.room.phase !== 'lobby') {
          this.sendError(ws, 'WRONG_PHASE', 'Settings can only change in the lobby.');
          return;
        }
        this.room.settings = message.settings;
        await this.persist();
        this.broadcastState();
        return;
      }

      case 'start': {
        if (!isHost(this.room, playerId)) {
          this.sendError(ws, 'NOT_HOST', 'Only the host can start the game.');
          return;
        }
        if (this.room.phase !== 'lobby') {
          this.sendError(ws, 'WRONG_PHASE', 'The game has already started.');
          return;
        }
        await this.startGame();
        return;
      }

      case 'guess': {
        if (!this.room) return;
        const result = applyGuess(this.room, playerId, { lat: message.lat, lng: message.lng }, Date.now());
        if (!result.ok) {
          this.sendError(ws, result.code, result.message);
          return;
        }
        const guess: LatLng = { lat: message.lat, lng: message.lng };
        await this.persist();
        this.send(ws, { type: 'guessAccepted', guess });
        this.broadcastState();
        if (this.room.phase === 'playing' && everyConnectedPlayerGuessed(this.room)) {
          await this.revealNow();
        }
        return;
      }

      case 'next': {
        if (!isHost(this.room, playerId)) {
          this.sendError(ws, 'NOT_HOST', 'Only the host can continue.');
          return;
        }
        if (this.room.phase !== 'reveal') {
          this.sendError(ws, 'WRONG_PHASE', 'The round is still in progress.');
          return;
        }
        await this.advanceNow(true);
        return;
      }

      case 'restart': {
        if (!isHost(this.room, playerId)) {
          this.sendError(ws, 'NOT_HOST', 'Only the host can restart.');
          return;
        }
        if (this.room.phase !== 'finished') {
          this.sendError(ws, 'WRONG_PHASE', 'The game has not finished yet.');
          return;
        }
        resetToLobby(this.room, Date.now());
        this.prefetched = null;
        await this.persist();
        this.broadcastState();
        await this.ensureAlarm();
        if (this.room.solo) {
          await this.startGame();
        }
        return;
      }

      case 'leave': {
        await this.removePlayer(playerId, ws);
        return;
      }
    }
  }

  async webSocketClose(ws: WebSocket, _code: number, _reason: string, _wasClean: boolean): Promise<void> {
    await this.handleDisconnect(ws);
  }

  async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
    await this.handleDisconnect(ws);
  }

  private async handleDisconnect(ws: WebSocket): Promise<void> {
    if (!this.room) return;
    const attachment = getAttachment(ws);
    if (!attachment) return;
    const player = findPlayer(this.room, attachment.playerId);
    if (!player) return;

    const hasAnotherSocket = this.ctx
      .getWebSockets()
      .some((other) => other !== ws && getAttachment(other)?.playerId === player.id);
    if (hasAnotherSocket) return;

    if (player.connected) {
      player.connected = false;
      player.lastSeen = Date.now();
      this.room.updatedAt = Date.now();
      transferHost(this.room);
      await this.persist();
      this.broadcastState();
    }

    if (this.room.phase === 'playing' && everyConnectedPlayerGuessed(this.room)) {
      await this.revealNow();
    }
  }

  private async startGame(): Promise<void> {
    if (!this.room || this.busy) {
      this.sendErrorToHost('RATE_LIMITED', 'Please wait a moment and try again.');
      return;
    }
    this.busy = true;
    try {
      resetToLobby(this.room, Date.now());
      await this.startNextRound();
    } catch (error) {
      this.reportProviderError(error);
    } finally {
      this.busy = false;
    }
  }

  private async startNextRound(): Promise<void> {
    if (!this.room) return;
    // Wait for a background prefetch instead of firing a second discovery call.
    if (this.prefetchPromise) await this.prefetchPromise;
    const location = this.prefetched ?? (await this.pickLocation());
    this.prefetched = null;
    if (!this.room) return;
    startRound(this.room, location, Date.now());
    await this.persist();
    this.broadcastState();
    await this.ensureAlarm();
  }

  private async pickLocation(): Promise<Location> {
    if (!this.provider) {
      throw new InvalidTokenError('No imagery provider is configured for this room.');
    }
    if (!this.room) throw new Error('Room is not loaded.');
    const lastCountry =
      this.room.round?.location.countryCode ?? this.room.reveal?.location.countryCode ?? null;
    return this.provider.pick(this.room.usedImageIds, lastCountry);
  }

  private prefetchNextRound(): void {
    if (!this.room || this.prefetched || this.prefetchPromise) return;
    if (this.room.roundIndex + 1 >= this.room.settings.rounds) return;

    this.prefetchPromise = (async () => {
      try {
        this.prefetched = await this.pickLocation();
      } catch (error) {
        if (error instanceof InvalidTokenError) {
          console.warn('prefetch failed: invalid Mapillary token');
        }
      } finally {
        this.prefetchPromise = null;
      }
    })();
  }

  private async revealNow(): Promise<void> {
    if (!this.room || this.room.phase !== 'playing') return;
    if (this.busy) {
      await this.ctx.storage.setAlarm(Date.now() + 500);
      return;
    }
    this.busy = true;
    try {
      if (!this.room || this.room.phase !== 'playing') return;
      revealRound(this.room, Date.now());
      await this.persist();
      this.broadcastState();
      this.prefetchNextRound();
      await this.ensureAlarm();
    } finally {
      this.busy = false;
    }
  }

  private async advanceNow(manual: boolean): Promise<void> {
    if (!this.room || this.room.phase !== 'reveal') return;
    if (this.busy) {
      this.sendErrorToHost('RATE_LIMITED', 'Please wait a moment and try again.');
      return;
    }
    this.busy = true;
    try {
      if (!this.room) return;
      // A previous advance may have bumped roundIndex and then failed while
      // fetching imagery (reveal.nextAt is set to 0). Retry the fetch for that
      // same round instead of advancing a second time and skipping a street.
      const resumeAdvance = this.room.reveal?.nextAt === 0;
      if (!resumeAdvance) {
        const result = advanceRoom(this.room, Date.now());
        if (result === 'finished') {
          await this.persist();
          this.broadcastState();
          await this.ensureAlarm();
          return;
        }
      }
      await this.startNextRound();
    } catch (error) {
      if (this.room) {
        this.room.lastError = error instanceof Error ? error.message : 'Unable to load the next round.';
        if (this.room.reveal) this.room.reveal.nextAt = 0;
        await this.persist();
        this.broadcastState();
        this.reportProviderError(error, manual);
      }
    } finally {
      this.busy = false;
    }
  }

  private async removePlayer(playerId: string, ws: WebSocket): Promise<void> {
    if (!this.room) return;
    this.room.players = this.room.players.filter((player) => player.id !== playerId);
    delete this.room.guesses[playerId];
    transferHost(this.room);
    this.room.updatedAt = Date.now();

    try {
      ws.close(1000, 'Left the room');
    } catch {
      // The socket may already be closed.
    }

    if (this.room.players.length === 0) {
      await this.closeRoom();
      return;
    }

    await this.persist();
    this.broadcastState();
    await this.ensureAlarm();
    if (this.room.phase === 'playing' && everyConnectedPlayerGuessed(this.room)) {
      await this.revealNow();
    }
  }

  private async closeRoom(): Promise<void> {
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.close(1000, 'Room closed');
      } catch {
        // Ignore already-closed sockets.
      }
    }
    this.room = null;
    this.provider = null;
    this.prefetched = null;
    this.prefetchPromise = null;
    await this.ctx.storage.deleteAll();
  }

  private reportProviderError(error: unknown, broadcast = true): void {
    let code: ErrorCode = 'INTERNAL';
    let message = 'Unable to load a location for this round.';
    let retryable = true;

    if (error instanceof InvalidTokenError) {
      code = 'INVALID_TOKEN';
      message = 'Mapillary rejected the token. Go home and check your token.';
      retryable = false;
    } else if (error instanceof NoImageryError) {
      code = 'NO_IMAGERY';
      message = 'No imagery was found nearby. Try starting the round again.';
    } else if (error instanceof Error && error.message) {
      message = error.message;
    }

    if (this.room) {
      this.room.lastError = message;
      void this.persist();
      this.broadcastState();
    }
    if (broadcast) {
      this.broadcast({ type: 'error', code, message, retryable });
    }
  }

  private sendErrorToHost(code: ErrorCode, message: string): void {
    if (!this.room) return;
    const hostId = this.room.hostId;
    for (const ws of this.ctx.getWebSockets()) {
      if (getAttachment(ws)?.playerId === hostId) {
        this.sendError(ws, code, message);
        return;
      }
    }
  }

  private send(ws: WebSocket, message: ServerMessage): void {
    try {
      ws.send(JSON.stringify(message));
    } catch {
      // The socket closed between the check and the send.
    }
  }

  private sendError(ws: WebSocket, code: ErrorCode, message: string, retryable = false): void {
    this.send(ws, { type: 'error', code, message, retryable });
  }

  private broadcast(message: ServerMessage): void {
    const payload = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(payload);
      } catch {
        // Ignore sockets that closed mid-broadcast.
      }
    }
  }

  private broadcastState(): void {
    if (!this.room) return;
    const state: PublicRoomState = publicState(this.room, Date.now());
    this.broadcast({ type: 'state', state });
  }

  private async persist(): Promise<void> {
    if (!this.room) return;
    await this.ctx.storage.put('room', this.room);
  }

  private async ensureAlarm(): Promise<void> {
    if (!this.room) {
      await this.ctx.storage.deleteAlarm();
      return;
    }

    const now = Date.now();
    let at = this.room.updatedAt + ROOM_TTL_MS;
    if (this.room.phase === 'playing' && this.room.round) {
      at = this.room.round.endsAt + ALARM_GRACE_MS;
    } else if (this.room.phase === 'reveal' && this.room.reveal) {
      at =
        this.room.reveal.nextAt > 0
          ? this.room.reveal.nextAt + ALARM_GRACE_MS
          : now + ROOM_TTL_MS;
    } else if (this.room.phase === 'finished') {
      at = this.room.updatedAt + ROOM_TTL_MS;
    }
    await this.ctx.storage.setAlarm(Math.max(at, now + 100));
  }

  async alarm(): Promise<void> {
    if (!this.room) {
      await this.ctx.storage.deleteAlarm();
      return;
    }

    const now = Date.now();
    if (pruneDisconnectedPlayers(this.room, now)) {
      if (this.room.players.length === 0) {
        await this.closeRoom();
        return;
      }
      await this.persist();
      this.broadcastState();
    }

    if (this.room.phase === 'playing' && this.room.round) {
      if (now + 100 < this.room.round.endsAt) {
        await this.ensureAlarm();
        return;
      }
      await this.revealNow();
      return;
    }

    if (this.room.phase === 'reveal' && this.room.reveal) {
      if (this.room.reveal.nextAt === 0) {
        await this.ensureAlarm();
        return;
      }
      if (now + 100 < this.room.reveal.nextAt) {
        await this.ensureAlarm();
        return;
      }
      await this.advanceNow(false);
      return;
    }

    if (now - this.room.updatedAt >= ROOM_TTL_MS) {
      await this.closeRoom();
      return;
    }
    await this.ensureAlarm();
  }
}
