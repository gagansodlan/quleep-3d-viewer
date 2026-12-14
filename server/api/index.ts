import mongoose from 'mongoose';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { config } from '../src/config';
import { createApp } from '../src/app';

// Serverless: keep one Mongo connection across invocations.
let connecting: Promise<typeof mongoose> | null = null;

async function ensureDb(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  connecting ??= mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  await connecting;
}

const app = createApp();

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await ensureDb();
  return new Promise<void>((resolve) => {
    app(req as never, res as never, () => {
      res.status(404).json({ error: 'Not found' });
      resolve();
    });
    res.on('finish', resolve);
  });
}
