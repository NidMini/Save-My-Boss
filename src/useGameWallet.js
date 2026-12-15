import { createPublicClient, createWalletClient, custom, http } from "viem";
import { KUB } from "./chain";

// Batch reads and slow polling: the public KUB RPC bans noisy IPs (403 "error code: 1006").
export const publicClient = createPublicClient({
  chain: KUB,
  transport: http(undefined, { batch: true }),
  pollingInterval: 12_000,
});

const walletClient = (active) =>
  createWalletClient({
    account: active.address,
    chain: KUB,
    transport: custom(active.provider),
  });

const legacyTx = async () => ({
  type: "legacy",
  gasPrice: await publicClient.getGasPrice(), // never hard-code 25 gwei
});

export async function writeLegacy(active, { address, abi, functionName, args = [], value = 0n }) {
  const client = walletClient(active);
  const tx = await legacyTx();
  return client.writeContract({ address, abi, functionName, args, value, ...tx });
}

export async function sendLegacy(active, { to, data = "0x", value = 0n }) {
  const client = walletClient(active);
  const tx = await legacyTx();
  return client.sendTransaction({ to, data, value, ...tx });
}

// Receipt polling also respects the 10-15s public-RPC limit.
export const wait = (hash) => publicClient.waitForTransactionReceipt({ hash, pollingInterval: 12_000 });

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
