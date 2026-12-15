import { defineChain } from "viem";

const env = import.meta.env;
// Mainnet-first: default to KUB Mainnet unless explicitly set to testnet.
export const NETWORK = env.VITE_NETWORK === "testnet" ? "testnet" : "mainnet";
export const CHAIN_ID = NETWORK === "mainnet" ? 96 : 25925;
export const RPC = NETWORK === "mainnet" ? "https://rpc.bitkubchain.io" : "https://rpc-testnet.bitkubchain.io";
export const EXPLORER = NETWORK === "mainnet" ? "https://www.kubscan.com" : "https://testnet.kubscan.com";
export const CHAIN_NAME = NETWORK === "mainnet" ? "KUB Mainnet" : "KUB Testnet";

export const KUB = defineChain({
  id: CHAIN_ID,
  name: CHAIN_NAME,
  nativeCurrency: { name: NETWORK === "mainnet" ? "KUB" : "tKUB", symbol: NETWORK === "mainnet" ? "KUB" : "tKUB", decimals: 18 },
  rpcUrls: { default: { http: [RPC] } },
  blockExplorers: { default: { name: "KubScan", url: EXPLORER } },
  testnet: NETWORK !== "mainnet",
});

const MAINNET_USDT = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";
const MAINNET_ENTROPY = "0xa32236611eC11980B1F15760eB3432f7e25EFdC8";

// KUBLERX V3 (Uniswap fork). Use its own NPM; its pools need kublerxSwapCallback.
export const KUBLERX = {
  factory: "0xD679d310008A2595B8d3DeB83bb93EB23F9b0942",
  npm: "0xA8fa5d2774f850Fba2bC572e38b1dB340233e837",
  usdt: MAINNET_USDT,
  fee: 3000, // 0.30% for a new $BOSS/USDT pool
};

export const CONTRACTS = {
  boss: env.VITE_BOSS_ADDRESS || "",
  runner: env.VITE_RUNNER_ADDRESS || "",
  crate: env.VITE_CRATE_ADDRESS || "",
  usdt: env.VITE_USDT_ADDRESS || (NETWORK === "mainnet" ? MAINNET_USDT : ""),
  entropy: env.VITE_ENTROPY_ADDRESS || MAINNET_ENTROPY,
};

export const CRATE_COST = 5n * 10n ** 18n;
export const CRATE_CB_GAS = 150000n;
export const RUN_SCORE_CAP = 100000;

export const ABIS = {
  token: [
    "function balanceOf(address) view returns (uint256)",
    "function totalSupply() view returns (uint256)",
    "function approve(address spender, uint256 amount) returns (bool)",
    "function allowance(address owner, address spender) view returns (uint256)",
  ],
  runner: [
    "function settleRuns(uint256[] scores)",
    "function enterBossRush()",
    "function playerStats(address) view returns (uint256 score, uint256 rushEntries, uint256 bossBalance)",
    "function usdt() view returns (address)",
  ],
  usdt: [
    "function balanceOf(address) view returns (uint256)",
    "function allowance(address owner, address spender) view returns (uint256)",
    "function approve(address spender, uint256 amount)",
    "function decimals() view returns (uint8)",
  ],
  crate: [
    "function openCrate(bytes32 seed) payable returns (uint256 id)",
    "function crateResult(uint256 id) view returns (address player, uint8 tier, uint256 reward, bool done)",
    "function withdrawCredit()",
    "function lastId() view returns (uint256)",
    "function settle(uint256 id)",
  ],
  klFactory: [
    "function getPool(address token0, address token1, uint24 fee) view returns (address pool)",
  ],
  klNpm: [
    "function createAndInitializePoolIfNecessary(address token0,address token1,uint24 fee,uint160 sqrtPriceX96) payable returns (address pool)",
    "function mint((address token0,address token1,uint24 fee,int24 tickLower,int24 tickUpper,uint256 amount0Desired,uint256 amount1Desired,uint256 amount0Min,uint256 amount1Min,address recipient,uint256 deadline)) payable returns (uint256 tokenId,uint128 liquidity,uint256 amount0,uint256 amount1)",
  ],
  entropy: [
    "function fee(uint32 cbGas) view returns (uint256)",
    "function bountyGas() view returns (uint256)",
    "function protocolBps() view returns (uint256)",
    "function minGasPrice() view returns (uint256)",
    "function status(uint256 id) view returns (uint8)",
    "function results(uint256 id) view returns (uint256)",
    "function sealedHash(uint256 id) view returns (bytes32)",
    "function seal(uint256 id)",
    "function reveal(uint256 id) returns (uint256)",
  ],
};

export const txUrl = (hash) => `${EXPLORER}/tx/${hash}`;
export const addrUrl = (address) => `${EXPLORER}/address/${address}`;
export const shortAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");
