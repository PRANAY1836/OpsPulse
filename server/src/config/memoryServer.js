import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Always keep the downloaded MongoDB binary in server/node_modules/.cache,
// whichever folder npm was started from (otherwise it may download ~600MB again).
const downloadDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../node_modules/.cache/mongodb-memory-server',
);

/** Starts a throw-away MongoDB for tests and demo mode. Dev dependency only. */
export function createMemoryServer() {
  return MongoMemoryServer.create({ binary: { downloadDir } });
}
