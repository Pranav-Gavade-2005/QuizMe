import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Difficulty, PrismaClient, QuizStatus, RoomStatus } from '../src/generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL must be set to run the seed script.');
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

const SEED_HOST_ID = '00000000-0000-4000-8000-000000000001';
const SEED_QUIZ_ID = '00000000-0000-4000-8000-000000000010';
const SEED_ROOM_CODE = 'DEMO26';

const sampleQuestions = [
  {
    position: 0,
    text: 'Which HTTP status code indicates a resource conflict, such as a full quiz room?',
    options: ['400', '401', '404', '409'],
    correctIndex: 3,
  },
  {
    position: 1,
    text: 'Which PostgreSQL window function assigns the same rank to ties and skips the next rank?',
    options: ['ROW_NUMBER()', 'RANK()', 'DENSE_RANK()', 'NTILE()'],
    correctIndex: 1,
  },
  {
    position: 2,
    text: 'Which protocol is used for Socket.IO connections to avoid sticky sessions across instances?',
    options: ['websocket', 'ftp', 'smtp', 'gopher'],
    correctIndex: 0,
  },
  {
    position: 3,
    text: 'In QuizMe, how many seconds per question are allocated to the room deadline?',
    options: ['15 seconds', '20 seconds', '30 seconds', '60 seconds'],
    correctIndex: 2,
  },
  {
    position: 4,
    text: 'Which characters are excluded from generated room codes to avoid visual confusion?',
    options: ['A, E, I, O', '0, O, 1, I', '2, Z, 5, S', 'B, 8, G, 6'],
    correctIndex: 1,
  },
];

async function main() {
  const quiz = await prisma.quiz.upsert({
    where: { id: SEED_QUIZ_ID },
    update: {},
    create: {
      id: SEED_QUIZ_ID,
      hostId: SEED_HOST_ID,
      name: 'Web & Database Basics',
      topic: 'HTTP, PostgreSQL, and Realtime Web Apps',
      difficulty: Difficulty.MEDIUM,
      questionCount: sampleQuestions.length,
      status: QuizStatus.READY,
    },
  });

  for (const question of sampleQuestions) {
    await prisma.question.upsert({
      where: {
        quizId_position: {
          quizId: quiz.id,
          position: question.position,
        },
      },
      update: {},
      create: {
        quizId: quiz.id,
        position: question.position,
        text: question.text,
        options: question.options,
        correctIndex: question.correctIndex,
      },
    });
  }

  const room = await prisma.room.upsert({
    where: { code: SEED_ROOM_CODE },
    update: {},
    create: {
      code: SEED_ROOM_CODE,
      quizId: quiz.id,
      hostId: SEED_HOST_ID,
      hostName: 'Demo Host',
      status: RoomStatus.LOBBY,
      maxPlayers: 25,
      durationSec: sampleQuestions.length * 30,
    },
  });

  console.log(`Seeded quiz "${quiz.name}" (${quiz.id}) with ${sampleQuestions.length} questions.`);
  console.log(`Seeded room code: ${room.code} (${room.status}).`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
