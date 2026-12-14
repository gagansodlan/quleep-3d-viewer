import mongoose from 'mongoose';
import { config } from './config';
import { createApp } from './app';

const app = createApp();

async function start(): Promise<void> {
  if (!config.mongoUri) {
    console.error('[startup] Set MONGODB_URI, or MONGODB_USER + MONGODB_PASSWORD + MONGODB_HOST');
    process.exit(1);
  }
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  console.log('[startup] MongoDB connected');

  const server = app.listen(config.port, () => {
    console.log(`[startup] API listening on port ${config.port}`);
  });

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      console.log(`[shutdown] ${signal} received, closing server`);
      server.close(() => {
        void mongoose.connection.close().finally(() => process.exit(0));
      });
    });
  }
}

start().catch((error: unknown) => {
  console.error('[startup] Failed to start:', error instanceof Error ? error.message : error);
  process.exit(1);
});
