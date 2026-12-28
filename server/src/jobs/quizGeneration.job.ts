import { Queue, Worker } from 'bullmq';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { createRedisConnection } from '../lib/redis.js';
import { generateQuizQuestions } from '../modules/quiz/quiz.ai.js';

export const QUIZ_GENERATION_QUEUE = 'quiz-generation';

type QuizJobData = {
  quizId: string;
};

let queue: Queue<QuizJobData> | null = null;

function getQueue(): Queue<QuizJobData> {
  if (!queue) {
    queue = new Queue<QuizJobData>(QUIZ_GENERATION_QUEUE, {
      connection: createRedisConnection(),
    });
  }
  return queue;
}

export async function enqueueQuizGeneration(quizId: string): Promise<void> {
  await getQueue().add(
    'generate',
    { quizId },
    {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: true,
      removeOnFail: 100,
    },
  );
}

export function startQuizGenerationWorker(): Worker<QuizJobData> {
  const worker = new Worker<QuizJobData>(
    QUIZ_GENERATION_QUEUE,
    async (job) => {
      const { quizId } = job.data;
      const quiz = await prisma.quiz.findUnique({
        where: { id: quizId },
        select: { id: true, topic: true, difficulty: true, questionCount: true, status: true },
      });

      if (!quiz || quiz.status === 'READY') return;

      const questions = await generateQuizQuestions({
        topic: quiz.topic,
        difficulty: quiz.difficulty,
        questionCount: quiz.questionCount,
      });

      await prisma.$transaction(async (tx) => {
        await tx.question.deleteMany({ where: { quizId: quiz.id } });
        await tx.question.createMany({
          data: questions.map((q, position) => ({
            quizId: quiz.id,
            position,
            text: q.text,
            options: q.options,
            correctIndex: q.correctIndex,
          })),
        });
        await tx.quiz.update({
          where: { id: quiz.id },
          data: { status: 'READY' },
        });
      });

      logger.info({ quizId, count: questions.length }, 'Quiz generation completed');
    },
    {
      connection: createRedisConnection(),
      concurrency: 2,
    },
  );

  worker.on('failed', (job, err) => {
    logger.warn(
      { jobId: job?.id, quizId: job?.data.quizId, attempt: job?.attemptsMade, err: err.message },
      'Quiz generation attempt failed',
    );

    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      prisma.quiz
        .update({
          where: { id: job.data.quizId },
          data: { status: 'FAILED' },
        })
        .catch((dbErr) => logger.error({ dbErr }, 'Failed to mark quiz FAILED'));
    }
  });

  return worker;
}

export async function closeQuizGenerationQueue(): Promise<void> {
  if (queue) {
    await queue.close();
    queue = null;
  }
}
