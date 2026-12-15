// Download the proprietary Durian Entropy SDK locally for mainnet compilation only.
// The folder is gitignored: never publish these files in the submission repo.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const curl = process.platform === "win32" ? "curl.exe" : "curl";
const base = "https://entropy.durianfun.xyz/sdk";
const dir = path.join(root, "contracts", "entropy");
fs.mkdirSync(path.join(dir, "examples"), { recursive: true });

const core = [
  "EntropyConsumerV21.sol",
  "IEntropyConsumer.sol",
  "DurianEntropyV21.sol",
  "EntropyLib.sol",
  "durian-entropy.js",
];
const examples = ["CoinFlipHouseV21.sol", "RandomTierNFTV21.sol", "RouletteConsumerV21.sol"];

for (const f of core) execFileSync(curl, ["-fsSL", `${base}/${f}`, "-o", path.join(dir, f)], { stdio: "inherit" });
for (const f of examples) execFileSync(curl, ["-fsSL", `${base}/examples/${f}`, "-o", path.join(dir, "examples", f)], { stdio: "inherit" });
console.log("Durian SDK downloaded to contracts/entropy (gitignored).");
