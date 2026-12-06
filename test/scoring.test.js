import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCheck, compareToMedian } from '../src/scoring.js';

test('healthy token scores as relatively robust', () => {
  const result = buildCheck({
    liquidityUsd: 800000,
    poolAgeDays: 180,
    mintAuthority: null,
    freezeAuthority: null,
    top10Share: 0.15,
    sellPressure: 0.3
  });
  assert.equal(result.verdict, 'Relatively robust');
  assert.ok(result.total >= 75);
});

test('thin new concentrated token is flagged', () => {
  const result = buildCheck({
    liquidityUsd: 5000,
    poolAgeDays: 1,
    mintAuthority: 'Authority111111111111111111111111111111111',
    freezeAuthority: 'Authority111111111111111111111111111111111',
    top10Share: 0.8,
    sellPressure: 0.9
  });
  assert.equal(result.verdict, 'Avoid for now');
  assert.ok(result.total < 38);
});

test('unknown authorities are not scored as renounced', () => {
  const result = buildCheck({
    liquidityUsd: 800000,
    poolAgeDays: 180,
    authoritiesKnown: false,
    top10Share: 0.15,
    sellPressure: 0.3
  });
  assert.equal(result.parts.authorities.label, 'Authorities unknown');
  assert.equal(result.parts.authorities.score, 50);
});

test('median comparison labels are stable', () => {
  assert.equal(compareToMedian(300, 100), 'well above peer median');
  assert.equal(compareToMedian(90, 100), 'near peer median');
  assert.equal(compareToMedian(20, 100), 'well below peer median');
});
