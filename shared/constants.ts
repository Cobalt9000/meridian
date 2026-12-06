import type { RoundCount, RoundSeconds, Settings } from './types';

export const MAX_PLAYERS = 8;
export const SOLO_MAX_PLAYERS = 1;
export const MIN_NAME_LENGTH = 1;
export const MAX_NAME_LENGTH = 16;

export const ROOM_CODE_LENGTH = 6;
/** No 0/O/1/I to keep room codes easy to read aloud. */
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const ROUND_COUNT_OPTIONS: readonly RoundCount[] = [3, 5, 10];
export const ROUND_SECONDS_OPTIONS: readonly RoundSeconds[] = [60, 120, 180];
export const DEFAULT_SETTINGS: Settings = { rounds: 5, roundSeconds: 120 };

export const MAX_SCORE = 5000;
export const PERFECT_DISTANCE_KM = 0.025;
export const SCORE_WORLD_SCALE_KM = 14917;
export const EARTH_RADIUS_KM = 6371.0088;

export const REVEAL_MS = 10_000;
export const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const DISCONNECTED_PLAYER_TTL_MS = 10 * 60 * 1000;
export const GUESS_GRACE_MS = 750;

export const PLAYER_COLORS = [
  '#5eead4',
  '#60a5fa',
  '#f472b6',
  '#fbbf24',
  '#a78bfa',
  '#34d399',
  '#fb7185',
  '#38bdf8',
  '#facc15',
  '#c084fc',
] as const;

/** Half-width of the discovery bbox in degrees. 0.06 x 0.06 = 0.0036 sq deg. */
export const DISCOVERY_BBOX_HALF_SIZE = 0.03;
export const MAX_DISCOVERY_ATTEMPTS = 8;
export const MAPILLARY_API = 'https://graph.mapillary.com';
export const MAPILLARY_IMAGE_FIELDS =
  'id,geometry,computed_geometry,sequence,is_pano,captured_at';
