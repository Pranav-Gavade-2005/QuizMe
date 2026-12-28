import { app } from './app.js';
import { env } from './config/env.js';
import {
  closeQuizGenerationQueue,
  startQuizGenerationWorker,
} from './jobs/quizGeneration.job.js';
import { logger } from './lib/logger.js';

const quizWorker = startQuizGenerationWorker();

const server = app.listen(env.PORT, () => {
  logger.info(`QuizMe server listening on http://localhost:${env.PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down...`);
  await quizWorker.close();
  await closeQuizGenerationQueue();
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
