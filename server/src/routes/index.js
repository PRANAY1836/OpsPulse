import { Router } from 'express';
import mongoose from 'mongoose';
import { getSummary } from '../controllers/stats.controller.js';
import { listUsers } from '../controllers/user.controller.js';
import { requireAuth } from '../middleware/auth.js';
import authRoutes from './auth.routes.js';
import incidentRoutes from './incident.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    data: { status: dbConnected ? 'ok' : 'degraded', db: dbConnected ? 'connected' : 'disconnected' },
  });
});

router.use('/auth', authRoutes);
router.use('/incidents', incidentRoutes);
router.get('/users', requireAuth, listUsers);
router.get('/stats/summary', requireAuth, getSummary);

export default router;
