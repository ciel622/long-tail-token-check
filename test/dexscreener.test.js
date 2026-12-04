import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizePairs } from '../src/dexscreener.js';

const NOW = Date.parse('2026-12-04T00:00:00Z');
const DAY = 86_400_000;

test('summarizePairs picks the deepest Solana pool and derives signals', () => {
  const summary = summarizePairs(
    [
      {
        chainId: 'ethereum',
        pairAddress: 'EthPair',
        liquidity: { usd: 9_000_000 },
        txns: { h24: { buys: 1, sells: 99 } },
        pairCreatedAt: NOW - 300 * DAY
      },
      {
        chainId: 'solana',
        dexId: 'raydium',
        pairAddress: 'DeepPair',
        url: 'https://dexscreener.com/solana/deep',
        liquidity: { usd: 400_000 },
        volume: { h24: 120_000 },
        txns: { h24: { buys: 300, sells: 100 } },
        pairCreatedAt: NOW - 40 * DAY
      },
      {
        chainId: 'solana',
        dexId: 'orca',
        pairAddress: 'ShallowPair',
        liquidity: { usd: 50_000 },
        volume: { h24: 5_000 },
        txns: { h24: { buys: 10, sells: 90 } },
        pairCreatedAt: NOW - 2 * DAY
      }
    ],
    NOW
  );
  assert.equal(summary.found, true);
  assert.equal(summary.pairCount, 2);
  assert.equal(summary.deepestPair.pairAddress, 'DeepPair');
  assert.equal(summary.liquidityUsd, 450_000);
  assert.equal(summary.poolAgeDays, 40);
  assert.equal(summary.sellPressure, 0.25);
  assert.equal(summary.volume24hUsd, 120_000);
});

test('summarizePairs reports not found without Solana pairs', () => {
  assert.equal(summarizePairs([], NOW).found, false);
  assert.equal(summarizePairs(undefined, NOW).found, false);
  assert.equal(summarizePairs([{ chainId: 'base', liquidity: { usd: 1 } }], NOW).found, false);
});
