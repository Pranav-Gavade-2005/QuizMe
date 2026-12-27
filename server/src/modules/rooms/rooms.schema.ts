import { z } from 'zod';

export const roomCodeParamsSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().length(6).regex(/^[A-Z2-9]+$/, 'Invalid room code.')),
});

export const createRoomSchema = z.object({
  quizName: z.string().trim().min(3).max(60),
  hostName: z.string().trim().min(2).max(30),
  topic: z.string().trim().min(3).max(120),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  questionCount: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(20)]).default(10),
  maxPlayers: z.union([z.literal(10), z.literal(25), z.literal(50), z.literal(100)]).default(25),
});

export const joinRoomSchema = z.object({
  playerName: z.string().trim().min(2).max(30),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
