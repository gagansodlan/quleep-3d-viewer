import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { config } from './config';
import modelsRouter from './routes/models.routes';
import settingsRouter from './routes/settings.routes';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiLimiter } from './middleware/rateLimit';

/**
 * Builds the Express app without binding a port, so the same app can run as a
 * long-lived process (Render) or inside a serverless handler (Vercel).
 */
export function createApp(): express.Express {
  const app = express();

  // Hosts terminate TLS in front of us, so trust their forwarding headers when
  // building absolute model URLs.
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

  return app;
}
