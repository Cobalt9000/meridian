import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  Crown,
  LogOut,
  MapPin,
  Maximize2,
  Minimize2,
  Trophy,
} from 'lucide-react';
import type { PublicRoomState, PublicPlayer, LatLng, RoomSession } from '@shared/types';
import { Avatar, Badge, Button, IconButton } from '@/components/ui';
import { GuessMap } from '@/components/GuessMap';
import { Panorama } from '@/components/Panorama';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useNow } from '@/lib/useNow';
import type { RoomConnection } from '@/lib/useRoom';
import {
  cn,
  countryName,
  formatClock,
  formatDistance,
  formatScore,
} from '@/lib/utils';

export function GameView({
  session,
  room,
  state,
  onLeave,
}: {
  session: RoomSession;
  room: RoomConnection;
  state: PublicRoomState;
  onLeave: () => void;
}) {
  const phase = state.phase === 'reveal' ? 'reveal' : 'playing';
  const reveal = state.reveal;
  const round = state.round;
  const me = state.players.find((player) => player.id === session.playerId);
  const myResult = reveal?.results.find((result) => result.playerId === session.playerId);
  const locked = Boolean(room.myGuess) || Boolean(me?.hasGuessed);
  const isHost = state.hostId === session.playerId;
  const now = useNow(room.serverOffset, 250);

  const [draft, setDraft] = useState<LatLng | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [submitPending, setSubmitPending] = useState(false);
  const [showIntro, setShowIntro] = useState(false);

  const remainingMs =
    phase === 'playing' && round ? Math.max(0, round.endsAt - now) : 0;
  const durationMs = round ? Math.max(1, round.endsAt - round.startedAt) : 1;
  const fraction = Math.max(0, Math.min(1, remainingMs / durationMs));
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  const timeUp = phase === 'playing' && remainingMs <= 0;
  const urgent = phase === 'playing' && remainingSeconds <= 20;
  const revealRemaining =
    reveal && reveal.nextAt > 0 ? Math.max(0, Math.ceil((reveal.nextAt - now) / 1000)) : 0;
  const fullMap = phase === 'reveal' || expanded;
  const pickingDisabled = phase !== 'playing' || locked || timeUp || submitPending;

  useEffect(() => {
    setDraft(null);
    setExpanded(false);
    setSubmitPending(false);
  }, [round?.index]);

  useEffect(() => {
    if (locked || phase !== 'playing') setSubmitPending(false);
  }, [locked, phase]);

  useEffect(() => {
    if (room.error) setSubmitPending(false);
  }, [room.error]);

  useEffect(() => {
    if (phase !== 'playing' || !round) {
      setShowIntro(false);
      return;
    }
    setShowIntro(true);
    const timer = window.setTimeout(() => setShowIntro(false), 2400);
    return () => window.clearTimeout(timer);
  }, [phase, round?.index]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (event.key === 'm' || event.key === 'M') {
        if (phase === 'playing') setExpanded((value) => !value);
      } else if (event.key === 'Escape') {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  function pick(guess: LatLng) {
    if (pickingDisabled) return;
    setDraft(guess);
  }

  function submitGuess() {
    if (!draft || locked || submitPending || timeUp) return;
    if (!room.guess(draft.lat, draft.lng)) {
      setSubmitPending(false);
      return;
    }
    setSubmitPending(true);
  }

  function nextRound() {
    room.next();
  }

  if (!round && phase === 'playing') return null;

  const myDistance = myResult?.guess ? formatDistance(myResult.distanceKm) : 'No guess';
  const roundNumber = reveal?.roundIndex != null ? reveal.roundIndex + 1 : (round?.number ?? 1);

  return (
    <div className="fixed inset-0 overflow-hidden bg-night">
      <Panorama
        imageId={round?.imageId ?? ''}
        token={session.mapillaryToken}
      />

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-ink/55 via-transparent to-ink/45" />

      <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-start justify-between gap-2 p-2.5 sm:p-4">
        <div className="glass-soft pointer-events-auto flex items-center gap-2.5 rounded-2xl px-3 py-2 sm:gap-3">
          <div className="leading-none">
            <p className="mb-1 text-[8.5px] font-semibold uppercase tracking-[0.18em] text-muted-2">
              {phase === 'reveal' ? 'Results' : 'Round'}
            </p>
            <p className="font-display text-[13px] font-semibold text-chalk">
              {roundNumber}
              <span className="text-muted-2"> / {state.totalRounds}</span>
            </p>
          </div>

          {phase === 'playing' ? (
            <>
              <span className="h-7 w-px bg-white/[0.09]" />
              <div className="flex items-center gap-2">
                <TimerRing progress={fraction} urgent={urgent || timeUp} />
                <span
                  className={cn(
                    'min-w-[38px] font-mono text-[13px] font-semibold tabular-nums',
                    urgent || timeUp ? 'text-ember' : 'text-chalk',
                  )}
                >
                  {formatClock(remainingSeconds)}
                </span>
              </div>
            </>
          ) : (
            <>
              <span className="h-7 w-px bg-white/[0.09]" />
              <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-muted">
                <Trophy className="h-3.5 w-3.5 text-gold" />
                {reveal && reveal.nextAt > 0 ? `Next in ${revealRemaining}s` : 'Round complete'}
              </span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          <PlayerRail players={state.players} meId={session.playerId} hostId={state.hostId} />
          <ThemeToggle />
          <IconButton
            label="Leave room"
            onClick={onLeave}
            className="shrink-0 border-white/10 bg-ink/65 text-muted hover:text-ember"
          >
            <LogOut className="h-4 w-4" />
          </IconButton>
        </div>
      </header>

      {showIntro && phase === 'playing' && !expanded && (
        <div className="pointer-events-none fixed inset-x-0 top-[74px] z-40 flex justify-center">
          <div className="animate-fade-up rounded-full border border-white/10 bg-ink/65 px-4 py-2 text-[11px] font-medium text-chalk shadow-panel backdrop-blur-xl">
            <span className="mr-2 text-mint">Round {roundNumber}</span>
            Find the street. Read the clues.
          </div>
        </div>
      )}

      <section
        className={cn(
          'map-shell fixed z-30 flex flex-col overflow-hidden',
          fullMap
            ? 'inset-0 rounded-none border-0'
            : 'bottom-2.5 right-2.5 h-[clamp(188px,27vh,236px)] w-[min(94vw,372px)] rounded-2xl sm:bottom-4 sm:right-4',
        )}
      >
        {phase === 'playing' && !expanded && (
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-edge px-3">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-mint" />
              <span className="text-[11px] font-semibold text-chalk">Drop your pin</span>
              <span className="hidden text-[10px] text-muted-2 sm:inline">· click the map</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="hidden rounded border border-edge px-1.5 py-0.5 font-mono text-[9px] text-muted-2 sm:inline">
                M
              </span>
              <button
                type="button"
                onClick={() => setExpanded(true)}
                aria-label="Expand map"
                title="Expand map (M)"
                className="grid h-6 w-6 place-items-center rounded-md text-muted-2 transition-colors hover:bg-tint-strong hover:text-chalk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="relative min-h-0 flex-1">
          <GuessMap
            phase={phase}
            roundIndex={round?.index ?? reveal?.roundIndex ?? 0}
            draft={draft}
            myGuess={room.myGuess}
            players={state.players}
            reveal={reveal}
            disabled={pickingDisabled}
            expanded={fullMap}
            onPick={pick}
          />

          {expanded && phase === 'playing' && (
            <div className="absolute bottom-3 left-3 z-20 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Minimize map (Esc)"
                className="inline-flex items-center gap-1.5 rounded-lg border border-edge bg-ink/80 px-2.5 py-1.5 text-[11px] font-semibold text-chalk shadow-panel backdrop-blur-xl transition-colors hover:bg-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                <Minimize2 className="h-3.5 w-3.5 text-mint" />
                Minimize map
              </button>
              <a
                href="https://www.mapillary.com"
                target="_blank"
                rel="noreferrer"
                className="rounded bg-ink/60 px-1.5 py-1 text-[9px] font-medium text-muted-2 backdrop-blur transition-colors hover:text-mint"
              >
                Imagery © Mapillary
              </a>
            </div>
          )}
        </div>

        {phase === 'playing' && (
          <div className="flex shrink-0 items-center gap-2.5 border-t border-edge bg-panel px-2.5 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10.5px] font-medium text-chalk">
                {locked
                  ? 'Guess locked'
                  : timeUp
                    ? "Time's up"
                    : draft
                      ? 'Pin placed'
                      : 'No pin yet'}
              </p>
              <p className="truncate text-[9.5px] text-muted-2">
                {locked
                  ? 'Waiting for the reveal…'
                  : submitPending
                    ? 'Sending your guess…'
                    : 'Click anywhere on the map to move your pin.'}
              </p>
            </div>
            <Button
              variant={locked ? 'secondary' : 'primary'}
              size="sm"
              onClick={submitGuess}
              disabled={!draft || locked || timeUp || phase !== 'playing'}
              loading={submitPending}
              icon={locked ? <Check className="h-3.5 w-3.5 text-mint" /> : <MapPin className="h-3.5 w-3.5" />}
              className="shrink-0"
            >
              {locked ? 'Locked' : timeUp ? "Time's up" : 'Lock guess'}
            </Button>
          </div>
        )}

        {phase === 'reveal' && reveal && (
          <div className="pointer-events-none absolute inset-0 z-10">
            <div className="pointer-events-auto absolute inset-x-2 bottom-2 max-h-[calc(100dvh-90px)] sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[400px]">
              <div className="glass flex max-h-[calc(100dvh-90px)] flex-col overflow-hidden rounded-2xl">
                <div className="border-b border-white/[0.07] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <Badge tone="mint">Round {roundNumber} results</Badge>
                    <span className="font-mono text-[10px] tracking-[0.16em] text-muted-2">
                      {state.code}
                    </span>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted-2">
                        Correct location
                      </p>
                      <h2 className="mt-1 truncate font-display text-[22px] font-semibold leading-tight tracking-[-0.03em] text-chalk">
                        {countryName(reveal.location.countryCode)}
                      </h2>
                      <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] font-semibold tracking-[0.15em] text-muted">
                        <span className="h-1.5 w-1.5 rounded-full bg-mint" />
                        {reveal.location.countryCode}
                      </span>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-muted-2">
                        You scored
                      </p>
                      <p className="mt-0.5 font-mono text-[24px] font-semibold leading-none text-mint">
                        {formatScore(myResult?.score ?? 0)}
                      </p>
                      <p className="mt-1 text-[10px] text-muted-2">{myDistance} away</p>
                    </div>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  {[...reveal.results]
                    .sort((a, b) => b.score - a.score)
                    .map((result, index) => {
                      const player = state.players.find((entry) => entry.id === result.playerId);
                      if (!player) return null;
                      const isMe = player.id === session.playerId;
                      return (
                        <div
                          key={result.playerId}
                          className={cn(
                            'relative flex items-center gap-2.5 border-b border-white/[0.045] px-4 py-2 last:border-0',
                            isMe && 'bg-mint/[0.045]',
                          )}
                        >
                          <span className="w-3 shrink-0 text-right font-mono text-[9px] text-muted-2">
                            {index + 1}
                          </span>
                          <Avatar name={player.name} color={player.color} size="xs" />
                          <span className="min-w-0 flex-1 truncate text-[11.5px] font-medium text-chalk">
                            {player.name}
                            {isMe && <span className="ml-1.5 text-[9px] font-normal text-mint">you</span>}
                          </span>
                          <span className="shrink-0 font-mono text-[9.5px] text-muted-2">
                            {result.guess ? formatDistance(result.distanceKm) : 'No guess'}
                          </span>
                          <span className="w-12 shrink-0 text-right font-mono text-[10.5px] font-semibold text-mint">
                            +{formatScore(result.score)}
                          </span>
                          <span
                            className="absolute inset-x-0 bottom-0 h-px bg-current opacity-[0.08]"
                            style={{ color: player.color }}
                          />
                        </div>
                      );
                    })}
                </div>

                <div className="shrink-0 border-t border-edge bg-shade p-3">
                  {state.lastError ? (
                    <div className="mb-2 rounded-lg border border-ember/25 bg-ember/[0.08] px-2.5 py-2 text-[10.5px] leading-relaxed text-ember">
                      {state.lastError}
                    </div>
                  ) : null}

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-medium text-chalk">
                        {state.lastError
                          ? isHost
                            ? 'Next street failed to load.'
                            : 'Host is fixing the imagery.'
                          : reveal.finalRound
                            ? revealRemaining > 0
                              ? `Final scores in ${revealRemaining}s`
                              : 'Final scores incoming'
                            : revealRemaining > 0
                              ? `Next street in ${revealRemaining}s`
                              : 'Next street incoming'}
                      </p>
                      <p className="text-[9.5px] text-muted-2">
                        {isHost ? 'You can move things along.' : 'Sit tight, the host has controls.'}
                      </p>
                    </div>

                    {isHost ? (
                      <Button
                        variant={state.lastError ? 'secondary' : 'primary'}
                        size="sm"
                        onClick={nextRound}
                        disabled={room.connection !== 'online'}
                        icon={<ArrowRight className="h-3.5 w-3.5" />}
                        className="shrink-0"
                      >
                        {state.lastError
                          ? 'Try again'
                          : reveal.finalRound
                            ? 'See podium'
                            : 'Next street'}
                      </Button>
                    ) : (
                      <span className="shrink-0 rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-[10px] text-muted-2">
                        Waiting for host
                      </span>
                    )}
                  </div>

                  <a
                    href="https://www.mapillary.com"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 block text-center text-[9px] text-muted-2 transition-colors hover:text-mint"
                  >
                    Street imagery © Mapillary contributors
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function TimerRing({ progress, urgent }: { progress: number; urgent: boolean }) {
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 -rotate-90" aria-hidden="true">
      <circle cx="12" cy="12" r={radius} fill="none" stroke="var(--edge)" strokeWidth="2.5" />
      <circle
        cx="12"
        cy="12"
        r={radius}
        fill="none"
        stroke={urgent ? 'rgb(var(--ember))' : 'rgb(var(--mint))'}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - progress)}
        className="transition-[stroke-dashoffset] duration-200 ease-linear"
      />
    </svg>
  );
}

function PlayerRail({
  players,
  meId,
  hostId,
}: {
  players: PublicPlayer[];
  meId: string;
  hostId: string;
}) {
  return (
    <div className="glass-soft flex max-w-[calc(100vw-220px)] items-center gap-1 overflow-x-auto rounded-2xl p-1.5 [scrollbar-width:none] sm:max-w-[55vw] [&::-webkit-scrollbar]:hidden">
      {players.map((player) => (
        <div
          key={player.id}
          title={`${player.name}${player.id === hostId ? ' · host' : ''} · ${formatScore(player.score)} pts${player.connected ? '' : ' · away'}${
            player.hasGuessed ? ' · guessed' : ''
          }`}
          className={cn(
            'flex shrink-0 items-center gap-1.5 rounded-xl px-1 py-1 pr-2 transition-colors',
            player.id === meId && 'bg-mint/[0.08] ring-1 ring-inset ring-mint/15',
            !player.connected && 'opacity-40',
          )}
        >
          <span className="relative">
            <Avatar name={player.name} color={player.color} size="xs" />
            {player.hasGuessed && (
              <span className="absolute -bottom-0.5 -right-0.5 grid h-3 w-3 place-items-center rounded-full bg-mint text-ink ring-2 ring-night">
                <Check className="h-2 w-2" strokeWidth={3.5} />
              </span>
            )}
            {player.id === hostId && (
              <span className="absolute -right-1 -top-1 grid h-3 w-3 place-items-center rounded-full bg-night">
                <Crown className="h-2.5 w-2.5 text-gold" />
              </span>
            )}
          </span>
          <span className="min-w-[24px] font-mono text-[9.5px] font-medium tabular-nums text-chalk-soft">
            {formatScore(player.score)}
          </span>
        </div>
      ))}
    </div>
  );
}
