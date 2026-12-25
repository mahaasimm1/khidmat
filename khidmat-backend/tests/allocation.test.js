// Run with: npm test   (uses Node's built-in test runner, no extra packages)
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { allocate } = require('../src/services/allocation');

const cause = (id, target, raised, extra = {}) => ({
  id,
  title: id,
  category: 'general',
  target_amount: target,
  raised_amount: raised,
  zakat_eligible: false,
  status: 'active',
  ...extra,
});

const sum = (allocs) => Math.round(allocs.reduce((s, a) => s + a.amount * 100, 0)) / 100;
const byId = (allocs) => Object.fromEntries(allocs.map((a) => [a.cause_id, a.amount]));

test('chosen cause gets 100%', () => {
  const { allocations } = allocate({ amount: 5000, causeId: 'water', causes: [cause('water', 1000, 0)] });
  assert.deepEqual(allocations, [{ cause_id: 'water', amount: 5000 }]);
});

test('chosen cause that does not exist -> 404', () => {
  assert.throws(() => allocate({ amount: 100, causeId: 'nope', causes: [] }), { status: 404 });
});

test('zakat to a non-zakat cause is rejected', () => {
  assert.throws(
    () => allocate({ amount: 100, isZakat: true, causeId: 'school', causes: [cause('school', 1000, 0)] }),
    { status: 400, message: /not eligible for zakat/ }
  );
});

test('invalid amount is rejected', () => {
  assert.throws(() => allocate({ amount: 0, causes: [] }), { status: 400 });
  assert.throws(() => allocate({ amount: -5, causes: [] }), { status: 400 });
  assert.throws(() => allocate({ amount: 'abc', causes: [] }), { status: 400 });
});

test('where most needed: split in proportion to amount still needed', () => {
  const causes = [cause('a', 10000, 7000), cause('b', 10000, 4000)]; // need 3000 vs 6000
  const { allocations } = allocate({ amount: 900, causes });
  assert.deepEqual(byId(allocations), { a: 300, b: 600 });
});

test('zakat donation only goes to zakat-eligible causes', () => {
  const causes = [
    cause('food', 10000, 0, { zakat_eligible: true }),
    cause('school', 10000, 0),
  ];
  const { allocations } = allocate({ amount: 1000, isZakat: true, causes });
  assert.deepEqual(byId(allocations), { food: 1000 });
});

test('priority rule doubles a cause share', () => {
  const causes = [cause('a', 10000, 0), cause('b', 10000, 0)];
  const rules = [{ cause_id: 'a', priority: 2, active: true, zakat_only: false }];
  const { allocations } = allocate({ amount: 900, causes, rules });
  assert.deepEqual(byId(allocations), { a: 600, b: 300 });
});

test('category rule applies to every cause in that category', () => {
  const causes = [
    cause('flood', 10000, 0, { category: 'emergency' }),
    cause('library', 10000, 0, { category: 'education' }),
  ];
  const rules = [{ category: 'emergency', priority: 3, active: true, zakat_only: false }];
  const { allocations } = allocate({ amount: 400, causes, rules });
  assert.deepEqual(byId(allocations), { flood: 300, library: 100 });
});

test('inactive and zakat-only rules are ignored when they do not apply', () => {
  const causes = [cause('a', 10000, 0, { zakat_eligible: true }), cause('b', 10000, 0, { zakat_eligible: true })];
  const rules = [
    { cause_id: 'a', priority: 5, active: false },
    { cause_id: 'b', priority: 5, active: true, zakat_only: true },
  ];
  // Not zakat: neither rule applies -> equal split
  assert.deepEqual(byId(allocate({ amount: 200, causes, rules }).allocations), { a: 100, b: 100 });
  // Zakat: b's zakat-only rule applies
  assert.deepEqual(byId(allocate({ amount: 600, isZakat: true, causes, rules }).allocations), { a: 100, b: 500 });
});

test('no cause gets more than it needs; extra is re-shared', () => {
  const causes = [cause('almost', 10000, 9900), cause('far', 10000, 0)]; // need 100 vs 10000
  const rules = [{ cause_id: 'almost', priority: 5, active: true }];
  const { allocations } = allocate({ amount: 5000, causes, rules });
  assert.deepEqual(byId(allocations), { almost: 100, far: 4900 });
});

test('when every cause is full, the rest is shared by priority', () => {
  const causes = [cause('a', 1000, 800), cause('b', 1000, 900)]; // need 200 + 100
  const rules = [{ cause_id: 'a', priority: 3, active: true }];
  const { allocations } = allocate({ amount: 1100, causes, rules });
  // 300 fills both; remaining 800 split 3:1
  assert.deepEqual(byId(allocations), { a: 800, b: 300 });
  assert.equal(sum(allocations), 1100);
});

test('causes already at goal still receive money when nothing else is open', () => {
  const causes = [cause('done', 1000, 1000), cause('closed', 1000, 0, { status: 'completed' })];
  assert.deepEqual(byId(allocate({ amount: 500, causes }).allocations), { done: 500 });
});

test('no active eligible cause -> error asking the donor to pick one', () => {
  assert.throws(() => allocate({ amount: 500, causes: [cause('x', 10, 0, { status: 'paused' })] }), { status: 400 });
  assert.throws(() => allocate({ amount: 500, isZakat: true, causes: [cause('x', 10, 0)] }), {
    status: 400,
    message: /zakat/,
  });
});

test('parts always add up exactly to the donation (rounding)', () => {
  const causes = [cause('a', 10000, 0), cause('b', 10000, 0), cause('c', 10000, 0)];
  for (const amount of [100, 333.33, 1000.01, 7, 0.01]) {
    const { allocations } = allocate({ amount, causes });
    assert.equal(sum(allocations), amount, `amount ${amount}`);
  }
});

test('zakat-only cause refuses general money and is skipped for it', () => {
  const zakatOnly = cause('z', 1000, 0, { zakat_eligible: true, accepts_general: false });
  const regular = cause('r', 1000, 0);
  assert.throws(() => allocate({ amount: 100, causeId: 'z', causes: [zakatOnly] }), { status: 400, message: /only accepts zakat/ });
  assert.deepEqual(byId(allocate({ amount: 100, causes: [zakatOnly, regular] }).allocations), { r: 100 });
  assert.deepEqual(byId(allocate({ amount: 100, isZakat: true, causes: [zakatOnly, regular] }).allocations), { z: 100 });
});

test('category rules match regardless of capital letters (NGO uses "Emergency")', () => {
  const causes = [cause('flood', 10000, 0, { category: 'Emergency' }), cause('lib', 10000, 0, { category: 'Education' })];
  const rules = [{ category: 'emergency', priority: 3, active: true }];
  assert.deepEqual(byId(allocate({ amount: 400, causes, rules }).allocations), { flood: 300, lib: 100 });
});

test('whole-rupee donations are split into whole rupees', () => {
  const causes = [cause('a', 10000, 0), cause('b', 70000, 0), cause('c', 33333, 0)];
  const { allocations } = allocate({ amount: 5000, causes });
  assert.ok(allocations.every((x) => Number.isInteger(x.amount)), JSON.stringify(allocations));
  assert.equal(allocations.reduce((s, x) => s + x.amount, 0), 5000);
});

test('amounts with paisa still add up exactly', () => {
  const causes = [cause('a', 10000, 0), cause('b', 70000, 0), cause('c', 33333, 0)];
  const { allocations } = allocate({ amount: 1000.55, causes });
  assert.equal(Math.round(allocations.reduce((s, x) => s + x.amount, 0) * 100), 100055);
});
