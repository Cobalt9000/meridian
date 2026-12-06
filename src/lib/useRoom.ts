import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientMessage,
  ErrorCode,
  LatLng,
  PublicRoomState,
  RoomSession,
  ServerMessage,
  Settings,
} from '@shared/types';

export type ConnectionStatus = 'connecting' | 'online' | 'reconnecting';

export interface RoomError {
  code: ErrorCode;
  message: string;
  retryable: boolean;
}

export interface RoomConnection {
  state: PublicRoomState | null;
  connection: ConnectionStatus;
  error: RoomError | null;
  myGuess: LatLng | null;
  serverOffset: number;
  sendReady: (ready: boolean) => void;
  sendSettings: (settings: Settings) => void;
  start: () => boolean;
  guess: (lat: number, lng: number) => boolean;
  next: () => boolean;
  restart: () => boolean;
  leave: () => void;
  clearError: () => void;
}

const RETRY_DELAYS = [700, 1_400, 2_800, 5_000, 8_000];

function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const parsed = JSON.parse(raw) as { type?: unknown };
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      parsed.type === 'state' ||
      parsed.type === 'error' ||
      parsed.type === 'guessAccepted' ||
      parsed.type === 'yourGuess'
    ) {
      return parsed as ServerMessage;
    }
    return null;
  } catch {
    return null;
  }
}

export function useRoom(code: string, session: RoomSession): RoomConnection {
  const [state, setState] = useState<PublicRoomState | null>(null);
  const [connection, setConnection] = useState<ConnectionStatus>('connecting');
  const [error, setError] = useState<RoomError | null>(null);
  const [myGuess, setMyGuess] = useState<LatLng | null>(null);
  const [serverOffset, setServerOffset] = useState(0);

  const socketRef = useRef<WebSocket | null>(null);
  const roundRef = useRef<number>(-1);

  useEffect(() => {
    let disposed = false;
    let socket: WebSocket | null = null;
    let retry = 0;
    let retryTimer: number | undefined;

    setState(null);
    setMyGuess(null);
    setError(null);
    roundRef.current = -1;

    const scheduleReconnect = () => {
      if (disposed) return;
      setConnection('reconnecting');
      const delay = RETRY_DELAYS[Math.min(retry, RETRY_DELAYS.length - 1)] ?? 8_000;
      retry += 1;
      retryTimer = window.setTimeout(connect, delay);
    };

    const connect = () => {
      if (disposed) return;
      setConnection(retry === 0 ? 'connecting' : 'reconnecting');

      const url = new URL(
        `/api/rooms/${encodeURIComponent(code)}/ws`,
        window.location.href,
      );
      url.protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      url.searchParams.set('playerId', session.playerId);
      url.searchParams.set('token', session.playerToken);

      try {
        socket = new WebSocket(url.toString());
      } catch {
        scheduleReconnect();
        return;
      }
      socketRef.current = socket;

      socket.onopen = () => {
        if (disposed) return;
        retry = 0;
        setConnection('online');
      };

      socket.onmessage = (event) => {
        if (disposed || typeof event.data !== 'string') return;
        if (event.data === 'pong') return;
        const message = parseServerMessage(event.data);
        if (!message) return;

        if (message.type === 'state') {
          const next = message.state;
          setState(next);
          setServerOffset(next.serverNow - Date.now());
          const roundKey = next.round?.index ?? -1;
          if (roundKey !== roundRef.current) {
            roundRef.current = roundKey;
            setMyGuess(null);
          }
          setConnection('online');
          return;
        }

        if (message.type === 'guessAccepted' || message.type === 'yourGuess') {
          setMyGuess(message.guess);
          return;
        }

        if (message.type === 'error') {
          setError({
            code: message.code,
            message: message.message,
            retryable: message.retryable ?? false,
          });
        }
      };

      socket.onerror = () => {
        if (disposed) return;
        socket?.close();
      };

      socket.onclose = () => {
        if (disposed) return;
        socket = null;
        socketRef.current = null;
        scheduleReconnect();
      };
    };

    connect();

    return () => {
      disposed = true;
      if (retryTimer) window.clearTimeout(retryTimer);
      socket?.close(1000, 'Leaving room');
      socketRef.current = null;
    };
  }, [code, session.playerId, session.playerToken]);

  const send = useCallback((message: ClientMessage): boolean => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setError({
        code: 'INTERNAL',
        message: 'Still connecting to the room. Try again in a moment.',
        retryable: true,
      });
      return false;
    }
    socket.send(JSON.stringify(message));
    return true;
  }, []);

  const sendReady = useCallback((ready: boolean) => send({ type: 'ready', ready }), [send]);

  const sendSettings = useCallback(
    (settings: Settings) => send({ type: 'settings', settings }),
    [send],
  );

  const start = useCallback(() => send({ type: 'start' }), [send]);

  const guess = useCallback(
    (lat: number, lng: number) => send({ type: 'guess', lat, lng }),
    [send],
  );

  const next = useCallback(() => send({ type: 'next' }), [send]);

  const restart = useCallback(() => send({ type: 'restart' }), [send]);

  const leave = useCallback(() => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'leave' } satisfies ClientMessage));
    }
    socket?.close(1000, 'Left the room');
  }, []);

  const clearError = useCallback(() => setError(null), []);

  return {
    state,
    connection,
    error,
    myGuess,
    serverOffset,
    sendReady,
    sendSettings,
    start,
    guess,
    next,
    restart,
    leave,
    clearError,
  };
}
