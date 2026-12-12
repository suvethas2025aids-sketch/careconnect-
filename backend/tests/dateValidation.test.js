import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidIsoDate } from '../utils/dateValidation.js';

test('accepts real ISO calendar dates', () => {
  assert.equal(isValidIsoDate('2026-12-12'), true);
  assert.equal(isValidIsoDate('2024-02-29'), true);
});

test('rejects malformed and impossible ISO dates', () => {
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(isValidIsoDate('12-12-2026'), false);
  assert.equal(isValidIsoDate(''), false);
  assert.equal(isValidIsoDate(null), false);
});
