import { httpError } from '../utils/httpError.js';

export function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return next(httpError(400, issue?.message || 'Invalid request payload'));
    }
    req.body = parsed.data;
    next();
  };
}

export function validateQuery(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return next(httpError(400, issue?.message || 'Invalid query parameters'));
    }
    req.query = parsed.data;
    next();
  };
}
