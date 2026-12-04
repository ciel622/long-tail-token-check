const DEFAULT_BASE = 'https://api.coingecko.com/api/v3';

function headers() {
  const key = process.env.COINGECKO_API_KEY;
  return key ? { 'x-cg-pro-api-key': key, accept: 'application/json' } : { accept: 'application/json' };
}

async function getJson(path) {
  const base = process.env.COINGECKO_API_BASE || DEFAULT_BASE;
  const response = await fetch(`${base}${path}`, { headers: headers() });
  if (!response.ok) throw new Error(`CoinGecko request failed: ${response.status}`);
  return response.json();
}

export async function fetchSolanaTokenMarket(mintAddress) {
  // CoinGecko token lookup by contract address on Solana. The app keeps the API key server-side.
  const data = await getJson(`/coins/solana/contract/${encodeURIComponent(mintAddress)}`);
  const market = data.market_data || {};
  return {
    source: 'CoinGecko /coins/solana/contract/{address}',
    id: data.id,
    symbol: data.symbol,
    name: data.name,
    priceUsd: market.current_price?.usd,
    marketCapUsd: market.market_cap?.usd,
    volume24hUsd: market.total_volume?.usd,
    priceChange24h: market.price_change_percentage_24h,
    liquidityUsd: market.total_value_locked?.usd,
    raw: {
      id: data.id,
      symbol: data.symbol,
      name: data.name,
      market_cap_rank: data.market_cap_rank,
      last_updated: data.last_updated
    }
  };
}

let peerMedianCache = null;
const PEER_MEDIAN_TTL_MS = 600_000;

export async function fetchPeerMedian() {
  // Peer set: top Solana-ecosystem tokens by market cap. The median moves
  // slowly, so cache it for 10 minutes instead of spending API quota per check.
  if (peerMedianCache && Date.now() - peerMedianCache.at < PEER_MEDIAN_TTL_MS) {
    return peerMedianCache.value;
  }
  const rows = await getJson('/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=50&page=1&sparkline=false');
  const volumes = rows.map((row) => row.total_volume).filter(Number.isFinite).sort((a, b) => a - b);
  const mid = Math.floor(volumes.length / 2);
  const median = volumes.length
    ? volumes.length % 2
      ? volumes[mid]
      : (volumes[mid - 1] + volumes[mid]) / 2
    : undefined;
  const value = { source: 'CoinGecko /coins/markets?category=solana-ecosystem', medianVolume24hUsd: median, sampleSize: volumes.length };
  peerMedianCache = { at: Date.now(), value };
  return value;
}
