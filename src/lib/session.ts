import type { RoomSession } from '@shared/types';

const IDENTITY_KEY = 'meridian:identity';
const SESSION_PREFIX = 'meridian:room:';

export interface Identity {
  name: string;
  token: string;
}

export function loadIdentity(): Identity {
  try {
    const raw = localStorage.getItem(IDENTITY_KEY);
    if (!raw) return { name: '', token: '' };
    const parsed = JSON.parse(raw) as Partial<Identity>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : '',
      token: typeof parsed.token === 'string' ? parsed.token : '',
    };
  } catch {
    return { name: '', token: '' };
  }
}

export function saveIdentity(identity: Identity): void {
  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  } catch {
    // Storage can be unavailable in private browsing; the game still works.
  }
}

function sessionKey(code: string): string {
  return `${SESSION_PREFIX}${code.toUpperCase()}`;
}

export function loadSession(code: string): RoomSession | null {
  try {
    const raw = localStorage.getItem(sessionKey(code));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RoomSession>;
    if (
      typeof parsed.code !== 'string' ||
      typeof parsed.playerId !== 'string' ||
      typeof parsed.playerToken !== 'string' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.settings?.rounds !== 'number' ||
      typeof parsed.settings?.roundSeconds !== 'number'
    ) {
      return null;
    }
    return {
      code: parsed.code,
      playerId: parsed.playerId,
      playerToken: parsed.playerToken,
      mapillaryToken: typeof parsed.mapillaryToken === 'string' ? parsed.mapillaryToken : '',
      name: parsed.name,
      settings: parsed.settings,
    };
  } catch {
    return null;
  }
}

export function saveSession(session: RoomSession): void {
  try {
    localStorage.setItem(sessionKey(session.code), JSON.stringify(session));
  } catch {
    // Ignore quota and privacy-mode errors.
  }
}

export function clearSession(code: string): void {
  try {
    localStorage.removeItem(sessionKey(code));
  } catch {
    // Ignore.
  }
}

const ADJECTIVES = [
  'Swift',
  'Quiet',
  'Golden',
  'Northern',
  'Hidden',
  'Solar',
  'Coastal',
  'Amber',
  'Lunar',
  'Wild',
  'Distant',
  'Bright',
];

const NOUNS = [
  'Falcon',
  'Compass',
  'Atlas',
  'Nomad',
  'Harbor',
  'Summit',
  'Voyager',
  'Ember',
  'Glacier',
  'Meridian',
  'Wayfarer',
  'Pilot',
];

export function randomName(): string {
  const adjective = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)] ?? 'Swift';
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)] ?? 'Falcon';
  return `${adjective} ${noun}`;
}
