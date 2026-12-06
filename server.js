import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCheck, compareToMedian } from './src/scoring.js';
import { fetchPeerMedian, fetchSolanaTokenMarket } from './src/coingecko.js';
import { fetchDexSummary } from './src/dexscreener.js';
import { fetchLargestAccounts, fetchMintAccount } from './src/solana.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const port = Number(process.env.PORT || 4173);
const cache = new Map();
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function demoPayload(mintAddress) {
  const input = {
    liquidityUsd: 125000,
    poolAgeDays: 42,
    mintAuthority: null,
    freezeAuthority: 'DemoFreezeAuthority111111111111111111111111',
    top10Share: 0.38,
    sellPressure: 0.58
  };
  return {
    mintAddress,
    mode: 'demo',
    note: 'Demo data is shown until a CoinGecko API key is configured.',
    check: buildCheck(input),
    comparisons: { volume24h: 'near peer median' },
    sources: ['Demo fixture', 'CoinGecko API (pending key)', 'Solana RPC (live when configured)']
  };
}

const MINT_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function settledValue(result) {
  return result.status === 'fulfilled' ? result.value : undefined;
}

async function checkToken(mintAddress) {
  if (process.env.DEMO_MODE === '1') return demoPayload(mintAddress);
  const cached = cache.get(mintAddress);
  if (cached && Date.now() - cached.at < 60_000) return cached.value;

  // Each source degrades independently: a failed RPC or API call marks its
  // signal unknown instead of failing the whole check.
  const mintResult = await Promise.allSettled([fetchMintAccount(mintAddress)]).then(([r]) => r);
  const mint = settledValue(mintResult);
  const hasCoinGeckoKey = Boolean(process.env.COINGECKO_API_KEY);
  const [largestResult, dexResult, marketResult, peersResult] = await Promise.allSettled([
    fetchLargestAccounts(mintAddress, mint?.supplyUi),
    fetchDexSummary(mintAddress),
    hasCoinGeckoKey ? fetchSolanaTokenMarket(mintAddress) : Promise.reject(new Error('CoinGecko API key not configured')),
    hasCoinGeckoKey ? fetchPeerMedian() : Promise.reject(new Error('CoinGecko API key not configured'))
  ]);
  const largest = settledValue(largestResult);
  const dex = settledValue(dexResult);
  const market = settledValue(marketResult);
  const peers = settledValue(peersResult);

  if (!mint && !dex?.found && !market) {
    throw new Error('All data sources are unavailable for this token right now.');
  }

  const input = {
    liquidityUsd: dex?.liquidityUsd ?? market?.liquidityUsd,
    poolAgeDays: dex?.poolAgeDays,
    mintAuthority: mint?.mintAuthority,
    freezeAuthority: mint?.freezeAuthority,
    authoritiesKnown: Boolean(mint),
    top10Share: largest?.top10Share,
    sellPressure: dex?.sellPressure
  };
  const unavailable = [
    ['Solana mint account', mintResult],
    ['Solana largest accounts', largestResult],
    ['DexScreener pools', dexResult],
    ['CoinGecko market', marketResult],
    ['CoinGecko peer median', peersResult]
  ]
    .filter(([, result]) => result.status === 'rejected')
    .map(([name, result]) => `${name}: ${result.reason?.message || 'unavailable'}`);

  const value = {
    mintAddress,
    mode: market ? 'live' : 'live-partial',
    note: market
      ? undefined
      : 'CoinGecko API key is not configured yet; showing live Solana and DexScreener data.',
    market,
    dex,
    solana: { mint, largest },
    check: buildCheck(input),
    comparisons: {
      volume24h: compareToMedian(market?.volume24hUsd ?? dex?.volume24hUsd, peers?.medianVolume24hUsd)
    },
    sources: [market?.source, dex?.source, mint?.source, largest?.source, peers?.source].filter(Boolean),
    unavailable
  };
  cache.set(mintAddress, { at: Date.now(), value });
  return value;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname === '/api/check') {
      const mintAddress = url.searchParams.get('mint')?.trim();
      if (!mintAddress) return sendJson(res, 400, { error: 'mint is required' });
      if (!MINT_PATTERN.test(mintAddress)) return sendJson(res, 400, { error: 'That does not look like a Solana mint address.' });
      return sendJson(res, 200, await checkToken(mintAddress));
    }
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const body = await readFile(join(root, 'public', file));
    res.writeHead(200, { 'content-type': mime[extname(file)] || 'text/plain; charset=utf-8' });
    res.end(body);
  } catch (error) {
    sendJson(res, 500, { error: error.message });
  }
});

server.listen(port, () => {
  console.log(`Long Tail Token Check running at http://127.0.0.1:${port}`);
});
