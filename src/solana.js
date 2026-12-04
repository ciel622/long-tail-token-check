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

export async function fetchMintAccount(mintAddress) {
  const result = await rpc('getAccountInfo', [mintAddress, { encoding: 'jsonParsed' }]);
  const info = result?.value?.data?.parsed?.info || {};
  return {
    source: 'Solana RPC getAccountInfo(jsonParsed)',
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    decimals: info.decimals,
    supply: info.supply,
    raw: { owner: result?.value?.owner, executable: result?.value?.executable }
  };
}

export async function fetchLargestAccounts(mintAddress) {
  const result = await rpc('getTokenLargestAccounts', [mintAddress]);
  const accounts = result?.value || [];
  const total = accounts.reduce((sum, item) => sum + Number(item.uiAmount || 0), 0);
  const top10 = accounts.slice(0, 10).reduce((sum, item) => sum + Number(item.uiAmount || 0), 0);
  return {
    source: 'Solana RPC getTokenLargestAccounts',
    top10Share: total > 0 ? top10 / total : undefined,
    largestAccounts: accounts.slice(0, 10).map((item) => ({ address: item.address, uiAmount: item.uiAmount }))
  };
}
