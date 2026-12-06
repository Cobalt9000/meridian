export type Phase = 'lobby' | 'playing' | 'reveal' | 'finished';

export type RoundCount = 3 | 5 | 10;
export type RoundSeconds = 60 | 120 | 180;

export interface Settings {
  rounds: RoundCount;
  roundSeconds: RoundSeconds;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Location extends LatLng {
  /** Mapillary image key. */
  id: string;
  /** ISO 3166-1 alpha-2 country code. */
  countryCode: string;
  /** Optional city name, kept server-side until reveal. */
  city?: string;
}

export interface PlayerState {
  id: string;
  /** Secret used to resume a disconnected session. Never sent in public state. */
  token: string;
  name: string;
  color: string;
  joinedAt: number;
  ready: boolean;
  connected: boolean;
  score: number;
  roundScore: number | null;
  lastSeen: number;
}

export interface RoundState {
  /** Zero-based round index. */
  index: number;
  /** One-based round number for display. */
  number: number;
  total: number;
  imageId: string;
  startedAt: number;
  endsAt: number;
  /** Private until the reveal. */
  location: Location;
}

export interface RevealResult {
  playerId: string;
  distanceKm: number | null;
  score: number;
  guess: LatLng | null;
}

export interface RevealState {
  roundIndex: number;
  location: Location;
  results: RevealResult[];
  nextAt: number;
  finalRound: boolean;
}

export interface RoomState {
  code: string;
  hostId: string;
  phase: Phase;
  settings: Settings;
  players: PlayerState[];
  roundIndex: number;
  round: RoundState | null;
  reveal: RevealState | null;
  guesses: Record<string, LatLng>;
  usedImageIds: string[];
  createdAt: number;
  updatedAt: number;
  solo: boolean;
  lastError: string | null;
}

export interface PublicPlayer {
  id: string;
  name: string;
  color: string;
  ready: boolean;
  connected: boolean;
  score: number;
  roundScore: number | null;
  hasGuessed: boolean;
}

export interface PublicLocation extends LatLng {
  countryCode: string;
}

export interface PublicRound {
  index: number;
  number: number;
  total: number;
  imageId: string;
  startedAt: number;
  endsAt: number;
}

export interface PublicReveal {
  roundIndex: number;
  location: PublicLocation;
  results: RevealResult[];
  nextAt: number;
  finalRound: boolean;
}

export interface PublicRoomState {
  code: string;
  phase: Phase;
  hostId: string;
  settings: Settings;
  players: PublicPlayer[];
  roundIndex: number;
  totalRounds: number;
  round: PublicRound | null;
  reveal: PublicReveal | null;
  createdAt: number;
  updatedAt: number;
  /** Server timestamp, used by the client to remove clock drift. */
  serverNow: number;
  solo: boolean;
  lastError: string | null;
}

export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_IN_PROGRESS'
  | 'TOKEN_REQUIRED'
  | 'INVALID_TOKEN'
  | 'NO_IMAGERY'
  | 'NOT_HOST'
  | 'WRONG_PHASE'
  | 'PLAYER_NOT_FOUND'
  | 'ALREADY_GUESSED'
  | 'TOO_LATE'
  | 'RATE_LIMITED'
  | 'INTERNAL';

export type ClientMessage =
  | { type: 'ready'; ready: boolean }
  | { type: 'settings'; settings: Settings }
  | { type: 'start' }
  | { type: 'guess'; lat: number; lng: number }
  | { type: 'next' }
  | { type: 'restart' }
  | { type: 'leave' };

export type ServerMessage =
  | { type: 'state'; state: PublicRoomState }
  | { type: 'error'; code: ErrorCode; message: string; retryable?: boolean }
  | { type: 'guessAccepted'; guess: LatLng }
  | { type: 'yourGuess'; guess: LatLng | null };

export interface RoomInfoResponse {
  exists: boolean;
  phase: Phase | null;
  playerCount: number;
  maxPlayers: number;
  joinable: boolean;
  solo: boolean;
}

export interface RoomSession {
  code: string;
  playerId: string;
  playerToken: string;
  mapillaryToken: string;
  name: string;
  settings: Settings;
}

export interface AppConfig {
  hasServerToken: boolean;
  demoMode: boolean;
}

export interface CreateRoomRequest {
  name: string;
  token?: string;
  solo?: boolean;
  settings?: Settings;
}

export interface JoinRoomRequest {
  name: string;
}

export interface ApiErrorPayload {
  error: string;
  code: ErrorCode;
}
