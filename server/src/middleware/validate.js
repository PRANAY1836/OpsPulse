import { AppError } from '../utils/AppError.js';

/**
 * Validates req.body / req.query / req.params against Zod schemas.
 * The cleaned (trimmed, coerced, defaulted) values are stored on req.valid
 * so controllers never work with raw user input.
 *
 * Usage: router.post('/', validate({ body: createSchema }), controller)
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = {};

  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;

    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || part,
        message: issue.message,
      }));
      throw new AppError(400, 'Validation failed', details);
    }
    req.valid[part] = result.data;
  }

  next();
};
