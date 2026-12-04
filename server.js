import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCheck, compareToMedian } from './src/scoring.js';
import { fetchPeerMedian, fetchSolanaTokenMarket } from './src/coingecko.js';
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
    comparisons: { volume24h: '接近同类中位数' },
    sources: ['Demo fixture', 'CoinGecko API (pending key)', 'Solana RPC (live when configured)']
  };
}

async function checkToken(mintAddress) {
  if (!process.env.COINGECKO_API_KEY) return demoPayload(mintAddress);
  const cached = cache.get(mintAddress);
  if (cached && Date.now() - cached.at < 60_000) return cached.value;
  const [market, mint, largest, peers] = await Promise.all([
    fetchSolanaTokenMarket(mintAddress),
    fetchMintAccount(mintAddress),
    fetchLargestAccounts(mintAddress),
    fetchPeerMedian()
  ]);
  const input = {
    liquidityUsd: market.liquidityUsd,
    poolAgeDays: undefined,
    mintAuthority: mint.mintAuthority,
    freezeAuthority: mint.freezeAuthority,
    top10Share: largest.top10Share,
    sellPressure: undefined
  };
  const value = {
    mintAddress,
    mode: 'live',
    market,
    solana: { mint, largest },
    check: buildCheck(input),
    comparisons: { volume24h: compareToMedian(market.volume24hUsd, peers.medianVolume24hUsd) },
    sources: [market.source, mint.source, largest.source, peers.source]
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
