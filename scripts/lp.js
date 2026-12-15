// Add $BOSS/USDT liquidity on KUB Mainnet with the deployer key (alternative to the web button).
// Env: LP_BOSS_AMOUNT=1000 LP_USDT_AMOUNT=10 LP_PRICE_USDT_PER_BOSS=0.01 LP_RANGE_PCT=30
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env.local") });
require("dotenv").config();
const fs = require("fs");
const hre = require("hardhat");
const { parseUnits, zeroAddress } = hre.ethers;

const NPM = "0xA8fa5d2774f850Fba2bC572e38b1dB340233e837";
const FACTORY = "0xD679d310008A2595B8d3DeB83bb93EB23F9b0942";
const USDT = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";
const FEE = 3000;

const isqrt = (n) => {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
};

async function main() {
  if (hre.network.name !== "kubMainnet") throw new Error("LP script is mainnet-only");
  const [signer] = await hre.ethers.getSigners();
  const root = path.resolve(__dirname, "..");
  const deployed = JSON.parse(fs.readFileSync(path.join(root, "deployed.json"), "utf8"));
  const bossAddr = process.env.VITE_BOSS_ADDRESS || deployed.boss;
  if (!bossAddr) throw new Error("No $BOSS address: deploy first or set VITE_BOSS_ADDRESS");

  const bossAmount = process.env.LP_BOSS_AMOUNT || "1000";
  const usdtAmount = process.env.LP_USDT_AMOUNT || "10";
  const price = Number(process.env.LP_PRICE_USDT_PER_BOSS || "0.01");
  const rangePct = Number(process.env.LP_RANGE_PCT || "30");
  if (!(price > 0)) throw new Error("LP_PRICE_USDT_PER_BOSS must be > 0");

  const legacy = async () => ({ type: 0, gasPrice: await hre.ethers.provider.getGasPrice() });
  const bossIsToken0 = BigInt(bossAddr) < BigInt(USDT);
  const token0 = bossIsToken0 ? bossAddr : USDT;
  const token1 = bossIsToken0 ? USDT : bossAddr;
  const priceMicro = Math.round(price * 1e6);
  const sqrt = bossIsToken0
    ? isqrt((BigInt(priceMicro) << 192n) / 1_000_000_000_000n)
    : isqrt((1_000_000_000_000_000_000n << 192n) / BigInt(priceMicro));

  const boss = new hre.ethers.Contract(bossAddr, [
    "function allowance(address,address) view returns (uint256)",
    "function approve(address,uint256) returns (bool)",
  ], signer);
  const usdt = new hre.ethers.Contract(USDT, [
    "function allowance(address,address) view returns (uint256)",
    "function approve(address,uint256)",
  ], signer);
  const factory = new hre.ethers.Contract(FACTORY, [
    "function getPool(address,address,uint24) view returns (address)",
  ], signer);
  const npm = new hre.ethers.Contract(NPM, [
    "function createAndInitializePoolIfNecessary(address,address,uint24,uint160) payable returns (address)",
    "function mint((address token0,address token1,uint24 fee,int24 tickLower,int24 tickUpper,uint256 amount0Desired,uint256 amount1Desired,uint256 amount0Min,uint256 amount1Min,address recipient,uint256 deadline)) payable returns (uint256 tokenId,uint128 liquidity,uint256 amount0,uint256 amount1)",
  ], signer);

  const bossDesired = parseUnits(bossAmount, 18);
  const usdtDesired = parseUnits(usdtAmount, 6);
  const me = await signer.getAddress();

  if ((await boss.allowance(me, NPM)) < bossDesired) {
    console.log("approve $BOSS...");
    await (await boss.approve(NPM, bossDesired, await legacy())).wait();
  }
  const uAllowance = await usdt.allowance(me, NPM);
  if (uAllowance > 0n) {
    console.log("reset USDT allowance...");
    await (await usdt.approve(NPM, 0n, await legacy())).wait();
  }
  console.log("approve USDT...");
  await (await usdt.approve(NPM, usdtDesired, await legacy())).wait();

  const pool = await factory.getPool(token0, token1, FEE);
  if (pool === zeroAddress) {
    console.log("create pool...");
    await (await npm.createAndInitializePoolIfNecessary(token0, token1, FEE, sqrt, await legacy())).wait();
  } else {
    console.log("pool already exists:", pool);
  }

  const center = Math.floor(Math.log(Number((sqrt * sqrt) >> 192n)) / Math.log(1.0001));
  const delta = Math.max(60, Math.round((Math.log(1 + rangePct / 100) / Math.log(1.0001)) / 60) * 60);
  const amount0Desired = bossIsToken0 ? bossDesired : usdtDesired;
  const amount1Desired = bossIsToken0 ? usdtDesired : bossDesired;
  const params = {
    token0, token1, fee: FEE,
    tickLower: Math.floor((center - delta) / 60) * 60,
    tickUpper: Math.ceil((center + delta) / 60) * 60,
    amount0Desired, amount1Desired,
    amount0Min: (amount0Desired * 99n) / 100n,
    amount1Min: (amount1Desired * 99n) / 100n,
    recipient: me,
    deadline: BigInt(Math.floor(Date.now() / 1000) + 1200),
  };
  await npm.mint.staticCall(params);
  const tx = await npm.mint(params, await legacy());
  const receipt = await tx.wait();
  console.log("LP minted in tx:", receipt.hash);
  console.log("Position Manager:", NPM, "Pool:", await factory.getPool(token0, token1, FEE));
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
