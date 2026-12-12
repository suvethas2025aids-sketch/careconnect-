const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeString(value) {
  if (typeof value !== 'string') return value;
  return value
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/\0/g, '');
}

export function sanitizeValue(value, depth = 0) {
  if (depth > 15) return undefined;
  if (typeof value === 'string') return sanitizeString(value);
  if (Array.isArray(value)) return value.map(item => sanitizeValue(item, depth + 1));
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const clean = {};
    for (const [key, item] of Object.entries(value)) {
      if (BLOCKED_KEYS.has(key) || key.startsWith('$') || key.includes('.')) continue;
      clean[key] = sanitizeValue(item, depth + 1);
    }
    return clean;
  }
  return value;
}

export function sanitizeRequest(req, res, next) {
  if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
  if (req.query && typeof req.query === 'object') req.query = sanitizeValue(req.query);
  if (req.params && typeof req.params === 'object') req.params = sanitizeValue(req.params);
  next();
}
