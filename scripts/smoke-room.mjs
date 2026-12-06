#!/usr/bin/env node
/**
 * End-to-end smoke test for the local demo worker.
 *
 *   1. Start the API worker:  npm run dev:demo
 *   2. In another shell:     npm run smoke
 *
 * Uses only the built-in demo imagery provider, so no Mapillary token is
 * required. Exercises create -> join -> lobby -> 3 rounds -> podium -> rematch
 * over both the HTTP API and real WebSockets.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import WebSocket from 'ws';

const BASE = (process.env.SMOKE_BASE ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const WS_BASE = BASE.replace(/^http/, 'ws');
const ROUNDS = 3;
const WAIT_TIMEOUT_MS = Number(process.env.SMOKE_TIMEOUT_MS ?? 12_000);

async function api(path, init = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(10_000),
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body };
}

class Client {
  constructor(label, session) {
    this.label = label;
    this.session = session;
    this.messages = [];
    this.waiters = [];
    this.closed = false;
  }

  async connect() {
    const url = new URL(
      `${WS_BASE}/api/rooms/${this.session.code}/ws?playerId=${encodeURIComponent(
        this.session.playerId,
      )}&token=${encodeURIComponent(this.session.playerToken)}`,
    );
    this.ws = new WebSocket(url);
    this.ws.on('message', (data) => {
      const raw = data.toString();
      if (raw === 'pong') return;
      let message;
      try {
        message = JSON.parse(raw);
      } catch {
        return;
      }
      this.messages.push(message);
      this.flush();
    });
    this.ws.on('close', () => {
      this.closed = true;
      this.flush();
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${this.label}: socket open timeout`)), 8000);
      this.ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.once('error', (error) => {
        clearTimeout(timer);
        reject(new Error(`${this.label}: ${error.message}`));
      });
    });
    return this;
  }

  flush() {
    for (const waiter of [...this.waiters]) {
      const found = this.messages.find(waiter.predicate);
      if (found) {
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        clearTimeout(waiter.timer);
        waiter.resolve(found);
      }
    }
  }

  waitFor(predicate, label, timeout = WAIT_TIMEOUT_MS) {
    const found = this.messages.find(predicate);
    if (found) return Promise.resolve(found);
    return new Promise((resolve, reject) => {
      const waiter = { predicate, resolve };
      waiter.timer = setTimeout(() => {
        this.waiters.splice(this.waiters.indexOf(waiter), 1);
        const tail = this.messages.slice(-3).map((message) => message.type).join(', ');
        reject(new Error(`${this.label}: timed out waiting for ${label} (recent: ${tail || 'none'})`));
      }, timeout);
      this.waiters.push(waiter);
    });
  }

  waitForState(predicate, label, timeout) {
    return this.waitFor(
      (message) => message.type === 'state' && predicate(message.state),
      label,
      timeout,
    ).then((message) => message.state);
  }

  send(message) {
    assert.equal(this.ws.readyState, WebSocket.OPEN, `${this.label}: socket not open`);
    this.ws.send(JSON.stringify(message));
  }

  close() {
    try {
      this.ws?.close(1000, 'smoke test done');
    } catch {
      // already closed
    }
  }
}

function assertState(condition, message) {
  assert.ok(condition, message);
}

async function main() {
  const config = await api('/api/config');
  assert.equal(config.status, 200, `config status ${config.status}`);
  assert.ok(
    config.body.demoMode || config.body.hasServerToken,
    'Run the demo provider or configure a Mapillary token',
  );

  const codeSeed = Math.random().toString(36).slice(2, 6).toUpperCase();

  const created = await api('/api/rooms', {
    method: 'POST',
    body: JSON.stringify({
      name: `Host ${codeSeed}`,
      settings: { rounds: ROUNDS, roundSeconds: 60 },
    }),
  });
  assert.equal(created.status, 201, `create failed: ${JSON.stringify(created.body)}`);
  const hostSession = created.body;
  assert.match(hostSession.code, /^[A-HJ-NP-Z2-9]{6}$/, 'room code shape');
  assert.ok(hostSession.playerId && hostSession.playerToken, 'host session credentials');

  const info = await api(`/api/rooms/${hostSession.code}`);
  assert.equal(info.status, 200);
  assert.equal(info.body.exists, true);
  assert.equal(info.body.playerCount, 1);
  assert.equal(info.body.phase, 'lobby');

  const joined = await api(`/api/rooms/${hostSession.code}/join`, {
    method: 'POST',
    body: JSON.stringify({ name: `Guest ${codeSeed}` }),
  });
  assert.equal(joined.status, 200, `join failed: ${JSON.stringify(joined.body)}`);
  const guestSession = joined.body;
  assert.equal(guestSession.code, hostSession.code);
  assert.equal(guestSession.settings.rounds, ROUNDS);

  const full = await api(`/api/rooms/${hostSession.code}`, {
    method: 'POST',
    body: JSON.stringify({ name: 'Extra' }),
  });
  assert.equal(full.status, 405, 'info endpoint rejects POST');

  const host = await new Client('host', hostSession).connect();
  const guest = await new Client('guest', guestSession).connect();
  clients = [host, guest];

  const lobby = await host.waitForState(
    (state) => state.phase === 'lobby' && state.players.length === 2,
    'two-player lobby',
  );
  assert.equal(lobby.hostId, hostSession.playerId);

  host.send({ type: 'ready', ready: true });
  guest.send({ type: 'ready', ready: true });
  await host.waitForState(
    (state) => state.phase === 'lobby' && state.players.every((player) => player.ready),
    'both players ready',
  );

  let lastState = await Promise.resolve(lobby);
  host.send({ type: 'start' });

  for (let round = 0; round < ROUNDS; round += 1) {
    const playing = await host.waitForState(
      (state) => state.phase === 'playing' && state.round?.number === round + 1,
      `round ${round + 1} playing`,
    );
    assert.equal(playing.round.index, round);
    assert.equal(playing.totalRounds, ROUNDS);
    assert.ok(Date.parse(new Date(playing.serverNow).toISOString()), 'serverNow is a timestamp');
    assert.ok(playing.players.every((player) => !player.hasGuessed), 'no guesses at round start');

    host.send({ type: 'guess', lat: 48.8566, lng: 2.3522 });
    guest.send({ type: 'guess', lat: 40.7128, lng: -74.006 });

    await host.waitFor((message) => message.type === 'guessAccepted', 'guess accepted');
    const reveal = await host.waitForState(
      (state) => state.phase === 'reveal' && state.reveal?.roundIndex === round,
      `round ${round + 1} reveal`,
    );
    assert.equal(reveal.reveal.results.length, 2, 'two reveal results');
    assert.ok(reveal.reveal.results.every((result) => Number.isFinite(result.score)));
    assert.ok(reveal.reveal.results.every((result) => result.guess !== null));
    assert.ok(reveal.reveal.results.every((result) => result.score >= 0), 'scores are non-negative');

    host.send({ type: 'next' });
    lastState = reveal;

    if (round < ROUNDS - 1) {
      await host.waitForState(
        (state) => state.phase === 'playing' && state.round?.number === round + 2,
        `round ${round + 2} after next`,
      );
    }
  }

  const finished = await host.waitForState(
    (state) => state.phase === 'finished',
    'finished phase',
  );
  assert.equal(finished.reveal?.roundIndex, ROUNDS - 1, 'final reveal is kept for context');
  assert.ok(finished.players.some((player) => player.score > 0), 'scores carried to podium');
  assert.ok(finished.totalRounds === ROUNDS);
  assert.ok(lastState.phase === 'reveal');

  host.send({ type: 'restart' });
  const rematch = await guest.waitForState(
    (state) => state.phase === 'lobby' && state.players.length === 2,
    'rematch lobby',
  );
  assert.equal(rematch.players.length, 2);
  assert.ok(rematch.players.every((player) => player.score === 0), 'scores reset');

  const leaveInfoBefore = await api(`/api/rooms/${hostSession.code}`);

  host.send({ type: 'leave' });
  await sleep(300);
  const afterLeave = await guest.waitForState(
    (state) => state.players.length === 1,
    'guest sees host leave',
  );
  assert.notEqual(afterLeave.hostId, hostSession.playerId, 'host migrated after leave');
  assert.equal(afterLeave.hostId, guestSession.playerId);

  const infoAfter = await api(`/api/rooms/${hostSession.code}`);
  assert.equal(infoAfter.body.playerCount, 1);
  assert.equal(leaveInfoBefore.body.playerCount, 2);

  host.close();
  guest.close();

  console.log(`\n  smoke passed — room ${hostSession.code}`);
  console.log(`  config: ${JSON.stringify(config.body)}`);
  console.log(`  rounds played: ${ROUNDS}, rematch + host migration verified\n`);
}

let clients = [];

main()
  .then(() => {
    for (const client of clients) client.close();
    process.exit(0);
  })
  .catch((error) => {
    for (const client of clients) client.close();
    console.error(`\n  smoke failed — ${error.message}\n`);
    process.exit(1);
  });
