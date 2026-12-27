import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export type GuestPayload = {
  userId: string;
};

export function signGuestToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.JWT_SECRET, { expiresIn: '7d' });
}

export function verifyGuestToken(token: string): GuestPayload {
  const payload = jwt.verify(token, env.JWT_SECRET);
  if (typeof payload !== 'object' || typeof payload.sub !== 'string') {
    throw new Error('Invalid token payload');
  }
  return { userId: payload.sub };
}
