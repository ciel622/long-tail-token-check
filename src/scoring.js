const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));

export function scoreLiquidity(liquidityUsd) {
  if (!Number.isFinite(liquidityUsd)) return { score: 35, label: '流动性数据缺失', detail: '没有拿到可靠流动性，先按谨慎处理。' };
  if (liquidityUsd >= 500000) return { score: 92, label: '流动性较深', detail: '池子规模较大，正常金额进出相对不容易被价格冲击放大。' };
  if (liquidityUsd >= 100000) return { score: 76, label: '流动性可用', detail: '池子不算薄，但大额买入仍要看滑点。' };
  if (liquidityUsd >= 25000) return { score: 55, label: '流动性偏薄', detail: '小额试探可以，大额进出容易推高价格。' };
  return { score: 28, label: '流动性很薄', detail: '池子太浅，买入和卖出都可能被少数交易影响。' };
}

export function scorePoolAge(poolAgeDays) {
  if (!Number.isFinite(poolAgeDays)) return { score: 45, label: '池龄未知', detail: '没有拿到池子创建时间，无法判断它经历过多少市场波动。' };
  if (poolAgeDays >= 90) return { score: 88, label: '池子较成熟', detail: '已经运行一段时间，不是一上线就冲的极新池。' };
  if (poolAgeDays >= 30) return { score: 72, label: '池子有一定历史', detail: '过了最初的剧烈波动期，但仍要看持仓和卖压。' };
  if (poolAgeDays >= 7) return { score: 55, label: '池子还很新', detail: '历史太短，价格和流动性都可能快速变化。' };
  return { score: 30, label: '池子非常新', detail: '刚上线不久，信息不足，风险主要来自未知。' };
}

export function scoreAuthorities({ mintAuthority, freezeAuthority, authoritiesKnown = true } = {}) {
  // A failed mint-account read must not be scored as "authorities renounced".
  if (!authoritiesKnown) return { score: 50, label: '权限未知', detail: '没有拿到 mint 账户数据，无法确认增发与冻结权限是否还在。' };
  const mintRisk = mintAuthority ? 35 : 0;
  const freezeRisk = freezeAuthority ? 30 : 0;
  const score = clamp(95 - mintRisk - freezeRisk);
  if (!mintAuthority && !freezeAuthority) return { score, label: '权限已放弃', detail: 'mint 与 freeze 权限都未保留，规则被单方改动的空间较小。' };
  if (mintAuthority && freezeAuthority) return { score, label: '权限风险高', detail: 'mint 与 freeze 权限都还在，增发或冻结风险需要重点看。' };
  if (mintAuthority) return { score, label: 'mint 权限还在', detail: '仍可能增发，买入前要确认增发规则是否透明。' };
  return { score, label: 'freeze 权限还在', detail: '仍可能冻结账户，卖出路径不是完全无条件。' };
}

export function scoreConcentration(top10Share) {
  if (!Number.isFinite(top10Share)) return { score: 45, label: '持仓集中度未知', detail: '没有拿到头部持仓占比，无法判断大户影响。' };
  if (top10Share <= 0.2) return { score: 88, label: '持仓较分散', detail: '前十持仓占比不高，单个大户砸盘的影响相对有限。' };
  if (top10Share <= 0.4) return { score: 68, label: '持仓中等集中', detail: '头部持仓有影响力，买入前要看大户近期是否在卖。' };
  if (top10Share <= 0.65) return { score: 45, label: '持仓偏集中', detail: '少数地址掌握较多筹码，价格容易被大户动作带动。' };
  return { score: 24, label: '持仓高度集中', detail: '筹码集中在少数地址，退出时要特别谨慎。' };
}

export function scoreSellPressure(sellPressure) {
  if (!Number.isFinite(sellPressure)) return { score: 50, label: '卖压未知', detail: '没有拿到近 24 小时买卖结构，先不要把短期涨跌当结论。' };
  if (sellPressure <= 0.35) return { score: 82, label: '卖压较低', detail: '近 24 小时卖出占比不高，短期抛压相对温和。' };
  if (sellPressure <= 0.55) return { score: 64, label: '买卖较均衡', detail: '买卖力量接近，价格方向更多取决于后续资金。' };
  if (sellPressure <= 0.75) return { score: 42, label: '卖压偏高', detail: '卖出占比已经偏高，追买容易接到短期抛压。' };
  return { score: 24, label: '卖压很高', detail: '近 24 小时以卖出为主，先等抛压释放更稳妥。' };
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
  const verdict = total >= 75 ? '相对稳健' : total >= 55 ? '谨慎小额' : total >= 38 ? '高风险' : '先避开';
  const summary = total >= 75
    ? '主要风险项没有明显红灯，但仍建议控制仓位并复核原始数据。'
    : total >= 55
      ? '有可用基础，但至少一项风险需要你买入前确认。'
      : total >= 38
        ? '红灯偏多，只适合非常小额试探或先观察。'
        : '多项指标不适合普通用户直接买入，先避开更稳妥。';
  return { total, verdict, summary, parts };
}

export function compareToMedian(value, median) {
  if (!Number.isFinite(value) || !Number.isFinite(median) || median === 0) return '暂无同类中位数';
  const ratio = value / median;
  if (ratio >= 2) return '明显高于同类中位数';
  if (ratio >= 1.15) return '高于同类中位数';
  if (ratio <= 0.5) return '明显低于同类中位数';
  if (ratio <= 0.85) return '低于同类中位数';
  return '接近同类中位数';
}
