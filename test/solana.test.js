import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTop10Share, supplyUiFromMint } from '../src/solana.js';

test('top10 share is measured against total supply when available', () => {
  const accounts = Array.from({ length: 20 }, () => ({ uiAmount: 3 }));
  const { share, basis } = computeTop10Share(accounts, 100);
  assert.equal(share, 0.3);
  assert.equal(basis, 'total supply');
});

test('top10 share falls back to largest-accounts basis without supply', () => {
  const accounts = [{ uiAmount: 30 }, { uiAmount: 10 }, { uiAmount: 10 }];
  const { share, basis } = computeTop10Share(accounts, undefined);
  assert.equal(share, 1);
  assert.match(basis, /largest accounts only/);
});

test('supplyUiFromMint converts raw supply with decimals', () => {
  assert.equal(supplyUiFromMint({ supply: '1500000', decimals: 6 }), 1.5);
  assert.equal(supplyUiFromMint({}), undefined);
  assert.equal(supplyUiFromMint(undefined), undefined);
});
