import { describe, expect, it } from 'vitest';
import {
  addPlayer,
  advanceRoom,
  applyGuess,
  createRoomState,
  everyConnectedPlayerGuessed,
  haversineKm,
  normalizeName,
  pickFromPool,
  pruneDisconnectedPlayers,
  publicState,
  resetToLobby,
  revealRound,
  scoreForDistance,
  startRound,
  transferHost,
} from '../shared/game';
import {
  DEFAULT_SETTINGS,
  DISCONNECTED_PLAYER_TTL_MS,
  GUESS_GRACE_MS,
  MAX_SCORE,
  REVEAL_MS,
} from '../shared/constants';
import type { Location, RoomState } from '../shared/types';

const NOW = 1_700_000_000_000;
const TOKYO: Location = { id: 'img-tokyo', lat: 35.6812, lng: 139.7671, countryCode: 'JP' };
const PARIS: Location = { id: 'img-paris', lat: 48.8566, lng: 2.3522, countryCode: 'FR' };

function makeRoom(): RoomState {
  const room = createRoomState({
    code: 'ABC234',
    hostId: 'p1',
    hostToken: 'token-1',
    hostName: 'Host',
    solo: false,
    settings: { ...DEFAULT_SETTINGS },
    now: NOW,
  });
  addPlayer(room, { id: 'p2', token: 'token-2', name: 'Guest', now: NOW + 1000 });
  room.players[0]!.connected = true;
  room.players[1]!.connected = true;
  return room;
}

describe('scoring', () => {
  it('awards a perfect score within 25 metres', () => {
    expect(scoreForDistance(0)).toBe(MAX_SCORE);
    expect(scoreForDistance(0.025)).toBe(MAX_SCORE);
    expect(scoreForDistance(1)).toBeLessThan(MAX_SCORE);
    expect(scoreForDistance(1)).toBeGreaterThan(4990);
  });

  it('decays monotonically and never returns a negative score', () => {
    let previous = MAX_SCORE;
    for (const distance of [0.1, 1, 10, 100, 1000, 10000, 20000]) {
      const score = scoreForDistance(distance);
      expect(score).toBeLessThanOrEqual(previous);
      expect(score).toBeGreaterThanOrEqual(0);
      previous = score;
    }
    expect(scoreForDistance(-1)).toBe(0);
    expect(scoreForDistance(Number.NaN)).toBe(0);
  });
});

describe('haversineKm', () => {
  it('calculates a known intercity distance', () => {
    const london = { lat: 51.5074, lng: -0.1278 };
    const paris = { lat: 48.8566, lng: 2.3522 };
    expect(haversineKm(london, paris)).toBeCloseTo(343.5, 0);
  });

  it('is zero for the same point and symmetric otherwise', () => {
    const a = { lat: 12.9716, lng: 77.5946 };
    const b = { lat: -33.8688, lng: 151.2093 };
    expect(haversineKm(a, a)).toBe(0);
    expect(haversineKm(a, b)).toBeCloseTo(haversineKm(b, a), 9);
  });
});

describe('names and colours', () => {
  it('normalises whitespace and control characters', () => {
    expect(normalizeName('  Ada\u0000  Lovelace  ', [])).toBe('Ada Lovelace');
    expect(normalizeName('   ', [])).toBe('Explorer');
  });

  it('makes duplicate names unique within the room', () => {
    const players = [{ name: 'Ada' }, { name: 'Ada 2' }];
    expect(normalizeName('Ada', players)).toBe('Ada 3');
  });

  it('caps names at the maximum length', () => {
    expect(normalizeName('x'.repeat(50), []).length).toBe(16);
  });

  it('assigns distinct colours to new players', () => {
    const room = makeRoom();
    expect(room.players[0]!.color).not.toBe(room.players[1]!.color);
  });
});

