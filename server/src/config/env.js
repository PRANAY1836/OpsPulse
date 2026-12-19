import dotenv from 'dotenv';

// Load variables from server/.env (if present) into process.env.
dotenv.config({ quiet: true });

/**
 * Central place for configuration. Every other module reads config from here
 * instead of touching process.env directly, so it is easy to see what the
 * app depends on.
 */
export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
};

export const isProduction = env.nodeEnv === 'production';
export const isTest = env.nodeEnv === 'test';

/** Fail fast with a readable message instead of crashing later. */
export function assertRequiredEnv() {
  const missing = ['MONGO_URI', 'JWT_SECRET'].filter((key) => !process.env[key]);
  if (missing.length > 0) {
    console.error(
      `Missing required environment variables: ${missing.join(', ')}.\n` +
        'Copy server/.env.example to server/.env and fill in the values.',
    );
    process.exit(1);
  }
}
