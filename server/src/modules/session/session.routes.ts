import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { signGuestToken } from '../../lib/jwt.js';

export const sessionRouter = Router();

sessionRouter.post('/', (_req: Request, res: Response) => {
  const userId = randomUUID();
  const token = signGuestToken(userId);
  res.status(201).json({ userId, token });
});
