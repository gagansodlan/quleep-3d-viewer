import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { config } from './config';
import modelsRouter from './routes/models.routes';
import settingsRouter from './routes/settings.routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiLimiter } from './middleware/rateLimit';

const app = express();

// Render/Vercel terminate TLS in front of us, so trust their forwarding headers
// when building absolute model URLs.
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  cors({
    origin: config.clientOrigins.includes('*') ? true : config.clientOrigins,
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  }),
);
app.use(express.json({ limit: '64kb' }));

// Every API route is rate limited; uploads add their own tighter limiter.
app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/models', modelsRouter);
app.use('/api/settings', settingsRouter);
app.use(notFoundHandler);
app.use(errorHandler);

async function start(): Promise<void> {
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
