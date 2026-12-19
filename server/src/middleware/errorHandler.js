import { isProduction, isTest } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

export function notFound(req, _res, next) {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

/**
 * Single place that turns any error into a consistent JSON response:
 *   { "error": { "message": "...", "details": [ ... ] } }
 */
// Express recognises an error handler by its 4 parameters, so _next must stay.
export function errorHandler(err, req, res, _next) {
  let status = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error';
  let details = err.details;

  if (err.name === 'CastError') {
    // e.g. an invalid ObjectId reached a Mongoose query
    status = 400;
    message = `Invalid value for ${err.path}`;
  } else if (err.name === 'ValidationError') {
    // Mongoose schema validation (second line of defence after Zod)
    status = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
  } else if (err.code === 11000) {
    // MongoDB unique index violation
    status = 409;
    message = `${Object.keys(err.keyValue || {}).join(', ') || 'Value'} already exists`;
  } else if (err.type === 'entity.parse.failed') {
    // express.json() could not parse the body
    status = 400;
    message = 'Malformed JSON in request body';
  }

  if (status >= 500) {
    // Full error (with stack) goes to the server log only, tagged with the request id.
    if (!isTest) console.error(`[${req.id}]`, err);
    if (isProduction) {
      message = 'Internal server error';
      details = undefined;
    }
  }

  // Never send err.stack to the client. requestId lets support find this exact request in the logs.
  res.status(status).json({ error: { message, ...(details && { details }), requestId: req.id } });
}
