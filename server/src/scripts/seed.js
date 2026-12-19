// Usage: npm run seed   (uses MONGO_URI from server/.env)
import { connectDB, disconnectDB } from '../config/db.js';
import { assertRequiredEnv, env } from '../config/env.js';
import { DEMO_PASSWORD, seedDatabase } from './seedData.js';

assertRequiredEnv();
await connectDB(env.mongoUri);

const result = await seedDatabase();
console.log(`Seeded ${result.users} users and ${result.incidents} incidents.`);
console.log(`Log in with demo@opspulse.dev / ${DEMO_PASSWORD}`);

await disconnectDB();
