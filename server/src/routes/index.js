import { Router } from 'express';
import mongoose from 'mongoose';
import { getSummary } from '../controllers/stats.controller.js';
import { listUsers } from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.js';
import authRoutes from './auth.routes.js';
import incidentRoutes from './incident.routes.js';

const router = Router();

/**
 * Readiness probe for Render / load balancers: 200 only when MongoDB is connected,
 * otherwise 503 so the platform stops routing traffic to this instance.
 */
router.get('/health', (_req, res) => {
  const dbConnected = mongoose.connection.readyState === 1; // 1 = connected
  res.set('Cache-Control', 'no-store');
  res.status(dbConnected ? 200 : 503).json({
    data: {
      status: dbConnected ? 'ok' : 'unavailable',
      db: dbConnected ? 'connected' : 'disconnected',
      uptimeSeconds: Math.round(process.uptime()),
    },
  });
});

router.use('/auth', authRoutes);
router.use('/incidents', incidentRoutes);
router.get('/users', requireAuth, listUsers);
router.get('/stats/summary', requireAuth, getSummary);

export default router;
