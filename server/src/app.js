import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env, isProduction, isTest } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { requestId } from './middleware/requestId.js';
import apiRoutes from './routes/index.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');

// Every log line carries the request id, so it can be matched with the id a user sees in an error.
morgan.token('id', (req) => req.id);
const LOG_FORMAT = isProduction
  ? ':id :remote-addr :method :url :status :res[content-length] - :response-time ms'
  : ':id :method :url :status :response-time ms';

/**
 * Builds the Express app WITHOUT starting a server or connecting to MongoDB.
 * Keeping these separate lets tests import the app and call it with Supertest.
 */
export function createApp() {
  const app = express();

  // Render (and most PaaS) put one reverse proxy in front of the app. Trusting exactly
  // one hop makes req.ip the real client IP, so rate limiting is per user, not per proxy.
  app.set('trust proxy', 1);

  app.use(requestId);
  app.use(helmet());
  app.use(cors({ origin: env.clientOrigin, exposedHeaders: ['X-Request-Id', 'Content-Disposition'] }));
  app.use(express.json({ limit: '100kb' }));
  if (!isTest) app.use(morgan(LOG_FORMAT));

  app.use('/api', apiRoutes);

  // In production the API also serves the built React app (single deployment).
  if (isProduction && fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
