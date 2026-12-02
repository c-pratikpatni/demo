const test = require('node:test');
const assert = require('node:assert');
const { sendMoneyFee } = require('../lib/fees');

test('release 2.3.1: fee is 1.5% of the amount', () => {
  assert.strictEqual(sendMoneyFee(1000, '2.3.1'), 15);
  assert.strictEqual(sendMoneyFee(500, '2.3.1'), 7.5);
});

test('release 2.3.1: fee respects the PHP 5 minimum and PHP 250 maximum', () => {
  assert.strictEqual(sendMoneyFee(100, '2.3.1'), 5);
  assert.strictEqual(sendMoneyFee(50000, '2.3.1'), 250);
});

// ISS-4999 (recurring ISS-4997 / ISS-4998 signature): fee engine v2 (release 2.4.0)
// charged 15% instead of the 1.5% policy fee.
const { assertFeePolicy, computeFeeV2 } = require('../lib/fees');

test('release 2.4.0 (fee engine v2): PHP 500 -> 7.50 and PHP 1,000 -> 15.00 (not 75.00 / 150.00)', () => {
  assert.strictEqual(sendMoneyFee(500, '2.4.0'), 7.5);
  assert.strictEqual(sendMoneyFee(1000, '2.4.0'), 15);
  assert.strictEqual(computeFeeV2(1000), 15);
});

test('release 2.4.0: PHP 5 minimum, PHP 250 maximum and round-up to 25 centavos', () => {
  assert.strictEqual(sendMoneyFee(0.01, '2.4.0'), 5);
  assert.strictEqual(sendMoneyFee(100, '2.4.0'), 5);
  assert.strictEqual(sendMoneyFee(50000, '2.4.0'), 250);
  assert.strictEqual(sendMoneyFee(1010, '2.4.0'), 15.25); // 15.15 -> 15.25
});

test('release 2.4.0 stays within the 25-centavo rounding step of the 2.3.1 policy fee', () => {
  for (let amount = 1; amount <= 20000; amount += 37.13) {
    const v1 = sendMoneyFee(amount, '2.3.1');
    const v2 = sendMoneyFee(amount, '2.4.0');
    assert.ok(v2 >= v1 - 0.005 && v2 - v1 <= 0.255, `amount ${amount}: v1=${v1} v2=${v2}`);
    assert.strictEqual(assertFeePolicy(amount, v2, '2.4.0'), v2);
  }
});

test('fee-policy guard rejects a 15% fee with an actionable FEE_POLICY_VIOLATION', () => {
  assert.throws(() => assertFeePolicy(1000, 150, '2.4.0'), {
    code: 'FEE_POLICY_VIOLATION',
    message: 'FEE_POLICY_VIOLATION: fee 150.00 on 1000.00 (policy 15.00) release=2.4.0',
  });
  assert.throws(() => assertFeePolicy(500, 75, '2.4.0'), { code: 'FEE_POLICY_VIOLATION' });
  assert.throws(() => assertFeePolicy(1000, 1.5, '2.4.0'), { code: 'FEE_POLICY_VIOLATION' });
  assert.throws(() => assertFeePolicy(1000, NaN, '2.4.0'), { code: 'FEE_POLICY_VIOLATION' });
});

test('sendmoney health check and transfers pass on release 2.4.0 and 2.3.1', () => {
  const { services } = require('../lib/services');
  for (const release240 of [true, false]) {
    const h = services.sendmoney.health(release240);
    assert.strictEqual(h.status, 200);
    assert.strictEqual(h.body.error, undefined);
    const r500 = services.sendmoney.action(release240, { amount: '500' });
    assert.strictEqual(r500.ok, true);
    assert.strictEqual(r500.fee, 7.5);
    assert.strictEqual(r500.total, 507.5);
    const r1000 = services.sendmoney.action(release240, { amount: '1,000' });
    assert.strictEqual(r1000.fee, 15);
  }
});
