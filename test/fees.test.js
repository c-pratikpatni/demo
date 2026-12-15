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

const { computeFeeV2, assertFeePolicy, expectedFee } = require('../lib/fees');
const { services } = require('../lib/services');

test('release 2.4.0 (fee engine v2): fee is 1.5%, not 15%', () => {
  assert.strictEqual(sendMoneyFee(500, '2.4.0'), 7.5);
  assert.strictEqual(sendMoneyFee(1000, '2.4.0'), 15);
});

test('release 2.4.0: min/max boundaries and 25-centavo round-up stay within policy', () => {
  assert.strictEqual(computeFeeV2(100), 5);
  assert.strictEqual(computeFeeV2(50000), 250);
  assert.strictEqual(computeFeeV2(1010), 15.25); // 15.15 rounded up to the next 0.25
  for (const amt of [1, 100, 333.33, 500, 777, 1000, 1010, 16666.67, 50000]) {
    assert.doesNotThrow(() => assertFeePolicy(amt, sendMoneyFee(amt, '2.4.0'), '2.4.0'));
    assert.doesNotThrow(() => assertFeePolicy(amt, sendMoneyFee(amt, '2.3.1'), '2.3.1'));
  }
});

test('fee-policy guard rejects out-of-policy and invalid fees', () => {
  assert.throws(() => assertFeePolicy(1000, 150, '2.4.0'), {
    code: 'FEE_POLICY_VIOLATION',
    message: /fee 150\.00 on 1000\.00 \(policy 15\.00\) release=2\.4\.0/,
  });
  assert.throws(() => assertFeePolicy(500, 75, '2.4.0'), { code: 'FEE_POLICY_VIOLATION' });
  assert.throws(() => assertFeePolicy(500, NaN, '2.4.0'), { code: 'FEE_POLICY_VIOLATION' });
  assert.strictEqual(expectedFee(1000), 15);
});

test('send money end-to-end: 2.4.0 and 2.3.1 charge policy fees and health check is ok', () => {
  for (const release240 of [true, false]) {
    const r500 = services.sendmoney.action(release240, { amount: '500' });
    const r1000 = services.sendmoney.action(release240, { amount: '1,000' });
    assert.strictEqual(r500.ok, true);
    assert.strictEqual(r500.fee, 7.5);
    assert.strictEqual(r500.total, 507.5);
    assert.strictEqual(r1000.ok, true);
    assert.strictEqual(r1000.fee, 15);
    assert.strictEqual(r1000.total, 1015);
    assert.strictEqual(services.sendmoney.health(release240).status, 200);
  }
});
