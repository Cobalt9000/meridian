import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Compass,
  Dices,
  Globe2,
  KeyRound,
  Map,
  MapPin,
  Sparkles,
  UserRound,
  Users,
} from 'lucide-react';
import type { AppConfig } from '@shared/types';
import { DEFAULT_SETTINGS } from '@shared/constants';
import { HeroPreview } from '@/components/HeroPreview';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge, Button, ErrorNote } from '@/components/ui';
import { ApiError, createRoom, fetchConfig, joinRoom } from '@/lib/api';
import { loadIdentity, randomName, saveIdentity, saveSession } from '@/lib/session';
import { cn } from '@/lib/utils';

const CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

export function HomePage() {
  const navigate = useNavigate();
  const identity = useRef(loadIdentity());
  const tokenAutoOpened = useRef(false);

  const [name, setName] = useState(identity.current.name);
  const [token, setToken] = useState(identity.current.token);
  const [joinCode, setJoinCode] = useState('');
  const [tokenOpen, setTokenOpen] = useState(false);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [busy, setBusy] = useState<'create' | 'solo' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchConfig()
      .then((value) => {
        if (!cancelled) setConfig(value);
      })
      .catch(() => {
        if (!cancelled) setConfig(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (tokenAutoOpened.current || !config) return;
    if (!config.hasServerToken && !config.demoMode && !identity.current.token) {
      tokenAutoOpened.current = true;
      setTokenOpen(true);
    }
  }, [config]);

  const needsToken = config !== null && !config.hasServerToken && !config.demoMode;

  function remember(nextName: string) {
    saveIdentity({ name: nextName, token: token.trim() });
  }

  async function createGame(solo: boolean) {
    setError(null);
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Choose a nickname before creating a room.');
      return;
    }
    if (needsToken && !token.trim()) {
      setTokenOpen(true);
      setError('A free Mapillary client token is required to host. Add one below.');
      return;
    }

    setBusy(solo ? 'solo' : 'create');
    try {
      const session = await createRoom({
        name: cleanName,
        token: token.trim() || undefined,
        solo,
        settings: { ...DEFAULT_SETTINGS },
      });
      remember(session.name);
      saveSession(session);
      navigate(`/room/${session.code}`);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not open a room. Check your connection and try again.',
      );
      setBusy(null);
    }
  }

  async function joinGame(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const cleanName = name.trim();
    const code = joinCode.trim().toUpperCase();
    if (!cleanName) {
      setError('Choose a nickname before joining.');
      return;
    }
    if (!CODE_PATTERN.test(code)) {
      setError('Room codes are six characters. Check the code and try again.');
      return;
    }

    setBusy('join');
    try {
      const session = await joinRoom(code, { name: cleanName });
      remember(session.name);
      saveSession(session);
      navigate(`/room/${session.code}`);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not join that room. Check your connection and try again.',
      );
      setBusy(null);
    }
  }

  return (
    <div className="app-bg relative min-h-dvh overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(ellipse_50%_60%_at_50%_0%,rgba(94,234,212,0.12),transparent_70%)]" />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <Logo />
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-muted sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-mint shadow-[0_0_8px_rgba(94,234,212,0.7)]" />
            No game accounts. No paywall.
          </span>
          <a
            href="#how"
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:text-chalk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
          >
            How it works
          </a>
          <ThemeToggle />
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-5 pb-16 sm:px-8">
        <section className="grid items-center gap-10 pb-16 pt-4 lg:grid-cols-[1.04fr_0.96fr] lg:gap-14 lg:pb-24 lg:pt-10">
          <div className="animate-fade-up">
            <Badge tone="mint" className="mb-5">
              <Sparkles className="h-3 w-3" />
              Free real-street guessing
            </Badge>

            <h1 className="font-display text-[clamp(2.7rem,6.2vw,4.7rem)] font-semibold leading-[0.94] tracking-[-0.055em] text-chalk">
              Read the street.
              <br />
              <span className="bg-gradient-to-r from-mint via-mint-hover to-sky bg-clip-text text-transparent">
                Pin the planet.
              </span>
            </h1>

            <p className="mt-6 max-w-[30rem] text-pretty text-[15px] leading-relaxed text-muted sm:text-base">
              Drop into a random 360° street anywhere on Earth. Find the clues, place your
              guess, and race your friends to the map. Built on open imagery — no
              subscriptions, no game accounts.
            </p>

            <div className="mt-7 flex flex-wrap gap-2">
              {[
                { icon: Globe2, label: 'Real 360° streets' },
                { icon: Users, label: 'Live rooms · 8 players' },
                { icon: Map, label: 'Solo practice' },
                { icon: Check, label: 'No sign-up' },
              ].map(({ icon: Icon, label }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] px-3 py-1.5 text-[11.5px] font-medium text-chalk-soft"
                >
                  <Icon className="h-3.5 w-3.5 text-mint" />
                  {label}
                </span>
              ))}
            </div>

            <div className="mt-10 hidden max-w-[540px] lg:block">
              <HeroPreview />
            </div>
          </div>

          <div id="play" className="w-full scroll-mt-24 lg:justify-self-end">
            <div className="glass relative w-full overflow-hidden rounded-[26px] p-5 sm:p-6 lg:max-w-[470px]">
              <div className="pointer-events-none absolute inset-x-12 top-0 h-px bg-gradient-to-r from-transparent via-mint/50 to-transparent" />
              <div className="mb-5 flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-xl font-semibold tracking-tight text-chalk">
                    Play a round
                  </h2>
                  <p className="mt-1 text-[12.5px] text-muted">
                    Takes ten seconds to set up.
                  </p>
                </div>
                <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]">
                  <MapPin className="h-4 w-4 text-mint" />
                </div>
              </div>

              <label htmlFor="nickname" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.13em] text-muted">
                Nickname
              </label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" />
                <input
                  id="nickname"
                  value={name}
                  maxLength={16}
                  autoComplete="nickname"
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Atlas"
                  className="field field-lg pl-10 pr-12"
                />
                <button
                  type="button"
                  onClick={() => setName(randomName())}
                  title="Random nickname"
                  aria-label="Generate a random nickname"
                  className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-muted-2 transition-colors hover:bg-white/[0.06] hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  <Dices className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-2">Shown to players in your room.</p>

              <Button
                type="button"
                variant="primary"
                size="lg"
                className="mt-4 w-full justify-between px-4"
                onClick={() => void createGame(false)}
                loading={busy === 'create'}
                disabled={busy !== null}
              >
                <span className="flex items-center gap-2">
                  <PlayIcon />
                  Create a room
                </span>
                <ArrowRight className="h-4 w-4" />
              </Button>
              <p className="mt-2 text-center text-[11px] text-muted-2">
                5 rounds · 2 minutes each · 2–8 players
              </p>

              <div className="my-5 flex items-center gap-3">
                <div className="hairline" />
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-2">
                  or join a room
                </span>
                <div className="hairline" />
              </div>

              <form onSubmit={(event) => void joinGame(event)} className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs text-muted-2">
                    #
                  </span>
                  <input
                    value={joinCode}
                    onChange={(event) =>
                      setJoinCode(
                        event.target.value
                          .toUpperCase()
                          .replace(/[^ABCDEFGHJKLMNPQRSTUVWXYZ23456789]/g, '')
                          .slice(0, 6),
                      )
                    }
                    placeholder="ROOM CODE"
                    aria-label="Six-character room code"
                    maxLength={6}
                    spellCheck={false}
                    autoCapitalize="characters"
                    className="field h-11 pl-8 font-mono tracking-[0.22em] placeholder:tracking-[0.16em]"
                  />
                </div>
                <Button
                  type="submit"
                  variant="secondary"
                  className="shrink-0"
                  loading={busy === 'join'}
                  disabled={busy !== null}
                >
                  Join
                </Button>
              </form>

              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-ink/50">
                    <Compass className="h-4 w-4 text-sky" />
                  </span>
                  <div>
                    <p className="text-[12px] font-medium text-chalk">Practice solo</p>
                    <p className="text-[10.5px] text-muted-2">Same streets, no waiting.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void createGame(true)}
                  disabled={busy !== null}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-semibold text-mint transition-colors hover:bg-mint/10 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  {busy === 'solo' ? 'Starting…' : 'Start'}
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {error && <ErrorNote className="mt-4">{error}</ErrorNote>}

              <div className="mt-4 rounded-xl border border-white/[0.06] bg-shade">
                <button
                  type="button"
                  onClick={() => setTokenOpen((open) => !open)}
                  className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left focus-visible:outline-none"
                  aria-expanded={tokenOpen}
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0 text-muted-2" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium text-chalk-soft">Mapillary imagery token</span>
                    <span className="block truncate text-[10px] text-muted-2">
                      {config?.demoMode
                        ? 'Demo mode · no token needed'
                        : config?.hasServerToken
                          ? 'Provided by this server'
                          : needsToken
                            ? 'Required to host · saved on this device'
                            : 'Optional'}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-muted-2 transition-transform',
                      tokenOpen && 'rotate-180',
                    )}
                  />
                </button>

                {tokenOpen && (
                  <div className="animate-fade-in border-t border-white/[0.06] px-3 pb-3 pt-2.5">
                    {config?.hasServerToken ? (
                      <p className="text-[11px] leading-relaxed text-muted">
                        This server has its own free Mapillary client token. You can create and
                        join rooms without one.
                      </p>
                    ) : config?.demoMode ? (
                      <p className="text-[11px] leading-relaxed text-muted">
                        This server is running the built-in demo imagery provider. No Mapillary
                        token is needed.
                      </p>
                    ) : (
                      <>
                        <p className="mb-2 text-[11px] leading-relaxed text-muted">
                          Hosting needs a free Mapillary client token so everyone can load 360°
                          imagery. Joiners don't need one.
                        </p>
                        <input
                          type="password"
                          value={token}
                          onChange={(event) => setToken(event.target.value)}
                          placeholder="MLY|…"
                          aria-label="Mapillary client token"
                          spellCheck={false}
                          autoComplete="off"
                          className="field h-10 font-mono text-[11px]"
                        />
                        <a
                          href="https://www.mapillary.com/dashboard/developers"
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-mint hover:text-mint-hover"
                        >
                          Get a free client token
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                        <p className="mt-1.5 text-[10px] leading-relaxed text-muted-2">
                          Create a Mapillary account → Developers → register an app → copy the
                          client token. It stays on this device and is shared only with players
                          in your room so their viewers can load imagery.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <p className="mx-auto mt-3 max-w-[430px] text-center text-[10.5px] leading-relaxed text-muted-2">
              By playing you agree to be excellent to each other. Imagery © Mapillary
              contributors (CC BY-SA 4.0). Map data © OpenStreetMap contributors (ODbL).
            </p>
          </div>
        </section>

        <div className="mb-16 lg:hidden">
          <HeroPreview />
        </div>

        <section id="how" className="scroll-mt-20 border-t border-white/[0.06] pt-14">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-mint">
                How it works
              </p>
              <h2 className="font-display text-2xl font-semibold tracking-[-0.03em] text-chalk sm:text-3xl">
                Three steps to somewhere.
              </h2>
            </div>
            <p className="max-w-sm text-[12.5px] leading-relaxed text-muted">
              No downloads, no accounts, no subscription. Just a room code and a decent sense
              of direction.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {[
              {
                number: '01',
                icon: Users,
                title: 'Open a room',
                body: 'Create a lobby and share the six-character code. Up to eight friends can drop in for free.',
                tint: 'text-mint',
              },
              {
                number: '02',
                icon: Globe2,
                title: 'Read the street',
                body: 'Look around real 360° imagery. Hunt for signs, plates, terrain, and sunlight. You have two minutes.',
                tint: 'text-sky',
              },
              {
                number: '03',
                icon: MapPin,
                title: 'Pin & score',
                body: 'Place your guess on the world map. The closer you land, the more points you take into the next round.',
                tint: 'text-gold',
              },
            ].map(({ number, icon: Icon, title, body, tint }) => (
              <div
                key={number}
                className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5 transition-colors hover:border-white/[0.12] hover:bg-white/[0.04]"
              >
                <span className="absolute right-4 top-3 font-mono text-[11px] tracking-widest text-white/15">
                  {number}
                </span>
                <span className="mb-4 grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] bg-ink/60">
                  <Icon className={cn('h-4 w-4', tint)} />
                </span>
                <h3 className="font-display text-[15px] font-semibold text-chalk">{title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.06]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-5 py-6 text-[11px] text-muted-2 sm:flex-row sm:items-center sm:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Logo compact className="opacity-80" />
            <span className="hidden h-3 w-px bg-white/10 sm:block" aria-hidden="true" />
            <p className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3 w-3 text-mint" aria-hidden="true" />
              Created by{' '}
              <span className="font-medium text-muted transition-colors hover:text-mint">
                Suprith Shettigar
              </span>
            </p>
          </div>
          <p className="max-w-2xl leading-relaxed">
            Free and non-commercial. Street imagery by{' '}
            <a
              href="https://www.mapillary.com"
              target="_blank"
              rel="noreferrer"
              className="text-muted transition-colors hover:text-mint"
            >
              Mapillary
            </a>{' '}
            contributors (CC BY-SA 4.0). Maps by OpenStreetMap (ODbL) and OpenFreeMap. City
            data by GeoNames (CC BY 4.0). Not affiliated with Mapillary or GeoGuessr.
          </p>
        </div>
      </footer>
    </div>
  );
}

function PlayIcon() {
  return (
    <span className="grid h-6 w-6 place-items-center rounded-full bg-ink/10">
      <svg viewBox="0 0 12 12" className="h-3 w-3 translate-x-px" aria-hidden="true">
        <path d="M3 1.8v8.4L10 6 3 1.8Z" fill="currentColor" />
      </svg>
    </span>
  );
}
