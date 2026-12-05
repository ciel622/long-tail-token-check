import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCoinGeckoConfig } from '../src/coingecko.js';

test('without a key, config uses the demo host and sends no key header', () => {
  const { base, headers } = resolveCoinGeckoConfig({});
  assert.equal(base, 'https://api.coingecko.com/api/v3');
  assert.equal(headers['x-cg-pro-api-key'], undefined);
  assert.equal(headers['x-cg-demo-api-key'], undefined);
});

test('with a key and no base override, config uses the pro host and pro header', () => {
  const { base, headers } = resolveCoinGeckoConfig({ COINGECKO_API_KEY: 'test-key' });
  assert.equal(base, 'https://pro-api.coingecko.com/api/v3');
  assert.equal(headers['x-cg-pro-api-key'], 'test-key');
});

test('with an explicit demo base, the demo header is used', () => {
  const { base, headers } = resolveCoinGeckoConfig({
    COINGECKO_API_KEY: 'test-key',
    COINGECKO_API_BASE: 'https://api.coingecko.com/api/v3'
  });
  assert.equal(base, 'https://api.coingecko.com/api/v3');
  assert.equal(headers['x-cg-demo-api-key'], 'test-key');
  assert.equal(headers['x-cg-pro-api-key'], undefined);
});