describe('room lifecycle', () => {
  it('starts in the lobby and hides imagery coordinates from public state', () => {
    const room = makeRoom();
    expect(room.phase).toBe('lobby');
    expect(publicState(room, NOW).round).toBeNull();

    startRound(room, TOKYO, NOW);
    const visible = publicState(room, NOW);
    expect(visible.phase).toBe('playing');
    expect(visible.round?.imageId).toBe(TOKYO.id);
    expect(visible.round).not.toHaveProperty('location');
    expect(visible.reveal).toBeNull();
  });

  it('accepts one guess per player and rejects late guesses', () => {
    const room = makeRoom();
    startRound(room, TOKYO, NOW);

    expect(applyGuess(room, 'p1', { lat: 35.68, lng: 139.76 }, NOW + 1000).ok).toBe(true);
    expect(applyGuess(room, 'p1', { lat: 0, lng: 0 }, NOW + 2000)).toMatchObject({
      ok: false,
      code: 'ALREADY_GUESSED',
    });

    const round = room.round!;
    expect(
      applyGuess(room, 'p2', { lat: 0, lng: 0 }, round.endsAt + GUESS_GRACE_MS),
    ).toMatchObject({ ok: true });
    const second = makeRoom();
    startRound(second, TOKYO, NOW);
    expect(
      applyGuess(second, 'p1', { lat: 0, lng: 0 }, second.round!.endsAt + GUESS_GRACE_MS + 1),
    ).toMatchObject({ ok: false, code: 'TOO_LATE' });
  });

  it('reveals results together and updates total scores', () => {
    const room = makeRoom();
    startRound(room, TOKYO, NOW);

    applyGuess(room, 'p1', TOKYO, NOW + 1000);
    applyGuess(room, 'p2', { lat: 48.8566, lng: 2.3522 }, NOW + 2000);
    expect(everyConnectedPlayerGuessed(room)).toBe(true);

    const reveal = revealRound(room, NOW + 3000);
    expect(room.phase).toBe('reveal');
    expect(reveal.location.countryCode).toBe('JP');
    expect(reveal.results).toHaveLength(2);

    const host = reveal.results.find((result) => result.playerId === 'p1')!;
    const guest = reveal.results.find((result) => result.playerId === 'p2')!;
    expect(host.distanceKm).toBe(0);
    expect(host.score).toBe(MAX_SCORE);
    expect(guest.score).toBeGreaterThanOrEqual(0);
    expect(guest.score).toBeLessThan(MAX_SCORE);

    expect(room.players[0]!.score).toBe(MAX_SCORE);
    expect(room.players[1]!.score).toBe(guest.score);
  });

  it('gives zero to players who did not guess', () => {
    const room = makeRoom();
    startRound(room, PARIS, NOW);
    applyGuess(room, 'p1', PARIS, NOW + 1000);
    const reveal = revealRound(room, NOW + 2000);
    const guest = reveal.results.find((result) => result.playerId === 'p2')!;
    expect(guest.score).toBe(0);
    expect(guest.distanceKm).toBeNull();
    expect(guest.guess).toBeNull();
  });

  it('advances rounds and finishes after the configured count', () => {
    const room = makeRoom();
    room.settings.rounds = 3;

    for (let index = 0; index < 3; index += 1) {
      startRound(room, index === 0 ? TOKYO : PARIS, NOW + index * 100_000);
      applyGuess(room, 'p1', PARIS, NOW + index * 100_000 + 1000);
      revealRound(room, NOW + index * 100_000 + 2000);
      const result = advanceRoom(room, NOW + index * 100_000 + 3000);
      if (index < 2) {
        expect(result).toBe('next');
        expect(room.phase).toBe('reveal');
      } else {
        expect(result).toBe('finished');
        expect(room.phase).toBe('finished');
      }
    }
  });

  it('resets scores and used images when returning to the lobby', () => {
    const room = makeRoom();
    startRound(room, TOKYO, NOW);
    applyGuess(room, 'p1', TOKYO, NOW + 1000);
    revealRound(room, NOW + 2000);
    resetToLobby(room, NOW + 3000);

    expect(room.phase).toBe('lobby');
    expect(room.players.every((player) => player.score === 0)).toBe(true);
    expect(room.players[0]!.ready).toBe(true);
    expect(room.players[1]!.ready).toBe(false);
    expect(room.usedImageIds).toEqual([]);
    expect(room.round).toBeNull();
  });

  it('publishes reveal distances and scores without leaking the city name', () => {
    const room = makeRoom();
    startRound(room, TOKYO, NOW);
    applyGuess(room, 'p1', TOKYO, NOW + 1000);
    const reveal = revealRound(room, NOW + 2000);
    const visible = publicState(room, NOW + 2000);

    expect(visible.phase).toBe('reveal');
    expect(visible.reveal?.nextAt).toBe(NOW + 2000 + REVEAL_MS);
    expect(visible.reveal?.location.countryCode).toBe('JP');
    expect(visible.reveal?.location).not.toHaveProperty('city');
    expect(visible.reveal?.results).toEqual(reveal.results);
  });

  it('migrates the host to the earliest connected player', () => {
    const room = makeRoom();
    expect(transferHost(room)).toBeUndefined();
    expect(room.hostId).toBe('p1');

    room.players[0]!.connected = false;
    transferHost(room);
    expect(room.hostId).toBe('p2');

    room.players[0]!.connected = true;
    transferHost(room);
    expect(room.hostId).toBe('p2');
  });

  it('prunes players only after the disconnect TTL', () => {
    const room = makeRoom();
    room.players[1]!.connected = false;
    room.players[1]!.lastSeen = NOW;

    expect(pruneDisconnectedPlayers(room, NOW + DISCONNECTED_PLAYER_TTL_MS - 1)).toBe(false);
    expect(room.players).toHaveLength(2);

    expect(pruneDisconnectedPlayers(room, NOW + DISCONNECTED_PLAYER_TTL_MS)).toBe(true);
    expect(room.players).toHaveLength(1);
    expect(room.hostId).toBe('p1');
  });
});

describe('pool selection', () => {
  const pool: Location[] = [
    TOKYO,
    PARIS,
    { id: 'img-berlin', lat: 52.52, lng: 13.405, countryCode: 'DE' },
  ];

  it('never reuses an image while alternatives exist', () => {
    expect(pickFromPool(pool, ['img-tokyo', 'img-paris'], null, () => 0)?.id).toBe('img-berlin');
  });

  it('avoids repeating the previous country when possible', () => {
    const twoJapan = [...pool, { ...TOKYO, id: 'img-tokyo-2' }];
    const picked = pickFromPool(twoJapan, [], 'JP', () => 0);
    expect(picked?.countryCode).not.toBe('JP');
  });

  it('falls back to reuse when the pool is exhausted', () => {
    expect(pickFromPool(pool, pool.map((entry) => entry.id), null, () => 0.99)).not.toBeNull();
  });
});
