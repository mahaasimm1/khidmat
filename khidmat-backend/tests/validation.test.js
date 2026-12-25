// Input checks for donations and allocation rules (no database needed).
process.env.SUPABASE_URL ||= 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_KEY ||= 'test-key';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseDonationBody } = require('../src/controllers/donations.controller');
const { parseRule } = require('../src/controllers/money.controller');
const { SELF_SIGNUP_ROLES } = require('../src/controllers/auth.controller');

test('signup can never pick admin (NGO roles: donor, admin)', () => {
  assert.deepEqual(SELF_SIGNUP_ROLES, ['donor']);
});

test('donation body: amount required and positive', () => {
  assert.match(parseDonationBody({}).error, /amount is required/);
  assert.match(parseDonationBody({ amount: 0 }).error, /positive/);
  assert.match(parseDonationBody({ amount: '500' }).error, /positive/);
});

test('donation body: unknown type and bad cause id rejected', () => {
  assert.match(parseDonationBody({ amount: 5, type: 'weekly' }).error, /type must be/);
  assert.match(parseDonationBody({ amount: 5, cause_id: 'abc' }).error, /cause_id/);
});

test('donation body: maps to NGO donation types', () => {
  assert.deepEqual(parseDonationBody({ amount: 100 }), { causeId: null, amount: 100, donationType: 'general', recurring: false });
  assert.equal(parseDonationBody({ amount: 100, type: 'one_time' }).donationType, 'general');
  assert.equal(parseDonationBody({ amount: 100, type: 'sadaqah' }).donationType, 'sadaqah');
  assert.deepEqual(parseDonationBody({ amount: 100, cause_id: '7', type: 'zakat', recurring: true }), {
    causeId: 7, amount: 100, donationType: 'zakat', recurring: true,
  });
  // old clients
  assert.deepEqual(parseDonationBody({ amount: 100, type: 'recurring', is_zakat: true }), {
    causeId: null, amount: 100, donationType: 'zakat', recurring: true,
  });
});

test('rule: needs name and a cause or category', () => {
  assert.match(parseRule({ cause_id: 'x' }, false).error, /name/);
  assert.match(parseRule({ name: 'Urgent' }, false).error, /cause_id or a category/);
  assert.ok(parseRule({ name: 'Urgent', category: 'emergency', priority: 3 }, false).rule);
});

test('rule: priority must be 1..5', () => {
  for (const bad of [0, 6, 2.5, '3']) {
    assert.match(parseRule({ name: 'x', category: 'c', priority: bad }, false).error, /priority/);
  }
  assert.equal(parseRule({ priority: 5 }, true).rule.priority, 5);
});

test('NGO cause donation_type values', () => {
  const { isZakatEligible, acceptsGeneral } = require('../src/repositories/causes.repository');
  assert.equal(isZakatEligible('Both'), true);
  assert.equal(acceptsGeneral('Both'), true);
  assert.equal(isZakatEligible('Regular Donation'), false);
  assert.equal(acceptsGeneral('Regular Donation'), true);
  assert.equal(isZakatEligible('Zakat'), true);
  assert.equal(acceptsGeneral('Zakat'), false);
  assert.equal(isZakatEligible(null), false);
  assert.equal(acceptsGeneral(null), true);
});
