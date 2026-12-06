const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));

export function scoreLiquidity(liquidityUsd) {
  if (!Number.isFinite(liquidityUsd)) return { score: 35, label: 'Liquidity unavailable', detail: 'No reliable liquidity figure was returned, so treat this cautiously.' };
  if (liquidityUsd >= 500000) return { score: 92, label: 'Deep liquidity', detail: 'The pool is large enough that normal trade sizes are less likely to be distorted by price impact.' };
  if (liquidityUsd >= 100000) return { score: 76, label: 'Usable liquidity', detail: 'The pool is workable, but larger buys still need a slippage check.' };
  if (liquidityUsd >= 25000) return { score: 55, label: 'Thin liquidity', detail: 'Small test trades may be fine, but larger entries or exits can move the price.' };
  return { score: 28, label: 'Very thin liquidity', detail: 'The pool is shallow, so a few trades can affect both entry and exit prices.' };
}

export function scorePoolAge(poolAgeDays) {
  if (!Number.isFinite(poolAgeDays)) return { score: 45, label: 'Pool age unknown', detail: 'No pool creation time was returned, so market history cannot be judged.' };
  if (poolAgeDays >= 90) return { score: 88, label: 'Mature pool', detail: 'The pool has operated for a while and is not a brand-new launch pool.' };
  if (poolAgeDays >= 30) return { score: 72, label: 'Some pool history', detail: 'It has passed the earliest volatility window, but holders and sell pressure still matter.' };
  if (poolAgeDays >= 7) return { score: 55, label: 'New pool', detail: 'History is short, so price and liquidity can change quickly.' };
  return { score: 30, label: 'Very new pool', detail: 'The pool launched recently, so unknown risk dominates.' };
}

export function scoreAuthorities({ mintAuthority, freezeAuthority, authoritiesKnown = true } = {}) {
  // A failed mint-account read must not be scored as "authorities renounced".
  if (!authoritiesKnown) return { score: 50, label: 'Authorities unknown', detail: 'The mint account could not be read, so mint and freeze authority status is unconfirmed.' };
  const mintRisk = mintAuthority ? 35 : 0;
  const freezeRisk = freezeAuthority ? 30 : 0;
  const score = clamp(95 - mintRisk - freezeRisk);
  if (!mintAuthority && !freezeAuthority) return { score, label: 'Authorities renounced', detail: 'Mint and freeze authorities are not retained, leaving less room for unilateral rule changes.' };
  if (mintAuthority && freezeAuthority) return { score, label: 'High authority risk', detail: 'Both mint and freeze authorities remain, so supply and freeze risk need close attention.' };
  if (mintAuthority) return { score, label: 'Mint authority remains', detail: 'New supply may still be minted, so check whether issuance rules are transparent.' };
  return { score, label: 'Freeze authority remains', detail: 'Accounts may still be frozen, so the exit path is not fully unconditional.' };
}

export function scoreConcentration(top10Share) {
  if (!Number.isFinite(top10Share)) return { score: 45, label: 'Concentration unknown', detail: 'Top holder share was not returned, so whale impact cannot be judged.' };
  if (top10Share <= 0.2) return { score: 88, label: 'Dispersed holders', detail: 'The top ten holders do not control much supply, limiting single-whale impact.' };
  if (top10Share <= 0.4) return { score: 68, label: 'Moderate concentration', detail: 'Large holders matter, so check whether they have been selling recently.' };
  if (top10Share <= 0.65) return { score: 45, label: 'Concentrated holders', detail: 'A small set of addresses controls much of the supply, so price can follow whale actions.' };
  return { score: 24, label: 'Highly concentrated', detail: 'Supply is concentrated in a few addresses, so exit risk needs special care.' };
}

export function scoreSellPressure(sellPressure) {
  if (!Number.isFinite(sellPressure)) return { score: 50, label: 'Sell pressure unknown', detail: 'The 24h buy/sell mix was not returned, so short-term moves should not be overread.' };
  if (sellPressure <= 0.35) return { score: 82, label: 'Low sell pressure', detail: 'Sells are a small share of 24h trades, so short-term exit pressure looks mild.' };
  if (sellPressure <= 0.55) return { score: 64, label: 'Balanced trading', detail: 'Buys and sells are close, so direction depends more on incoming demand.' };
  if (sellPressure <= 0.75) return { score: 42, label: 'Elevated sell pressure', detail: 'Sells already dominate enough that chasing buys can meet short-term exit flow.' };
  return { score: 24, label: 'Very high sell pressure', detail: 'The last 24h is mostly selling, so waiting for pressure to clear is safer.' };
}

export function buildCheck(input) {
  const parts = {
    liquidity: scoreLiquidity(input.liquidityUsd),
    poolAge: scorePoolAge(input.poolAgeDays),
    authorities: scoreAuthorities(input),
    concentration: scoreConcentration(input.top10Share),
    sellPressure: scoreSellPressure(input.sellPressure)
  };
  const weights = { liquidity: 0.28, poolAge: 0.16, authorities: 0.22, concentration: 0.2, sellPressure: 0.14 };
  const total = Math.round(Object.entries(parts).reduce((sum, [key, part]) => sum + part.score * weights[key], 0));
  const verdict = total >= 75 ? 'Relatively robust' : total >= 55 ? 'Small size only' : total >= 38 ? 'High risk' : 'Avoid for now';
  const summary = total >= 75
    ? 'No major red flag stands out, but position size and source data still deserve a check.'
    : total >= 55
      ? 'There is a usable base, but at least one risk should be confirmed before buying.'
      : total >= 38
        ? 'Red flags are common enough that only a tiny test or observation makes sense.'
        : 'Several indicators argue against a normal buy, so avoiding it is the safer call.';
  return { total, verdict, summary, parts };
}

export function compareToMedian(value, median) {
  if (!Number.isFinite(value) || !Number.isFinite(median) || median === 0) return 'peer median unavailable';
  const ratio = value / median;
  if (ratio >= 2) return 'well above peer median';
  if (ratio >= 1.15) return 'above peer median';
  if (ratio <= 0.5) return 'well below peer median';
  if (ratio <= 0.85) return 'below peer median';
  return 'near peer median';
}
