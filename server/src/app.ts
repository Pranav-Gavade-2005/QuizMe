import express, { type Request, type Response } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { logger } from './lib/logger.js';
import { corsMiddleware } from './middleware/cors.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { roomsRouter } from './modules/rooms/rooms.routes.js';
import { sessionRouter } from './modules/session/session.routes.js';

export const app = express();

app.use(helmet());
app.use(corsMiddleware);
app.use(pinoHttp({ logger }));
app.use(express.json());

app.get('/', (req: Request, res: Response) => {
    res.send("<h1>Hi!, This is QuizMe Backend Endpoint</h1>");
})

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'quizme-server',
    timestamp: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
  });
});

app.use('/api/session', sessionRouter);
app.use('/api/rooms', roomsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
