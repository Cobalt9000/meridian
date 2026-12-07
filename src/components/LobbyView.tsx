import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Clock3,
  Copy,
  Crown,
  Link2,
  LogOut,
  MapPin,
  Play,
  Settings2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { PublicRoomState, RoomSession, Settings } from '@shared/types';
import { MAX_PLAYERS, ROUND_COUNT_OPTIONS, ROUND_SECONDS_OPTIONS } from '@shared/constants';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Avatar, Badge, Button, ErrorNote } from '@/components/ui';
import type { RoomConnection } from '@/lib/useRoom';
import { cn } from '@/lib/utils';

export function LobbyView({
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
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);
  const copyTimer = useRef<number | undefined>(undefined);
  const me = state.players.find((player) => player.id === session.playerId);
  const isHost = state.hostId === session.playerId;
  const connected = state.players.filter((player) => player.connected);
  const allReady = connected.every((player) => player.ready);
  const maxPlayers = state.solo ? 1 : MAX_PLAYERS;
  const canStart = isHost && (state.solo || (connected.length >= 2 && allReady));
  const inviteUrl = `${window.location.origin}/room/${state.code}`;
  const emptySeats = Math.max(0, Math.min(3, maxPlayers - state.players.length));
  const [settingsBusy, setSettingsBusy] = useState(false);

  useEffect(() => {
    if (state.lastError || state.phase !== 'lobby') setStarting(false);
  }, [state.lastError, state.phase]);

  useEffect(() => {
    return () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
    };
  }, []);

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
    } catch {
      window.prompt('Copy this invite link', inviteUrl);
    }
    setCopied(true);
    if (copyTimer.current) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
  }

  function updateSettings(patch: Partial<Settings>) {
    if (!isHost) return;
    setSettingsBusy(true);
    room.sendSettings({ ...state.settings, ...patch });
    window.setTimeout(() => setSettingsBusy(false), 400);
  }

  function startGame() {
    setStarting(true);
    if (!room.start()) setStarting(false);
  }

  return (
    <div className="app-bg min-h-dvh">
      <header className="border-b border-white/[0.06] bg-ink/40 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden h-5 w-px bg-white/10 sm:block" />
            <button
              onClick={() => void copyInvite()}
              className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 font-mono text-[11px] tracking-[0.18em] text-muted transition-colors hover:border-white/15 hover:text-chalk sm:flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-mint" />
              {state.code}
              <Copy className="h-3 w-3" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={cn(
                'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium sm:flex',
                room.connection === 'online'
                  ? 'border-mint/20 bg-mint/[0.06] text-mint'
                  : 'border-gold/25 bg-gold/[0.06] text-gold',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  room.connection === 'online' ? 'bg-mint' : 'bg-gold animate-pulse',
                )}
              />
              {room.connection === 'online' ? 'Live' : 'Reconnecting'}
            </span>
            <ThemeToggle />
            <Button variant="ghost" size="sm" onClick={onLeave} icon={<LogOut className="h-3.5 w-3.5" />}>
              Leave
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-5">
          <div>
            <Badge tone="mint" className="mb-3">
              <span className="h-1.5 w-1.5 rounded-full bg-mint" />
              Lobby
            </Badge>
            <h1 className="font-display text-3xl font-semibold tracking-[-0.04em] text-chalk sm:text-4xl">
              {state.solo ? 'Ready when you are.' : 'Waiting for the crew.'}
            </h1>
            <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted">
              {state.solo
                ? 'A private practice round. Finding streets can take a few seconds.'
                : 'Share the room code. The game starts when everyone is ready and the host says go.'}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
            <div className="text-right">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-2">
                Room code
              </p>
              <p className="font-mono text-xl font-semibold tracking-[0.24em] text-chalk">{state.code}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copyInvite()}
              icon={copied ? <Check className="h-3.5 w-3.5 text-mint" /> : <Link2 className="h-3.5 w-3.5" />}
            >
              {copied ? 'Copied' : 'Invite'}
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1fr_350px]">
          <section className="glass overflow-hidden rounded-[22px]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-mint" />
                <h2 className="text-[13px] font-semibold text-chalk">Players</h2>
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-muted">
                  {state.players.length}/{maxPlayers}
                </span>
              </div>
              <span className="flex items-center gap-1.5 text-[10.5px] text-muted-2">
                <Wifi className="h-3 w-3" />
                {connected.length} online
              </span>
            </div>

            <div className="divide-y divide-white/[0.05]">
              {state.players.map((player) => {
                const isMe = player.id === session.playerId;
                const host = player.id === state.hostId;
                return (
                  <div
                    key={player.id}
                    className={cn(
                      'flex items-center gap-3 px-4 py-3.5 transition-colors sm:px-5',
                      isMe && 'bg-mint/[0.035]',
                    )}
                  >
                    <div className="relative">
                      <Avatar name={player.name} color={player.color} size="md" muted={!player.connected} />
                      <span
                        className={cn(
                          'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-panel',
                          player.connected ? 'bg-mint' : 'bg-muted-2',
                        )}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-medium text-chalk">{player.name}</span>
                        {isMe && (
                          <span className="rounded bg-white/[0.07] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-muted">
                            You
                          </span>
                        )}
                        {host && <Crown className="h-3.5 w-3.5 shrink-0 text-gold" />}
                      </div>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-muted-2">
                        {player.connected ? (
                          host ? 'Room host' : 'Explorer'
                        ) : (
                          <>
                            <WifiOff className="h-3 w-3" /> Away
                          </>
                        )}
                      </p>
                    </div>
                    {player.ready ? (
                      <span className="flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/[0.07] px-2.5 py-1 text-[10px] font-semibold text-mint">
                        <CheckCheck className="h-3 w-3" />
                        Ready
                      </span>
                    ) : (
                      <span className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[10px] font-medium text-muted-2">
                        Not ready
                      </span>
                    )}
                  </div>
                );
              })}

              {Array.from({ length: emptySeats }).map((_, index) => (
                <div key={`empty-${index}`} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                  <span className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-white/[0.12] text-muted-2">
                    <Users className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-[13px] text-muted-2">Empty seat</p>
                    <p className="text-[10.5px] text-muted-2">Invite a friend with the code above</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-3 border-t border-white/[0.07] bg-shade px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11.5px] text-muted-2">
                {state.solo ? 'Your practice room is private.' : 'Anyone with the link can join the lobby.'}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void copyInvite()}
                icon={copied ? <Check className="h-3.5 w-3.5 text-mint" /> : <Copy className="h-3.5 w-3.5" />}
              >
                {copied ? 'Link copied' : 'Copy invite link'}
              </Button>
            </div>
          </section>

          <aside className="space-y-3">
            <section className="glass rounded-[22px] p-4">
              <div className="mb-3 flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-sky" />
                <h2 className="text-[13px] font-semibold text-chalk">Game settings</h2>
                {isHost && <span className="ml-auto text-[9.5px] uppercase tracking-wider text-muted-2">Host only</span>}
              </div>

              <SettingRow
                label="Rounds"
                value={state.settings.rounds}
                options={ROUND_COUNT_OPTIONS.map((rounds) => ({ value: rounds, label: String(rounds) }))}
                disabled={!isHost || settingsBusy}
                onChange={(rounds) => updateSettings({ rounds: rounds as Settings['rounds'] })}
              />
              <div className="mt-3">
                <SettingRow
                  label="Time per round"
                  value={state.settings.roundSeconds}
                  options={ROUND_SECONDS_OPTIONS.map((seconds) => ({
                    value: seconds,
                    label: seconds < 60 ? `${seconds}s` : `${seconds / 60} min`,
                  }))}
                  disabled={!isHost || settingsBusy}
                  onChange={(seconds) =>
                    updateSettings({ roundSeconds: seconds as Settings['roundSeconds'] })
                  }
                />
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[10.5px] text-muted-2">
                <Clock3 className="h-3.5 w-3.5" />
                {state.settings.rounds} rounds · {state.settings.roundSeconds}s each
              </div>
            </section>

            <section className="glass overflow-hidden rounded-[22px]">
              <div className="p-4">
                {isHost ? (
                  <>
                    <Button
                      variant="primary"
                      size="lg"
                      className="w-full"
                      onClick={startGame}
                      disabled={!canStart || room.connection !== 'online'}
                      loading={starting}
                      icon={<Play className="h-4 w-4 fill-current" />}
                    >
                      {state.solo ? 'Start practicing' : 'Start game'}
                    </Button>
                    <p className="mt-2.5 text-center text-[10.5px] leading-relaxed text-muted-2">
                      {state.solo
                        ? 'Straight into a random street.'
                        : !canStart
                          ? connected.length < 2
                            ? 'Waiting for at least one more player.'
                            : 'Waiting for everyone to be ready.'
                          : 'Everyone is ready. Have fun.'}
                    </p>
                  </>
                ) : (
                  <>
                    <Button
                      variant={me?.ready ? 'secondary' : 'primary'}
                      size="lg"
                      className="w-full"
                      onClick={() => room.sendReady(!me?.ready)}
                      disabled={room.connection !== 'online'}
                      icon={me?.ready ? <CheckCheck className="h-4 w-4 text-mint" /> : <Check className="h-4 w-4" />}
                    >
                      {me?.ready ? "You're ready" : "I'm ready"}
                    </Button>
                    <p className="mt-2.5 text-center text-[10.5px] leading-relaxed text-muted-2">
                      The host starts the game once everyone is ready.
                    </p>
                  </>
                )}
              </div>

              {state.lastError && (
                <div className="border-t border-white/[0.07] p-3">
                  <ErrorNote className="text-[11.5px]">{state.lastError}</ErrorNote>
                  {isHost && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mt-2 w-full"
                      onClick={startGame}
                      loading={starting}
                      icon={<MapPin className="h-3.5 w-3.5" />}
                    >
                      Try another street
                    </Button>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-[22px] border border-white/[0.06] bg-white/[0.018] p-4">
              <h3 className="mb-2.5 flex items-center gap-2 text-[11.5px] font-semibold text-chalk-soft">
                <MapPin className="h-3.5 w-3.5 text-mint" />
                Quick guide
              </h3>
              <ul className="space-y-2 text-[11px] leading-relaxed text-muted-2">
                <li className="flex gap-2">
                  <span className="text-mint">01</span>
                  Drag to look around. Use the arrows on the street to move.
                </li>
                <li className="flex gap-2">
                  <span className="text-mint">02</span>
                  Pin your guess on the minimap before the timer runs out.
                </li>
                <li className="flex gap-2">
                  <span className="text-mint">03</span>
                  Closer guesses score more. Best total after all rounds wins.
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </main>
    </div>
  );
}

function SettingRow({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  options: { value: number; label: string }[];
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[11px] font-medium text-muted">{label}</span>
        <span className="text-[10px] text-muted-2">
          {options.find((option) => option.value === value)?.label}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.06] bg-shade p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-7 rounded-lg text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/50 disabled:cursor-not-allowed',
              option.value === value
                ? 'bg-white/[0.09] text-chalk shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]'
                : 'text-muted-2 hover:text-chalk',
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
