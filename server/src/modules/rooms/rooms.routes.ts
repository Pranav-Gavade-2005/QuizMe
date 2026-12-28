import { Router, type Request, type Response } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { createRoomSchema, joinRoomSchema, roomCodeParamsSchema } from './rooms.schema.js';
import { createRoom, getRoomSnapshot, joinRoom, retryQuizGeneration } from './rooms.service.js';

export const roomsRouter = Router();

roomsRouter.use(requireAuth);

roomsRouter.post('/', validate({ body: createRoomSchema }), async (req: Request, res: Response) => {
  const result = await createRoom(req.userId!, req.body);
  res.status(202).json(result);
});

roomsRouter.post(
  '/:code/join',
  validate({ params: roomCodeParamsSchema, body: joinRoomSchema }),
  async (req: Request, res: Response) => {
    const result = await joinRoom(req.userId!, String(req.params.code), req.body.playerName);
    res.json(result);
  },
);

roomsRouter.get(
  '/:code',
  validate({ params: roomCodeParamsSchema }),
  async (req: Request, res: Response) => {
    const snapshot = await getRoomSnapshot(req.userId!, String(req.params.code));
    res.json(snapshot);
  },
);

roomsRouter.post(
  '/:code/retry',
  validate({ params: roomCodeParamsSchema }),
  async (req: Request, res: Response) => {
    const result = await retryQuizGeneration(req.userId!, String(req.params.code));
    res.status(202).json(result);
  },
);
