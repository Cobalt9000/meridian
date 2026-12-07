import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Crown,
  DoorOpen,
  Home,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { PublicRoomState, RoomSession } from '@shared/types';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Avatar, Badge, Button } from '@/components/ui';
import type { RoomConnection } from '@/lib/useRoom';
import { clearSession } from '@/lib/session';
import { cn, formatScore } from '@/lib/utils';

export function PodiumView({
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
  const navigate = useNavigate();
  const [restarting, setRestarting] = useState(false);
  const isHost = state.hostId === session.playerId;
  const sorted = [...state.players].sort(
    (a, b) => b.score - a.score || a.name.localeCompare(b.name),
  );
  const winner = sorted[0];
  const podium = [sorted[1], sorted[0], sorted[2]];
  const rest = sorted.slice(3);
  const maxScore = state.totalRounds * 5000;

  useEffect(() => {
    if (room.error) setRestarting(false);
  }, [room.error]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let cancelled = false;
    void import('canvas-confetti').then(({ default: confetti }) => {
      if (cancelled) return;
      const colors = ['#5eead4', '#f5c451', '#60a5fa', '#f472b6', '#e6edf6'];
      confetti({
        particleCount: 90,
        spread: 72,
        origin: { y: 0.28 },
        colors,
        scalar: 0.9,
        disableForReducedMotion: true,
      });
      window.setTimeout(() => {
        if (cancelled) return;
        confetti({
          particleCount: 55,
          spread: 110,
          origin: { y: 0.24, x: 0.82 },
          colors,
          scalar: 0.75,
          disableForReducedMotion: true,
        });
      }, 300);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function rematch() {
    setRestarting(true);
    if (!room.restart()) setRestarting(false);
  }

  function leave() {
    room.leave();
    clearSession(state.code);
    navigate('/');
  }

  return (
    <div className="app-bg relative min-h-dvh overflow-hidden pb-10">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[500px] bg-[radial-gradient(ellipse_60%_60%_at_50%_0%,rgba(245,196,81,0.1),transparent_70%),radial-gradient(ellipse_45%_45%_at_80%_20%,rgba(94,234,212,0.08),transparent_70%)]" />

      <header className="relative z-10 border-b border-white/[0.06] bg-ink/20 backdrop-blur-sm">
        <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-[10px] tracking-[0.18em] text-muted-2 sm:inline">
              ROOM {state.code}
            </span>
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={onLeave} icon={<DoorOpen className="h-3.5 w-3.5" />}>
              Leave
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-4xl px-4 pt-10 sm:px-6 sm:pt-14">
        <div className="text-center">
          <Badge tone="gold" className="mb-4">
            <Trophy className="h-3 w-3" />
            Final standings
          </Badge>
          <p className="mb-2 text-[11px] uppercase tracking-[0.22em] text-muted-2">
            {state.solo ? 'Practice complete' : 'The world has been read'}
          </p>
          <h1 className="font-display text-4xl font-semibold tracking-[-0.05em] text-chalk sm:text-5xl">
            {winner ? winner.name : 'No winner'} <span className="text-gold">takes it.</span>
          </h1>
          <p className="mt-3 text-sm text-muted">
            {winner ? formatScore(winner.score) : 0} points across {state.totalRounds} rounds
            <span className="text-muted-2"> · {formatScore(maxScore)} perfect</span>
          </p>
        </div>

        <div className="mt-10">
          {state.solo && winner ? (
            <div className="glass mx-auto max-w-sm rounded-[26px] p-6 text-center">
              <div className="relative mx-auto w-fit">
                <Avatar name={winner.name} color={winner.color} size="lg" className="mx-auto h-20 w-20 text-xl" />
                <span className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full border border-gold/30 bg-gold/15">
                  <Crown className="h-4 w-4 text-gold" />
                </span>
              </div>
              <p className="mt-4 font-display text-xl font-semibold text-chalk">{winner.name}</p>
              <p className="mt-1 font-mono text-3xl font-semibold text-mint">{formatScore(winner.score)}</p>
              <p className="mt-1 text-[11px] text-muted-2">points this run</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                  <p className="text-[9px] uppercase tracking-wider text-muted-2">Rounds</p>
                  <p className="mt-0.5 font-mono text-sm text-chalk">{state.totalRounds}</p>
                </div>
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2">
                  <p className="text-[9px] uppercase tracking-wider text-muted-2">Accuracy</p>
                  <p className="mt-0.5 font-mono text-sm text-chalk">
                    {Math.round((winner.score / maxScore) * 100)}%
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-2xl items-end justify-center gap-2 sm:gap-4">
              {podium.map((player, index) => {
                if (!player) {
                  return (
                    <div
                      key={`empty-${index}`}
                      className={cn(
                        'flex w-1/3 flex-col items-center justify-end',
                        index === 1 ? 'min-h-[250px]' : 'min-h-[200px]',
                      )}
                    >
                      <div className="mb-2 grid h-14 w-14 place-items-center rounded-full border border-dashed border-white/[0.1] text-muted-2">
                        <Sparkles className="h-4 w-4" />
                      </div>
                      <div className="h-16 w-full rounded-t-xl border border-b-0 border-white/[0.05] bg-white/[0.02]" />
                    </div>
                  );
                }

                const place = index === 1 ? 1 : index === 0 ? 2 : 3;
                const first = place === 1;
                const isMe = player.id === session.playerId;
                return (
                  <div key={player.id} className="flex w-1/3 min-w-0 flex-col items-center">
                    <div className="relative mb-2">
                      <Avatar
                        name={player.name}
                        color={player.color}
                        size="lg"
                        className={cn('mx-auto', first && 'h-16 w-16 text-lg')}
                      />
                      {first && (
                        <span className="absolute -right-2 -top-2 grid h-7 w-7 place-items-center rounded-full border border-gold/30 bg-gold/15">
                          <Crown className="h-3.5 w-3.5 text-gold" />
                        </span>
                      )}
                    </div>
                    <p className="flex max-w-full items-center gap-1 truncate text-[12px] font-semibold text-chalk sm:text-[13px]">
                      {player.name}
                      {isMe && <span className="text-[9px] font-normal text-mint">you</span>}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-muted">{formatScore(player.score)}</p>

                    <div
                      className={cn(
                        'relative mt-3 flex w-full flex-col items-center justify-start rounded-t-xl border border-b-0 pt-3',
                        first ? 'h-36 sm:h-44' : 'h-24 sm:h-28',
                        first
                          ? 'border-gold/25 bg-gradient-to-b from-gold/[0.14] to-gold/[0.03]'
                          : 'border-white/[0.09] bg-white/[0.035]',
                      )}
                    >
                      <span
                        className={cn(
                          'bg-gradient-to-b bg-clip-text font-display text-3xl font-bold',
                          first ? 'from-gold to-[#a67c1f]' : 'from-white/60 to-white/20',
                        )}
                      >
                        {place}
                      </span>
                      {first && (
                        <span className="mt-1 rounded-full border border-gold/20 bg-gold/10 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-[0.16em] text-gold">
                          Winner
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {rest.length > 0 && (
          <div className="mx-auto mt-6 max-w-2xl overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.02]">
            {rest.map((player, index) => (
              <div
                key={player.id}
                className="flex items-center gap-3 border-b border-white/[0.05] px-4 py-2.5 last:border-0"
              >
                <span className="w-4 text-center font-mono text-[10px] text-muted-2">{index + 4}</span>
                <Avatar name={player.name} color={player.color} size="xs" />
                <span className="min-w-0 flex-1 truncate text-[12px] text-chalk">
                  {player.name}
                  {player.id === session.playerId && <span className="ml-1.5 text-[9px] text-mint">you</span>}
                </span>
                <span className="font-mono text-[11px] text-muted">{formatScore(player.score)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mx-auto mt-8 flex max-w-xl flex-col items-center gap-2.5 sm:flex-row sm:justify-center">
          {isHost ? (
            <Button
              variant="primary"
              size="lg"
              onClick={rematch}
              loading={restarting}
              disabled={room.connection !== 'online'}
              icon={<RotateCcw className="h-4 w-4" />}
              className="w-full sm:w-auto"
            >
              {state.solo ? 'Run it again' : 'Return to lobby'}
            </Button>
          ) : (
            <div className="flex h-12 w-full items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-[12px] text-muted sm:w-auto">
              Waiting for the host to start a rematch…
            </div>
          )}
          <Button
            variant="ghost"
            size="lg"
            onClick={leave}
            icon={<Home className="h-4 w-4" />}
            className="w-full sm:w-auto"
          >
            Back home
          </Button>
        </div>

        <p className="mt-6 flex items-center justify-center gap-1.5 text-center text-[10px] text-muted-2">
          <ArrowRight className="h-3 w-3" />
          Ready for another map? The lobby keeps your crew together.
        </p>
      </main>
    </div>
  );
}
