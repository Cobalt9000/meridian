import { z } from 'zod';
import {
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
} from './constants';
import type { ClientMessage, CreateRoomRequest, JoinRoomRequest, Settings } from './types';

export const RoomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(ROOM_CODE_LENGTH)
  .regex(new RegExp(`^[${ROOM_CODE_ALPHABET}]+$`), 'Invalid room code');

const NameSchema = z.string().trim().min(1).max(MAX_NAME_LENGTH * 4);

const TokenSchema = z.string().trim().min(1).max(4096);

export const SettingsSchema = z
  .object({
    rounds: z.union([z.literal(3), z.literal(5), z.literal(10)]),
    roundSeconds: z.union([z.literal(60), z.literal(120), z.literal(180)]),
  })
  .strict();

export const CreateRoomRequestSchema = z
  .object({
    name: NameSchema,
    token: TokenSchema.optional(),
    solo: z.boolean().optional(),
    settings: SettingsSchema.optional(),
  })
  .strict();

export const JoinRoomRequestSchema = z
  .object({
    name: NameSchema,
  })
  .strict();

const GuessSchema = z
  .object({
    type: z.literal('guess'),
    lat: z.number().finite().gte(-90).lte(90),
    lng: z.number().finite().gte(-180).lte(180),
  })
  .strict();

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ready'), ready: z.boolean() }).strict(),
  z.object({ type: z.literal('settings'), settings: SettingsSchema }).strict(),
  z.object({ type: z.literal('start') }).strict(),
  GuessSchema,
  z.object({ type: z.literal('next') }).strict(),
  z.object({ type: z.literal('restart') }).strict(),
  z.object({ type: z.literal('leave') }).strict(),
]);

export type ParsedCreateRoomRequest = z.infer<typeof CreateRoomRequestSchema>;
export type ParsedJoinRoomRequest = z.infer<typeof JoinRoomRequestSchema>;
export type ParsedSettings = z.infer<typeof SettingsSchema>;

export function parseClientMessage(raw: string): ClientMessage | null {
  try {
    const json: unknown = JSON.parse(raw);
    const parsed = ClientMessageSchema.safeParse(json);
    return parsed.success ? (parsed.data as ClientMessage) : null;
  } catch {
    return null;
  }
}

export function parseCreateRoomRequest(value: unknown): CreateRoomRequest | null {
  const parsed = CreateRoomRequestSchema.safeParse(value);
  if (!parsed.success) return null;
  return {
    name: parsed.data.name,
    token: parsed.data.token,
    solo: parsed.data.solo,
    settings: parsed.data.settings as Settings | undefined,
  };
}

export function parseJoinRoomRequest(value: unknown): JoinRoomRequest | null {
  const parsed = JoinRoomRequestSchema.safeParse(value);
  if (!parsed.success) return null;
  return { name: parsed.data.name };
}

/** Shared guard for room capacity checks in both the Worker and the Durable Object. */
export function isRoomFull(count: number, solo: boolean): boolean {
  return count >= (solo ? 1 : MAX_PLAYERS);
}
