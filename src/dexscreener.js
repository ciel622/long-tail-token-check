const DEFAULT_BASE = 'https://api.dexscreener.com';

// DexScreener supplies the market-structure signals CoinGecko's token endpoint
// does not expose directly: DEX liquidity, pool creation time, and 24h
// buy/sell counts. CoinGecko remains the market-data core (price, market cap,
// peer median); this module only fills the pool-level gaps.
export function summarizePairs(pairs, now = Date.now()) {
  const solanaPairs = (pairs || []).filter((pair) => pair.chainId === 'solana');
  if (!solanaPairs.length) {
    return { source: 'DexScreener /latest/dex/tokens/{address}', found: false };
  }
  const deepest = solanaPairs.reduce((best, pair) =>
    (pair.liquidity?.usd || 0) > (best.liquidity?.usd || 0) ? pair : best
  );
  const totalLiquidityUsd = solanaPairs.reduce(
    (sum, pair) => sum + (Number.isFinite(pair.liquidity?.usd) ? pair.liquidity.usd : 0),
    0
  );
  const buys = deepest.txns?.h24?.buys;
  const sells = deepest.txns?.h24?.sells;
  const totalTxns = Number.isFinite(buys) && Number.isFinite(sells) ? buys + sells : 0;
  return {
    source: 'DexScreener /latest/dex/tokens/{address}',
    found: true,
    pairCount: solanaPairs.length,
    deepestPair: {
      pairAddress: deepest.pairAddress,
      dexId: deepest.dexId,
      url: deepest.url,
      liquidityUsd: deepest.liquidity?.usd,
      pairCreatedAt: deepest.pairCreatedAt
    },
    // Exit depth across all Solana pools for this token.
    liquidityUsd: totalLiquidityUsd > 0 ? totalLiquidityUsd : undefined,
    volume24hUsd: deepest.volume?.h24,
    // Age of the deepest pool: the pool a swap would most likely route through.
    poolAgeDays: Number.isFinite(deepest.pairCreatedAt)
      ? Math.max(0, (now - deepest.pairCreatedAt) / 86_400_000)
      : undefined,
    sellPressure: totalTxns > 0 ? sells / totalTxns : undefined,
    buys24h: buys,
    sells24h: sells
  };
}

export async function fetchDexSummary(mintAddress) {
  const base = process.env.DEXSCREENER_API_BASE || DEFAULT_BASE;
  const response = await fetch(`${base}/latest/dex/tokens/${encodeURIComponent(mintAddress)}`, {
    headers: { accept: 'application/json' }
  });
  if (!response.ok) throw new Error(`DexScreener request failed: ${response.status}`);
  const data = await response.json();
  return summarizePairs(data.pairs);
}
