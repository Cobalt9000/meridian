import {
  DISCONNECTED_PLAYER_TTL_MS,
  EARTH_RADIUS_KM,
  GUESS_GRACE_MS,
  MAX_NAME_LENGTH,
  MAX_SCORE,
  PERFECT_DISTANCE_KM,
  PLAYER_COLORS,
  REVEAL_MS,
  SCORE_WORLD_SCALE_KM,
} from './constants';
import type {
  LatLng,
  Location,
  PlayerState,
  PublicRoomState,
  RevealResult,
  RevealState,
  RoomState,
  Settings,
} from './types';

const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g;

const toRadians = (value: number) => (value * Math.PI) / 180;

/** Great-circle distance in kilometres. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const deltaLat = toRadians(b.lat - a.lat);
  const deltaLng = toRadians(b.lng - a.lng);
  const rawH =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLng / 2) ** 2;
  const h = Math.min(1, Math.max(0, rawH));
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * GeoGuessr-style exponential decay. A guess within 25 m earns a perfect 5000.
 */
export function scoreForDistance(distanceKm: number): number {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return 0;
  if (distanceKm <= PERFECT_DISTANCE_KM) return MAX_SCORE;
  const score = MAX_SCORE * Math.exp((-10 * distanceKm) / SCORE_WORLD_SCALE_KM);
  return Math.max(0, Math.round(score));
}

export function normalizeName(raw: string, players: readonly Pick<PlayerState, 'name'>[]): string {
  const cleaned = raw.replace(CONTROL_CHARACTERS, '').replace(/\s+/g, ' ').trim();
  const base = (cleaned || 'Explorer').slice(0, MAX_NAME_LENGTH);
  const used = new Set(players.map((player) => player.name.toLocaleLowerCase()));

  if (!used.has(base.toLocaleLowerCase())) return base;

  for (let suffix = 2; suffix < 100; suffix += 1) {
    const tail = ` ${suffix}`;
    const candidate = `${base.slice(0, MAX_NAME_LENGTH - tail.length)}${tail}`;
    if (!used.has(candidate.toLocaleLowerCase())) return candidate;
  }

  return `${base.slice(0, MAX_NAME_LENGTH - 2)}${Math.floor(Math.random() * 90 + 10)}`;
}

export function nextColor(players: readonly Pick<PlayerState, 'color'>[]): string {
  const counts = new Map<string, number>();
  for (const color of PLAYER_COLORS) counts.set(color, 0);
  for (const player of players) {
    counts.set(player.color, (counts.get(player.color) ?? 0) + 1);
  }

  let best = PLAYER_COLORS[0] as string;
  let bestCount = Number.POSITIVE_INFINITY;
  for (const color of PLAYER_COLORS) {
    const count = counts.get(color) ?? 0;
    if (count < bestCount) {
      best = color;
      bestCount = count;
    }
  }
  return best;
}

export function createRoomState(args: {
  code: string;
  hostId: string;
  hostToken: string;
  hostName: string;
  solo: boolean;
  settings: Settings;
  now: number;
}): RoomState {
  const host: PlayerState = {
    id: args.hostId,
    token: args.hostToken,
    name: normalizeName(args.hostName, []),
    color: nextColor([]),
    joinedAt: args.now,
    ready: true,
    connected: false,
    score: 0,
    roundScore: null,
    lastSeen: args.now,
  };

  return {
    code: args.code,
    hostId: host.id,
    phase: 'lobby',
    settings: args.settings,
    players: [host],
    roundIndex: 0,
    round: null,
    reveal: null,
    guesses: {},
    usedImageIds: [],
    createdAt: args.now,
    updatedAt: args.now,
    solo: args.solo,
    lastError: null,
  };
}

export function addPlayer(
  room: RoomState,
  args: { id: string; token: string; name: string; now: number },
): PlayerState {
  const player: PlayerState = {
    id: args.id,
    token: args.token,
    name: normalizeName(args.name, room.players),
    color: nextColor(room.players),
    joinedAt: args.now,
    ready: false,
    connected: false,
    score: 0,
    roundScore: null,
    lastSeen: args.now,
  };
  room.players.push(player);
  room.updatedAt = args.now;
  return player;
}

export function findPlayer(room: RoomState, playerId: string): PlayerState | undefined {
  return room.players.find((player) => player.id === playerId);
}

export function connectedPlayers(room: RoomState): PlayerState[] {
  return room.players.filter((player) => player.connected);
}

export function isHost(room: RoomState, playerId: string): boolean {
  return room.hostId === playerId;
}

export function transferHost(room: RoomState): void {
  if (room.players.some((player) => player.id === room.hostId && player.connected)) return;
  const next = room.players
    .filter((player) => player.connected)
    .sort((a, b) => a.joinedAt - b.joinedAt)[0];
  if (next) room.hostId = next.id;
}

export function startRound(room: RoomState, location: Location, now: number): void {
  room.phase = 'playing';
  room.round = {
    index: room.roundIndex,
    number: room.roundIndex + 1,
    total: room.settings.rounds,
    imageId: location.id,
    startedAt: now,
    endsAt: now + room.settings.roundSeconds * 1000,
    location,
  };
  room.guesses = {};
  room.reveal = null;
  room.lastError = null;
  room.updatedAt = now;
  for (const player of room.players) player.roundScore = null;
  if (!room.usedImageIds.includes(location.id)) room.usedImageIds.push(location.id);
}

