import express, { type Request, type Response } from 'express';

export const app = express();

app.use(express.json());

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'quizme-server',
    timestamp: new Date().toISOString(),
    uptimeSec: Math.round(process.uptime()),
  });
});
