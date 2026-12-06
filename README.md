# Meridian

A free, real-time GeoGuessr-style game built on real 360° street imagery. Create a room, share a six-character code, and race up to seven friends to place your pin on the map. No game accounts, no subscriptions, no paid APIs.

- **Real streets** — global 360° panoramas from [Mapillary](https://www.mapillary.com)
- **Live rooms** — 2–8 players, ready states, host controls, reconnect support, host migration
- **Solo practice** — the same game engine, no waiting
- **Server-authoritative scoring** — 5,000 points per round, exponential distance decay, perfect within 25 m
- **Fast maps** — [MapLibre GL](https://maplibre.org) with the free [OpenFreeMap](https://openfreemap.org) dark style
- **Built to be free** — Cloudflare Workers Free + SQLite-backed Durable Objects, no database to manage

## Stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Panorama | MapillaryJS 4 |
| Guess map | MapLibre GL 6 + OpenFreeMap dark style |
| Realtime backend | Cloudflare Worker + one Durable Object per room |
| Room storage | Durable Objects SQLite storage (free-plan compatible) |
| Sockets | WebSocket Hibernation API |
| Validation | Zod, shared by client and worker |
| Tests | Vitest + a real HTTP/WebSocket smoke test |

## Quick start (demo mode, no accounts)

Requirements: Node 20+ and npm. The project is pinned to Node 20.10 in `.nvmrc`.

```bash
npm install
npm run dev:demo:all
```

Open <http://localhost:5173>. The worker runs on port 8787 with the built-in demo location provider, so you can test everything without a Mapillary token. Solo starts automatically; open a second browser tab to test a two-player room.

Other useful commands:

```bash
npm run dev            # real imagery: worker + Vite, token from .dev.vars or the UI
npm run dev:web        # Vite only (port 5173)
npm run dev:worker     # Worker only (port 8787), real provider
npm run dev:demo       # Worker only, demo provider (used by the smoke test)
npm run build          # typecheck + production client build to dist/
npm run typecheck      # app, worker and config typechecks
npm test               # unit tests
npm run smoke          # HTTP + WebSocket smoke test (needs `npm run dev:demo`)
```

## Bring real Mapillary imagery

1. Create a free [Mapillary account](https://www.mapillary.com/dashboard/developers).
2. Go to **Developers → Register application**, create an app, and copy its **client token**. It looks like `MLY|123456789|...`.
3. Pick one of these options:

### Option A — server-wide token (recommended)

Create `.dev.vars` in the project root:

```dotenv
MAPILLARY_TOKEN=MLY|...
```

Then run:

```bash
npm run dev
```

Every room uses the server token, so visitors never need to enter one.

### Option B — token per host

Run `npm run dev` without a token. The host pastes the token into the **Mapillary imagery token** panel on the home page when creating a room. It is saved in that browser's local storage and shared only with the players in that room so their viewers can load imagery. Joiners never need a token.

Use a **client token**, never a user access token or client secret. A Mapillary client token is necessarily visible to the browser so MapillaryJS can load imagery; treat it as an app identifier, not a password.

## Deploy to Cloudflare (free)

The project runs on the Workers **Free** plan. Durable Objects on the free plan must use SQLite storage, which this repo already configures via `new_sqlite_classes`.

```bash
npx wrangler login       # opens the browser once
npm run deploy           # first deploy: Worker, assets, DO namespace, room code
npx wrangler secret put MAPILLARY_TOKEN
npm run deploy           # optional: redeploy code after secrets/config changes
```

When prompted for the secret, paste the `MLY|...` client token. The first deploy works without a token (hosts can paste one per room); setting the secret enables token-free hosting for everyone.

Wrangler prints the public `https://<worker>.<subdomain>.workers.dev` URL. To use a custom domain, add it to the Worker in the Cloudflare dashboard (free) or set it in `wrangler.toml`. No payment method is required and no paid resource is used.

`wrangler.toml` contains the production configuration. `wrangler.dev.toml` is worker-only for local Vite proxying. Both use SQLite-backed Durable Objects.

## Staying inside the free tiers

These are the limits the architecture is designed around (reviewed December 2026):

| Service | Free allowance | How this app uses it |
| --- | --- | --- |
| Cloudflare Workers | 100,000 requests/day, 10 ms CPU/invocation | API calls and WebSocket upgrades |
| Cloudflare static assets | Free asset serving | React bundle, fonts, favicon |
| Durable Objects requests | 100,000 requests/day | Create/join/info, WebSocket connections, messages, alarms |
| Durable Objects duration | 13,000 GB-s/day | Hibernating sockets are not billed while idle |
| Durable Objects SQLite | 5M rows read/day, 100k rows written/day, 5 GB stored | One small room record per object; rooms auto-delete after 2 h |
| Mapillary Graph API | 10,000 search requests/min, 60,000 entity requests/min per app | 1–8 city bbox searches per round |
| Mapillary tile API | 50,000 requests/day (documented cap for `tiles.mapillary.com`) | Street imagery is loaded by MapillaryJS |

Practical notes:

- Incoming WebSocket messages are billed at a 20:1 ratio on Durable Objects. A room's ready/guess/next traffic is tiny; a 5-round, 8-player match is well under 100 Durable Object requests.
- The worker persists one room snapshot per state change and sets one alarm per round. That is roughly 100 storage writes per full match, leaving room for ~1,000 matches/day on the free write allowance.
- The real-world limit for a public deployment is usually Mapillary's imagery allowance and terms, not Cloudflare. This project is designed for friends, classrooms, and small communities. If you expect large public traffic, review Mapillary's current terms first.
- Free-plan limits fail closed: requests stop working when a free limit is exceeded, rather than silently billing you. Keep the account on the Workers Free plan.
- Mapillary imagery is CC BY-SA 4.0 and must be attributed. MapillaryJS renders the required attribution, and the game adds a visible "Street imagery © Mapillary contributors" credit in the reveal view. Map data is © OpenStreetMap contributors (ODbL) and is attributed by MapLibre/OpenFreeMap. Keep those credits intact.
- This project is non-commercial. Mapillary's terms and provider free tiers can change; check them before a commercial launch.

## How it works

```
Browser ── HTTP ──▶ Worker ──▶ Durable Object (room code)
   │                              │  SQLite: room snapshot + token
   └── WebSocket ─────────────────┘  Hibernation API
```

- A room code maps to a deterministic Durable Object ID (`idFromName(code)`), so no room-index database is needed.
- The Durable Object owns the lobby, timer, guesses, scores, reveal window, and host migration. Clients cannot submit their own score.
- Each round is picked server-side from a bundled list of 627 cities in 244 countries. The provider searches a small Mapillary bbox around a weighted-random city, excluding already-used image IDs and avoiding the same country twice in a row.
- Rounds last 60/120/180 seconds. Reveals last 10 seconds and can be skipped by the host. Scores follow `5000 × exp(-10 × km / 14917)`, with 5,000 for a guess within 25 m.
- Disconnected players are kept for 10 minutes, then pruned. A room with no activity expires after 2 hours and deletes its storage.
- No chat, no accounts, no analytics. A nickname and a browser session token are all that identify a player.

### Anti-cheat

This is a casual game. A determined player can inspect the image ID and use the public client token to look up coordinates. The server still owns scoring and timing, but imagery position is not secret from a technical user. Don't use it for ranked or prize play.

## Project layout

```
shared/       Types, constants, scoring, room state machine, Zod protocol
worker/       Cloudflare Worker router, Durable Object, Mapillary provider
src/          React app, routes, lobby/game/podium, MapLibre + Mapillary viewers
data/         cities.json (GeoNames seed list), optional pool.json
scripts/      City data generator, end-to-end room smoke test
tests/        Vitest tests for the shared engine
```

### Optional image pool

`data/pool.json` is an array of pre-seeded locations:

```json
[
  {
    "id": "mapillary-image-key",
    "lat": 48.8566,
    "lng": 2.3522,
    "countryCode": "FR",
    "city": "Paris"
  }
]
```

If the pool is non-empty, the provider uses it before live city discovery. The pool is currently empty by design, so every round is a fresh Mapillary search.

### Rebuilding the city list

Download `cities15000.zip` from [GeoNames](https://download.geonames.org/export/dump/), extract `cities15000.txt`, then:

```bash
node scripts/generate-cities.mjs --input /path/to/cities15000.txt
```

GeoNames data is CC BY 4.0.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| "A Mapillary client token is required" | No server token and demo mode is off. Add the token in the UI or `.dev.vars`. |
| "This street didn't load" | Invalid/expired token, Mapillary outage, or rate limit. Try another round or a fresh token. |
| Map tiles don't load | OpenFreeMap may be temporarily unavailable; retry the map. |
| Room not found / wandered off | The room was empty for 2 hours or never existed. Create a new room. |
| Local API requests fail | Ensure the worker is on port 8787 and Vite is proxying `/api` (the default `npm run dev*` scripts do this). |
| Wrangler complains about Node | Use Node 20+; this repo pins Wrangler 3.112 for Node 20.10 compatibility. |

## Credits

- Street-level imagery: [Mapillary](https://www.mapillary.com) contributors, CC BY-SA 4.0.
- Map data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL.
- Map style and tiles: [OpenFreeMap](https://openfreemap.org).
- City data: [GeoNames](https://www.geonames.org), CC BY 4.0.
- Not affiliated with Mapillary, Meta, GeoGuessr, or OpenFreeMap.

Check each provider's current terms before redistributing or commercializing the app. The game code is intended for personal and non-commercial use alongside these free services.
