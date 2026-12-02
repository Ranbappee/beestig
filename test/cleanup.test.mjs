import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanupPlan } from '../api/_lib/cleanup.js';

test('inschrijvingen blijven tot eind maart 2027, daarna worden ze gewist', () => {
  assert.equal(cleanupPlan(new Date('2026-12-20T12:00:00+01:00')).retention, false);
  assert.equal(cleanupPlan(new Date('2027-03-31T23:59:00+02:00')).retention, false);
  assert.equal(cleanupPlan(new Date('2027-04-01T00:00:00+02:00')).retention, true);
  assert.equal(cleanupPlan(new Date('2026-12-20')).expired, true, 'verlopen inloglinks altijd opruimen');
});
