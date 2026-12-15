const path = require("path");
// Keep in sync with hardhat.config.js: read .env.local first, then .env as fallback.
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env.local") });
require("dotenv").config();
const fs = require("fs");
const hre = require("hardhat");

const MAINNET_USDT = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";
const MAINNET_ENTROPY = "0xa32236611eC11980B1F15760eB3432f7e25EFdC8";

async function main() {
  const network = hre.network.name;
  const mainnet = network === "kubMainnet";
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deployer:", deployer.address, "network:", network, hre.network.config.chainId);

  let usdt = process.env.VITE_USDT_ADDRESS || (mainnet ? MAINNET_USDT : "");
  let mockUsdt = false;
  if (!usdt) {
    if (!mainnet && process.env.DEPLOY_MOCK_USDT !== "0") {
      // Convenience for testing the USDT flow before the LP token address is known.
      // Mimics the old Tether approve quirk so the reset-to-zero path is exercised.
      const Mock = await hre.ethers.getContractFactory("MockUSDT");
      const mock = await Mock.deploy();
      await mock.waitForDeployment();
      usdt = await mock.getAddress();
      mockUsdt = true;
      console.log("⚠️  VITE_USDT_ADDRESS missing: deployed MockUSDT at", usdt);
      console.log("   This is NOT your LP token. Set VITE_USDT_ADDRESS + DEPLOY_MOCK_USDT=0 for the real paired flow.");
    } else {
      throw new Error("Set VITE_USDT_ADDRESS for the testnet USDT you used for the LP");
    }
  }

  const Token = await hre.ethers.getContractFactory("BossToken");
  const token = await Token.deploy();
  await token.waitForDeployment();

  const Runner = await hre.ethers.getContractFactory("BossRunner");
  const runner = await Runner.deploy(await token.getAddress(), usdt);
  await runner.waitForDeployment();

  let crate;
  if (mainnet) {
    const Crate = await hre.ethers.getContractFactory("BossCrate");
    crate = await Crate.deploy(process.env.VITE_ENTROPY_ADDRESS || MAINNET_ENTROPY, await token.getAddress());
  } else {
    const Crate = await hre.ethers.getContractFactory("BossCrateTestnet");
    crate = await Crate.deploy(await token.getAddress());
  }
  await crate.waitForDeployment();

  await (await token.setMinter(await runner.getAddress(), true)).wait();
  await (await token.setMinter(await crate.getAddress(), true)).wait();

  // Seed $BOSS for the LP: without it the wallet has no $BOSS to pair with USDT.
  // INITIAL_BOSS_TO = the KUB Wallet address that will press "สร้าง pool + เพิ่ม LP" (default: deployer).
  const seedAmount = process.env.INITIAL_BOSS_MINT || "1000";
  const seedTo = process.env.INITIAL_BOSS_TO || deployer.address;
  if (Number(seedAmount) > 0) {
    await (await token.mint(seedTo, hre.ethers.parseUnits(seedAmount, 18))).wait();
    console.log(`Minted ${seedAmount} $BOSS to ${seedTo} for the LP`);
  }

  const out = {
    network,
    chainId: hre.network.config.chainId,
    boss: await token.getAddress(),
    runner: await runner.getAddress(),
    crate: await crate.getAddress(),
    usdt,
    mockUsdt,
    entropy: mainnet ? process.env.VITE_ENTROPY_ADDRESS || MAINNET_ENTROPY : null,
  };
  console.log(JSON.stringify(out, null, 2));

  const root = path.resolve(__dirname, "..");
  fs.writeFileSync(path.join(root, "deployed.json"), JSON.stringify(out, null, 2) + "\n");

  // Keep .env.local addresses in sync without printing secrets.
  const envPath = path.join(root, ".env.local");
  let env = fs.existsSync(envPath) ? fs.readFileSync(envPath, "utf8") : "VITE_NETWORK=testnet\n";
  for (const [key, value] of [
    ["VITE_NETWORK", mainnet ? "mainnet" : "testnet"],
    ["VITE_BOSS_ADDRESS", out.boss],
    ["VITE_RUNNER_ADDRESS", out.runner],
    ["VITE_CRATE_ADDRESS", out.crate],
    ["VITE_USDT_ADDRESS", out.usdt],
  ]) {
    const re = new RegExp(`^${key}=.*$`, "m");
    env = re.test(env) ? env.replace(re, `${key}=${value}`) : `${env.trimEnd()}\n${key}=${value}\n`;
  }
  fs.writeFileSync(envPath, env);
  console.log("Wrote deployed.json and updated .env.local");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
