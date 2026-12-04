const DEFAULT_RPC = 'https://api.mainnet-beta.solana.com';

async function rpc(method, params) {
  const response = await fetch(process.env.SOLANA_RPC_URL || DEFAULT_RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  if (!response.ok) throw new Error(`Solana RPC failed: ${response.status}`);
  const json = await response.json();
  if (json.error) throw new Error(json.error.message || 'Solana RPC error');
  return json.result;
}

export function supplyUiFromMint(info) {
  if (!info || info.supply == null || !Number.isFinite(info.decimals)) return undefined;
  const supply = Number(info.supply) / 10 ** info.decimals;
  return Number.isFinite(supply) && supply > 0 ? supply : undefined;
}

// Top-10 share must be measured against total supply. Dividing by the sum of
// the largest accounts alone (the RPC returns at most 20) inflates the share
// and would flag almost every token as concentrated.
export function computeTop10Share(accounts, supplyUi) {
  const top10 = accounts.slice(0, 10).reduce((sum, item) => sum + Number(item.uiAmount || 0), 0);
  if (Number.isFinite(supplyUi) && supplyUi > 0) {
    return { share: top10 / supplyUi, basis: 'total supply' };
  }
  const largestTotal = accounts.reduce((sum, item) => sum + Number(item.uiAmount || 0), 0);
  return {
    share: largestTotal > 0 ? top10 / largestTotal : undefined,
    basis: 'largest accounts only (total supply unavailable)'
  };
}

export async function fetchMintAccount(mintAddress) {
  const result = await rpc('getAccountInfo', [mintAddress, { encoding: 'jsonParsed' }]);
  const info = result?.value?.data?.parsed?.info || {};
  return {
    source: 'Solana RPC getAccountInfo(jsonParsed)',
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    decimals: info.decimals,
    supply: info.supply,
    supplyUi: supplyUiFromMint(info),
    raw: { owner: result?.value?.owner, executable: result?.value?.executable }
  };
}

export async function fetchLargestAccounts(mintAddress, supplyUi) {
  const result = await rpc('getTokenLargestAccounts', [mintAddress]);
  const accounts = result?.value || [];
  const { share, basis } = computeTop10Share(accounts, supplyUi);
  return {
    source: 'Solana RPC getTokenLargestAccounts',
    top10Share: share,
    top10ShareBasis: basis,
    largestAccounts: accounts.slice(0, 10).map((item) => ({ address: item.address, uiAmount: item.uiAmount }))
  };
}
