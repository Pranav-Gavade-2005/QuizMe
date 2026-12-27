import cors from 'cors';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || origin === env.CLIENT_ORIGIN) {
      callback(null, true);
      return;
    }
    callback(new AppError(403, 'CORS_NOT_ALLOWED', 'Origin is not allowed.'));
  },
  credentials: true,
});
