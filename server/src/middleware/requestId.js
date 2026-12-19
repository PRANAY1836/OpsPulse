import { randomUUID } from 'node:crypto';

// Accept an incoming id only if it looks like an id (no spaces/newlines), so a
// client cannot inject fake lines into our logs or response headers.
const VALID_ID = /^[\w.:-]{1,128}$/;

/**
 * Gives every request a correlation id:
 * - reuses the caller's X-Request-Id (e.g. from a load balancer) when it is valid,
 * - otherwise generates a UUID.
 * The id is available as req.id, echoed in the X-Request-Id response header,
 * and included in JSON error responses so a user-reported error can be found in the logs.
 */
export function requestId(req, res, next) {
  const incoming = req.get('X-Request-Id');
  req.id = incoming && VALID_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
}
