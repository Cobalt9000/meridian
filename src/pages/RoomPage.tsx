import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Clock3,
  DoorOpen,
  MapPin,
  UserRound,
  Users,
} from 'lucide-react';
import type { RoomInfoResponse, RoomSession } from '@shared/types';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Badge, Button, ErrorNote, Spinner } from '@/components/ui';
import { ApiError, fetchRoomInfo, joinRoom } from '@/lib/api';
import { loadIdentity, loadSession, saveIdentity, saveSession } from '@/lib/session';
import { pluralize } from '@/lib/utils';
import { RoomSessionView } from '@/components/RoomSessionView';

export function RoomPage() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = (rawCode ?? '').toUpperCase();
  const [session, setSession] = useState<RoomSession | null>(() =>
    code ? loadSession(code) : null,
  );
  const [checking, setChecking] = useState(Boolean(session));

  useEffect(() => {
    if (!session) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    fetchRoomInfo(code)
      .then((info) => {
        if (cancelled) return;
        if (!info.exists) {
          setSession(null);
        }
        setChecking(false);
      })
      .catch(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [code, session]);

  if (!code) return <MissingRoom />;

  if (session && checking) {
    return (
      <div className="app-bg grid min-h-dvh place-items-center px-5">
        <div className="flex flex-col items-center gap-4">
          <Logo />
          <div className="flex items-center gap-2 text-xs text-muted">
            <Spinner className="h-4 w-4" />
            Finding room {code}…
          </div>
        </div>
      </div>
    );
  }

  if (!session) {
    return <JoinGate code={code} onJoined={setSession} />;
  }

  return <RoomSessionView session={session} />;
}

function JoinGate({
  code,
  onJoined,
}: {
  code: string;
  onJoined: (session: RoomSession) => void;
}) {
  const navigate = useNavigate();
  const identity = loadIdentity();
  const [name, setName] = useState(identity.name);
  const [info, setInfo] = useState<RoomInfoResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingInfo, setLoadingInfo] = useState(true);

  function refresh() {
    setLoadingInfo(true);
    setError(null);
    fetchRoomInfo(code)
      .then(setInfo)
      .catch((cause) => {
        setError(
          cause instanceof ApiError
            ? cause.message
            : 'Could not look up that room. Check your connection.',
        );
      })
      .finally(() => setLoadingInfo(false));
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setError('Choose a nickname to join.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await joinRoom(code, { name: clean });
      saveIdentity({ name: session.name, token: identity.token });
      saveSession(session);
      onJoined(session);
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Could not join that room. Check your connection and try again.',
      );
      setBusy(false);
    }
  }

  const joinable = info?.joinable === true;

  return (
    <div className="app-bg relative grid min-h-dvh place-items-center overflow-hidden px-5 py-10">
      <header className="absolute left-0 right-0 top-0">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
          <Link to="/" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={() => navigate('/')} icon={<ArrowLeft className="h-4 w-4" />}>
              Home
            </Button>
          </div>
        </div>
      </header>

      <div className="w-full max-w-[430px] animate-fade-up">
        <div className="glass overflow-hidden rounded-[26px] p-6">
          <div className="mb-5 flex items-center justify-between">
            <Badge tone="mint">
              <MapPin className="h-3 w-3" />
              Room invite
            </Badge>
            <span className="font-mono text-lg font-semibold tracking-[0.22em] text-chalk">
              {code}
            </span>
          </div>

          {loadingInfo ? (
            <div className="flex items-center gap-2 py-10 text-sm text-muted">
              <Spinner className="h-4 w-4" />
              Checking the room…
            </div>
          ) : info && !info.exists ? (
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-chalk">
                That room has wandered off.
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Room <span className="font-mono text-chalk">{code}</span> doesn't exist or has
                already expired. Ask your host for a fresh code.
              </p>
              <div className="mt-5 flex gap-2">
                <Button variant="primary" onClick={() => navigate('/')} icon={<ArrowLeft className="h-4 w-4" />}>
                  Back home
                </Button>
                <Button variant="ghost" onClick={refresh}>
                  Try again
                </Button>
              </div>
            </div>
          ) : info && !joinable ? (
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-chalk">
                The game has already started.
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                {info.solo
                  ? 'This is a solo practice room.'
                  : info.phase === 'lobby' && info.playerCount >= info.maxPlayers
                    ? 'This room is full. Ask the host to make space.'
                    : 'You can only join while the room is in its lobby. Ask your host to restart or send a new code.'}
              </p>
              <div className="mt-5 flex gap-2">
                <Button variant="primary" onClick={() => navigate('/')} icon={<ArrowLeft className="h-4 w-4" />}>
                  Back home
                </Button>
                <Button variant="ghost" onClick={refresh}>
                  Refresh
                </Button>
              </div>
            </div>
          ) : joinable ? (
            <>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-chalk">
                Pull up a chair.
              </h1>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                {info.playerCount} {pluralize(info.playerCount, 'player')} in the lobby · up to{' '}
                {info.maxPlayers} seats
              </p>

              <form onSubmit={(event) => void submit(event)} className="mt-5">
                <label htmlFor="join-name" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.13em] text-muted">
                  Your nickname
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-2" />
                  <input
                    id="join-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    maxLength={16}
                    autoFocus
                    placeholder="e.g. Atlas"
                    className="field field-lg pl-10"
                  />
                </div>
                {error && <ErrorNote className="mt-3">{error}</ErrorNote>}
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="mt-4 w-full"
                  loading={busy}
                  icon={<Users className="h-4 w-4" />}
                >
                  Join room
                </Button>
              </form>
            </>
          ) : (
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-chalk">
                Can't check this room.
              </h1>
              <p className="mt-2 text-sm text-muted">{error ?? 'Unknown room.'}</p>
              <Button variant="primary" className="mt-5" onClick={refresh} icon={<ArrowRight className="h-4 w-4" />}>
                Try again
              </Button>
            </div>
          )}
        </div>
        <p className="mt-4 text-center text-[10.5px] text-muted-2">
          Joining doesn't require a Mapillary token. The host supplies the imagery access.
        </p>
        <p className="mt-2 flex items-center justify-center gap-1.5 text-[10.5px] text-muted-2">
          <span className="h-1 w-1 rounded-full bg-mint/70" aria-hidden="true" />
          Created by <span className="font-medium text-muted">Suprith Shettigar</span>
        </p>
      </div>
    </div>
  );
}

function MissingRoom() {
  const navigate = useNavigate();
  return (
    <div className="app-bg grid min-h-dvh place-items-center px-5">
      <div className="glass max-w-sm rounded-3xl p-7 text-center">
        <span className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-ember/20 bg-ember/10">
          <DoorOpen className="h-5 w-5 text-ember" />
        </span>
        <h1 className="font-display text-xl font-semibold text-chalk">No room code here.</h1>
        <p className="mt-2 text-sm text-muted">Check the invite link and try again.</p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="primary" onClick={() => navigate('/')} icon={<ArrowLeft className="h-4 w-4" />}>
            Home
          </Button>
          <Button variant="ghost" icon={<Clock3 className="h-4 w-4" />} onClick={() => navigate('/#how')}>
            How it works
          </Button>
        </div>
      </div>
    </div>
  );
}
