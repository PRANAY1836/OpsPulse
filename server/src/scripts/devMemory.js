/**
 * Zero-setup demo mode: starts a throw-away in-memory MongoDB, seeds it
 * and boots the API. Data is lost when the process stops.
 * Usage: npm run dev:memory
 */
import { createMemoryServer } from '../config/memoryServer.js';

const mongo = await createMemoryServer();
process.env.MONGO_URI = mongo.getUri('opspulse');
process.env.JWT_SECRET ||= 'dev-only-secret-change-me';

// Import after setting env vars so the config module sees them.
await import('../server.js');
const { seedDatabase, DEMO_PASSWORD } = await import('./seedData.js');
await seedDatabase();
console.log(`In-memory database seeded. Log in with demo@opspulse.dev / ${DEMO_PASSWORD}`);

process.on('exit', () => mongo.stop());
