import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/jobs/quizGeneration.job.js', () => ({
  enqueueQuizGeneration: vi.fn().mockResolvedValue(undefined),
}));

import { app } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

async function newToken(): Promise<string> {
  const res = await request(app).post('/api/session');
  return res.body.token as string;
}

describe('rooms (create, join, snapshot)', () => {
  it('enforces auth, host rule, and concurrent maxPlayers limit', async () => {
    const unauth = await request(app).post('/api/rooms').send({});
    expect(unauth.status).toBe(401);

    const hostToken = await newToken();
    const createRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${hostToken}`)
      .send({
        quizName: 'Race Condition Test',
        hostName: 'Host User',
        topic: 'PostgreSQL transactions',
        difficulty: 'MEDIUM',
        questionCount: 5,
        maxPlayers: 10,
      });

    expect(createRes.status).toBe(202);
    const code = createRes.body.code as string;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);

    // Clean up created room & quiz after test
    try {
      const hostJoin = await request(app)
        .post(`/api/rooms/${code}/join`)
        .set('Authorization', `Bearer ${hostToken}`)
        .send({ playerName: 'Host Trying' });
      expect(hostJoin.status).toBe(403);

      // Fire 15 simultaneous joins for a room with maxPlayers = 10
      const tokens = await Promise.all(Array.from({ length: 15 }, () => newToken()));
      const results = await Promise.all(
        tokens.map((token, i) =>
          request(app)
            .post(`/api/rooms/${code}/join`)
            .set('Authorization', `Bearer ${token}`)
            .send({ playerName: `Player ${i + 1}` }),
        ),
      );

      const joined = results.filter((r) => r.status === 200);
      const full = results.filter((r) => r.status === 409);
      expect(joined).toHaveLength(10);
      expect(full).toHaveLength(5);

      // Same player joining again returns the same playerNumber
      const firstIdx = results.findIndex((r) => r.status === 200);
      const rejoin = await request(app)
        .post(`/api/rooms/${code}/join`)
        .set('Authorization', `Bearer ${tokens[firstIdx]}`)
        .send({ playerName: 'Ignored Name' });
      expect(rejoin.status).toBe(200);
      expect(rejoin.body.playerNumber).toBe(results[firstIdx]!.body.playerNumber);

      // Snapshot works for host and hides correctIndex
      const snap = await request(app)
        .get(`/api/rooms/${code}`)
        .set('Authorization', `Bearer ${hostToken}`);
      expect(snap.status).toBe(200);
      expect(snap.body.playerCount).toBe(10);
      expect(snap.body.players).toHaveLength(10);
      expect(snap.body.me.role).toBe('host');
      expect(JSON.stringify(snap.body)).not.toContain('correctIndex');
    } finally {
      const room = await prisma.room.findUnique({ where: { code }, select: { id: true, quizId: true } });
      if (room) {
        await prisma.room.delete({ where: { id: room.id } });
        await prisma.quiz.delete({ where: { id: room.quizId } });
      }
      await prisma.$disconnect();
    }
  });
});
