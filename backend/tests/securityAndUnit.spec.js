import { isValidIsoDate } from '../utils/dateValidation.js';
import { sanitizeString, sanitizeValue } from '../middleware/sanitize.js';
import { assessmentTemplates } from '../utils/seedAssessments.js';

describe('Unit: Date validation', () => {
  test('accepts real ISO calendar dates', () => {
    expect(isValidIsoDate('2026-12-12')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
  });

  test('rejects malformed and impossible ISO dates', () => {
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('12-12-2026')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
    expect(isValidIsoDate(null)).toBe(false);
  });
});

describe('Unit: NoSQL injection & XSS sanitization', () => {
  test('strips $ operators, dotted keys, and prototype pollution keys recursively', () => {
    const dirty = {
      email: 'user@example.com',
      $ne: 'anything',
      'user.role': 'admin',
      __proto__: { admin: true },
      nested: { $gt: '', safe: 'ok' }
    };
    const clean = sanitizeValue(dirty);
    expect(clean.email).toBe('user@example.com');
    expect(clean.$ne).toBeUndefined();
    expect(clean['user.role']).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(clean, '__proto__')).toBe(false);
    expect(clean.nested).toEqual({ safe: 'ok' });
  });

  test('strips script tags and inline event handlers from strings', () => {
    const dirty = '<script>alert(1)</script>Hello <img onerror=alert(1) src=x>javascript:void(0)';
    const clean = sanitizeString(dirty);
    expect(clean).not.toMatch(/<script/i);
    expect(clean).not.toMatch(/javascript:/i);
    expect(clean).not.toMatch(/onerror=/i);
    expect(clean).toContain('Hello');
  });
});

describe('Unit: 16 Daily Evening Assessments integrity', () => {
  test('contains all 16 unique days with MCQ, Security, and Coding questions', () => {
    expect(assessmentTemplates).toHaveLength(16);
    const days = new Set(assessmentTemplates.map(a => a.dayNumber));
    expect(days.size).toBe(16);

    const types = new Set();
    for (const assessment of assessmentTemplates) {
      expect(assessment.questions.length).toBeGreaterThanOrEqual(3);
      for (const q of assessment.questions) {
        types.add(q.type);
        expect(q.correctOptionIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctOptionIndex).toBeLessThan(q.options.length);
      }
    }
    expect(types.has('mcq')).toBe(true);
    expect(types.has('security')).toBe(true);
    expect(types.has('coding')).toBe(true);
  });
});
