const form = document.querySelector('#check-form');
const result = document.querySelector('#result');

function card(title, part) {
  return `<article class="card"><div><h3>${title}</h3><strong>${part.label}</strong><p>${part.detail}</p></div><span>${part.score}</span></article>`;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const mint = document.querySelector('#mint').value.trim();
  result.innerHTML = '<p class="loading">Checking market and on-chain signals…</p>';
  const response = await fetch(`/api/check?mint=${encodeURIComponent(mint)}`);
  const data = await response.json();
  if (!response.ok) {
    result.innerHTML = `<p class="error">${data.error || 'Check failed'}</p>`;
    return;
  }
  const parts = data.check.parts;
  result.innerHTML = `
    <div class="summary">
      <div><p class="eyebrow">${data.mode} mode</p><h2>${data.check.verdict}</h2><p>${data.check.summary}</p>${data.note ? `<p class="hint">${data.note}</p>` : ''}</div>
      <div class="score">${data.check.total}<small>/100</small></div>
    </div>
    <div class="grid">
      ${card('Liquidity', parts.liquidity)}
      ${card('Pool age', parts.poolAge)}
      ${card('Authorities', parts.authorities)}
      ${card('Holder concentration', parts.concentration)}
      ${card('Sell pressure', parts.sellPressure)}
    </div>
    <details><summary>Sources and raw signals</summary><pre>${JSON.stringify(data, null, 2)}</pre></details>
  `;
});
