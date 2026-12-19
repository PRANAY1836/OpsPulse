import { createApp } from './app.js';
import { connectDB, disconnectDB } from './config/db.js';
import { assertRequiredEnv, env } from './config/env.js';

assertRequiredEnv();

try {
  await connectDB(env.mongoUri);
} catch (err) {
  console.error(`Could not connect to MongoDB: ${err.message}`);
  process.exit(1);
}

const app = createApp();
const server = app.listen(env.port, () => {
  console.log(`OpsPulse API listening on http://localhost:${env.port} (${env.nodeEnv})`);
});

// Close the HTTP server and DB connection cleanly on Ctrl+C / container stop.
async function shutdown(signal) {
  console.log(`${signal} received, shutting down...`);
  server.close(async () => {
    await disconnectDB();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

export { app, server };
