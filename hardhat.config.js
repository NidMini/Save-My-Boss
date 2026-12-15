const path = require("path");
// Vite reads .env.local; make Hardhat use the SAME file, then fall back to .env.
require("dotenv").config({ path: path.resolve(__dirname, ".env.local") });
require("dotenv").config();
require("@nomicfoundation/hardhat-toolbox");

const accounts = process.env.DEPLOYER_KEY ? [process.env.DEPLOYER_KEY] : [];

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "istanbul" },
  },
  networks: {
    hardhat: { hardfork: "istanbul" },
    kubTestnet: {
      url: "https://rpc-testnet.bitkubchain.io",
      chainId: 25925,
      accounts,
    },
    kubMainnet: {
      url: "https://rpc.bitkubchain.io",
      chainId: 96,
      accounts,
    },
  },
  etherscan: {
    apiKey: { kubTestnet: "no-api-key", kubMainnet: "no-api-key" },
    customChains: [
      {
        network: "kubTestnet",
        chainId: 25925,
        urls: { apiURL: "https://testnet.kubscan.com/api", browserURL: "https://testnet.kubscan.com" },
      },
      {
        network: "kubMainnet",
        chainId: 96,
        urls: { apiURL: "https://www.kubscan.com/api", browserURL: "https://www.kubscan.com" },
      },
    ],
  },
};