export function applyGuess(
  room: RoomState,
  playerId: string,
  guess: LatLng,
  now: number,
): { ok: true } | { ok: false; code: 'WRONG_PHASE' | 'PLAYER_NOT_FOUND' | 'ALREADY_GUESSED' | 'TOO_LATE'; message: string } {
  if (room.phase !== 'playing' || !room.round) {
    return { ok: false, code: 'WRONG_PHASE', message: 'This round is not accepting guesses.' };
  }
  const player = findPlayer(room, playerId);
  if (!player) {
    return { ok: false, code: 'PLAYER_NOT_FOUND', message: 'You are not in this room.' };
  }
  if (room.guesses[playerId]) {
    return { ok: false, code: 'ALREADY_GUESSED', message: 'Your guess is already locked in.' };
  }
  if (now > room.round.endsAt + GUESS_GRACE_MS) {
    return { ok: false, code: 'TOO_LATE', message: "Time's up for this round." };
  }

  room.guesses[playerId] = { lat: guess.lat, lng: guess.lng };
  player.lastSeen = now;
  room.updatedAt = now;
  return { ok: true };
}

export function everyConnectedPlayerGuessed(room: RoomState): boolean {
  const connected = connectedPlayers(room);
  if (connected.length === 0) return false;
  return connected.every((player) => room.guesses[player.id] !== undefined);
}

export function revealRound(room: RoomState, now: number): RevealState {
  const round = room.round;
  if (room.phase !== 'playing' || !round) {
    throw new Error('Cannot reveal a room that is not playing.');
  }

  const results: RevealResult[] = room.players.map((player) => {
    const guess = room.guesses[player.id] ?? null;
    const distanceKm = guess ? haversineKm(guess, round.location) : null;
    const score = distanceKm === null ? 0 : scoreForDistance(distanceKm);
    player.roundScore = score;
    player.score += score;
    return {
      playerId: player.id,
      distanceKm: distanceKm === null ? null : Math.round(distanceKm * 100) / 100,
      score,
      guess,
    };
  });

  const reveal: RevealState = {
    roundIndex: round.index,
    location: round.location,
    results,
    nextAt: now + REVEAL_MS,
    finalRound: round.index + 1 >= room.settings.rounds,
  };

  room.phase = 'reveal';
  room.reveal = reveal;
  room.lastError = null;
  room.updatedAt = now;
  return reveal;
}

export function advanceRoom(room: RoomState, now: number): 'finished' | 'next' {
  if (room.roundIndex + 1 >= room.settings.rounds) {
    room.phase = 'finished';
    room.updatedAt = now;
    room.lastError = null;
    return 'finished';
  }

  room.roundIndex += 1;
  room.updatedAt = now;
  return 'next';
}

export function resetToLobby(room: RoomState, now: number): void {
  room.phase = 'lobby';
  room.roundIndex = 0;
  room.round = null;
  room.reveal = null;
  room.guesses = {};
  room.usedImageIds = [];
  room.lastError = null;
  room.updatedAt = now;
  for (const player of room.players) {
    player.score = 0;
    player.roundScore = null;
    player.ready = player.id === room.hostId;
  }
}

export function pruneDisconnectedPlayers(room: RoomState, now: number): boolean {
  const before = room.players.length;
  room.players = room.players.filter(
    (player) => player.connected || now - player.lastSeen < DISCONNECTED_PLAYER_TTL_MS,
  );
  if (room.players.length !== before) {
    room.updatedAt = now;
    transferHost(room);
    return true;
  }
  return false;
}

export function pickFromPool(
  pool: readonly Location[],
  usedImageIds: readonly string[],
  lastCountryCode: string | null,
  random: () => number,
): Location | null {
  if (pool.length === 0) return null;
  const used = new Set(usedImageIds);
  let candidates = pool.filter((entry) => !used.has(entry.id));
  if (candidates.length === 0) candidates = [...pool];

  const differentCountry = candidates.filter((entry) => entry.countryCode !== lastCountryCode);
  const finalCandidates = differentCountry.length > 0 ? differentCountry : candidates;
  const index = Math.min(finalCandidates.length - 1, Math.floor(random() * finalCandidates.length));
  return finalCandidates[index] ?? null;
}

export function publicState(room: RoomState, now: number): PublicRoomState {
  return {
    code: room.code,
    phase: room.phase,
    hostId: room.hostId,
    settings: room.settings,
    players: [...room.players]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((player) => ({
        id: player.id,
        name: player.name,
        color: player.color,
        ready: player.ready,
        connected: player.connected,
        score: player.score,
        roundScore: player.roundScore,
        hasGuessed: room.guesses[player.id] !== undefined,
      })),
    roundIndex: room.roundIndex,
    totalRounds: room.settings.rounds,
    round: room.round
      ? {
          index: room.round.index,
          number: room.round.number,
          total: room.round.total,
          imageId: room.round.imageId,
          startedAt: room.round.startedAt,
          endsAt: room.round.endsAt,
        }
      : null,
    reveal: room.reveal
      ? {
          roundIndex: room.reveal.roundIndex,
          location: {
            lat: room.reveal.location.lat,
            lng: room.reveal.location.lng,
            countryCode: room.reveal.location.countryCode,
          },
          results: room.reveal.results,
          nextAt: room.reveal.nextAt,
          finalRound: room.reveal.finalRound,
        }
      : null,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    serverNow: now,
    solo: room.solo,
    lastError: room.lastError,
  };
}
