import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, DoorOpen, RefreshCw, X } from 'lucide-react';
import type { RoomSession } from '@shared/types';
import { LobbyView } from '@/components/LobbyView';
import { GameView } from '@/components/GameView';
import { PodiumView } from '@/components/PodiumView';
import { Logo } from '@/components/Logo';
import { Button, Spinner } from '@/components/ui';
import { clearSession } from '@/lib/session';
import { useRoom } from '@/lib/useRoom';

export function RoomSessionView({ session }: { session: RoomSession }) {
  const navigate = useNavigate();
  const room = useRoom(session.code, session);
  const [waited, setWaited] = useState(false);

  const leave = useCallback(() => {
    room.leave();
    clearSession(session.code);
    navigate('/');
  }, [navigate, room, session.code]);

  useEffect(() => {
    if (room.error) {
      const timer = window.setTimeout(() => room.clearError(), 7_000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [room.error, room.clearError]);

  useEffect(() => {
    if (room.state) setWaited(false);
    else {
      const timer = window.setTimeout(() => setWaited(true), 9_000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [room.state]);

  useEffect(() => {
    const phase = room.state?.phase;
    const label = !phase ? 'Joining' : phase === 'lobby' ? 'Lobby' : phase === 'finished' ? 'Results' : 'Playing';
    document.title = `${label} · ${session.code} — Meridian`;
    return () => {
      document.title = 'Meridian — Guess the world';
    };
  }, [room.state?.phase, session.code]);

  const me = room.state?.players.find((player) => player.id === session.playerId);

  if (!room.state) {
    return (
      <div className="app-bg grid min-h-dvh place-items-center px-5">
        <div className="flex w-full max-w-sm flex-col items-center">
          <Logo />
          <div className="glass mt-6 w-full rounded-2xl p-6 text-center">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl border border-mint/20 bg-mint/[0.06]">
              {room.connection === 'reconnecting' ? (
                <RefreshCw className="h-5 w-5 animate-spin text-gold" />
              ) : (
                <Spinner />
              )}
            </div>
            <p className="text-sm font-semibold text-chalk">
              {room.connection === 'reconnecting' ? 'Reconnecting…' : 'Finding your room…'}
            </p>
            <p className="mt-1.5 font-mono text-xs tracking-[0.18em] text-muted-2">{session.code}</p>
            {waited && (
              <>
                <p className="mt-4 text-[11.5px] leading-relaxed text-muted">
                  This is taking longer than expected. The room may have expired, or your session
                  may no longer be valid.
                </p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => navigate('/')} icon={<ArrowLeft className="h-3.5 w-3.5" />}>
                    Home
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => window.location.reload()} icon={<RefreshCw className="h-3.5 w-3.5" />}>
                    Retry
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!me) {
    return (
      <div className="app-bg grid min-h-dvh place-items-center px-5">
        <div className="glass max-w-sm rounded-2xl p-6 text-center">
          <span className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl border border-ember/25 bg-ember/10">
            <DoorOpen className="h-5 w-5 text-ember" />
          </span>
          <h1 className="font-display text-xl font-semibold text-chalk">You're no longer in this room.</h1>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
            The room may have been reset or your seat was removed while you were away.
          </p>
          <Button
            variant="primary"
            size="md"
            className="mt-5"
            onClick={() => {
              clearSession(session.code);
              navigate('/');
            }}
            icon={<ArrowLeft className="h-4 w-4" />}
          >
            Back home
          </Button>
        </div>
      </div>
    );
  }

  const phase = room.state.phase;

  return (
    <>
      {room.connection !== 'online' && (
        <div className="pointer-events-none fixed inset-x-0 top-[72px] z-[70] flex justify-center px-3">
          <div className="flex items-center gap-2 rounded-full border border-gold/25 bg-ink/85 px-3 py-1.5 text-[10.5px] font-medium text-gold shadow-panel backdrop-blur-xl">
            <RefreshCw className="h-3 w-3 animate-spin" />
            Connection lost · reconnecting
          </div>
        </div>
      )}

      {room.error && (
        <div className="fixed inset-x-0 top-[110px] z-[80] flex justify-center px-3">
          <div className="pointer-events-auto flex max-w-md items-start gap-2.5 rounded-xl border border-ember/25 bg-[#1a1015]/95 px-3.5 py-3 text-[12px] text-[#ffc0c9] shadow-panel backdrop-blur-xl">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ember" />
            <p className="min-w-0 flex-1 leading-relaxed">{room.error.message}</p>
            <button
              type="button"
              onClick={room.clearError}
              aria-label="Dismiss error"
              className="mt-0.5 text-ember/70 transition-colors hover:text-ember"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {phase === 'lobby' && (
        <LobbyView session={session} room={room} state={room.state} onLeave={leave} />
      )}
      {(phase === 'playing' || phase === 'reveal') && (
        <GameView session={session} room={room} state={room.state} onLeave={leave} />
      )}
      {phase === 'finished' && (
        <PodiumView session={session} room={room} state={room.state} onLeave={leave} />
      )}
    </>
  );
}
