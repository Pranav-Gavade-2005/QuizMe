import { randomInt } from 'node:crypto';
import { enqueueQuizGeneration } from '../../jobs/quizGeneration.job.js';
import { AppError } from '../../lib/errors.js';
import { prisma } from '../../lib/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { CreateRoomInput } from './rooms.schema.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

function isUniqueError(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
}

export async function createRoom(hostId: string, input: CreateRoomInput): Promise<{ code: string }> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateRoomCode();
    try {
      const quiz = await prisma.$transaction(async (tx) => {
        const createdQuiz = await tx.quiz.create({
          data: {
            hostId,
            name: input.quizName,
            topic: input.topic,
            difficulty: input.difficulty,
            questionCount: input.questionCount,
            status: 'GENERATING',
          },
        });

        await tx.room.create({
          data: {
            code,
            quizId: createdQuiz.id,
            hostId,
            hostName: input.hostName,
            status: 'LOBBY',
            maxPlayers: input.maxPlayers,
            durationSec: input.questionCount * 30,
          },
        });

        return createdQuiz;
      });

      await enqueueQuizGeneration(quiz.id);
      return { code };
    } catch (err) {
      if (isUniqueError(err)) continue;
      throw err;
    }
  }

  throw new AppError(500, 'CODE_GENERATION_FAILED', 'Could not generate a unique room code.');
}

export async function retryQuizGeneration(
  hostId: string,
  code: string,
): Promise<{ code: string; status: 'GENERATING' }> {
  const normalizedCode = code.toUpperCase();

  const room = await prisma.room.findUnique({
    where: { code: normalizedCode },
    select: { hostId: true, quizId: true, quiz: { select: { status: true } } },
  });

  if (!room) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found.');
  }

  if (room.hostId !== hostId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the host can retry generation.');
  }

  const updated = await prisma.quiz.updateMany({
    where: { id: room.quizId, status: 'FAILED' },
    data: { status: 'GENERATING' },
  });

  if (updated.count === 0) {
    throw new AppError(409, 'INVALID_STATE', 'Quiz can only be retried after failure.');
  }

  await enqueueQuizGeneration(room.quizId);
  return { code: normalizedCode, status: 'GENERATING' };
}

export async function joinRoom(
  userId: string,
  code: string,
  playerName: string,
): Promise<{ playerNumber: number }> {
  const normalizedCode = code.toUpperCase();

  try {
    return await prisma.$transaction(async (tx) => {
      const room = await tx.room.findUnique({
        where: { code: normalizedCode },
        select: { id: true, hostId: true, status: true },
      });

      if (!room) {
        throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found.');
      }

      if (room.hostId === userId) {
        throw new AppError(403, 'HOST_CANNOT_JOIN', 'The host cannot join as a player.');
      }

      const existing = await tx.player.findUnique({
        where: { roomId_userId: { roomId: room.id, userId } },
        select: { playerNumber: true },
      });

      if (existing) {
        return { playerNumber: existing.playerNumber };
      }

      const updated = await tx.$queryRaw<{ playerCount: number }[]>`
        UPDATE "Room"
        SET "playerCount" = "playerCount" + 1
        WHERE "id" = ${room.id}::uuid
          AND "status" = 'LOBBY'
          AND "playerCount" < "maxPlayers"
        RETURNING "playerCount"
      `;

      const row = updated[0];
      if (!row) {
        if (room.status !== 'LOBBY') {
          throw new AppError(409, 'ROOM_ALREADY_STARTED', 'This quiz has already started.');
        }
        throw new AppError(409, 'ROOM_FULL', 'This room is full.');
      }

      const player = await tx.player.create({
        data: {
          roomId: room.id,
          userId,
          name: playerName,
          playerNumber: row.playerCount,
        },
        select: { playerNumber: true },
      });

      return { playerNumber: player.playerNumber };
    });
  } catch (err) {
    if (isUniqueError(err)) {
      const room = await prisma.room.findUnique({
        where: { code: normalizedCode },
        select: { id: true },
      });
      if (room) {
        const existing = await prisma.player.findUnique({
          where: { roomId_userId: { roomId: room.id, userId } },
          select: { playerNumber: true },
        });
        if (existing) return { playerNumber: existing.playerNumber };
      }
    }
    throw err;
  }
}

export async function getRoomSnapshot(userId: string, code: string) {
  const normalizedCode = code.toUpperCase();

  const room = await prisma.room.findUnique({
    where: { code: normalizedCode },
    include: {
      quiz: {
        select: {
          name: true,
          topic: true,
          difficulty: true,
          questionCount: true,
          status: true,
        },
      },
      players: {
        orderBy: { playerNumber: 'asc' },
        select: {
          id: true,
          userId: true,
          name: true,
          playerNumber: true,
          score: true,
          answeredCount: true,
          timeMs: true,
          finishedAt: true,
        },
      },
    },
  });

  if (!room) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Room not found.');
  }

  const isHost = room.hostId === userId;
  const self = room.players.find((p) => p.userId === userId);

  if (!isHost && !self) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a member of this room.');
  }

  return {
    code: room.code,
    status: room.status,
    hostName: room.hostName,
    maxPlayers: room.maxPlayers,
    playerCount: room.playerCount,
    durationSec: room.durationSec,
    startedAt: room.startedAt,
    endsAt: room.endsAt,
    finishedAt: room.finishedAt,
    serverNow: new Date().toISOString(),
    quiz: room.quiz,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      playerNumber: p.playerNumber,
      finished: p.finishedAt !== null,
    })),
    me: isHost
      ? { role: 'host' as const }
      : {
          role: 'player' as const,
          playerId: self!.id,
          name: self!.name,
          playerNumber: self!.playerNumber,
          score: self!.score,
          answeredCount: self!.answeredCount,
          timeMs: self!.timeMs,
          finished: self!.finishedAt !== null,
        },
  };
}
