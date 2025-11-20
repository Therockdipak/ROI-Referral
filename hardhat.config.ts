// Load environment variables from .env
require("dotenv").config();

require("@nomicfoundation/hardhat-toolbox-viem");
require("@nomicfoundation/hardhat-viem");
require("@nomicfoundation/hardhat-chai-matchers");
require("@nomicfoundation/hardhat-ethers");
require("@nomicfoundation/hardhat-ignition");
require("hardhat-abi-exporter");
require("@typechain/hardhat");

const { vars } = require("hardhat/config");

// Access private key from .env
const PRIVATE_KEY = process.env.PRGS_PRIVATE_KEY;

module.exports = {
  solidity: {
    version: "0.8.28",
    settings: {
      optimizer: {
        runs: 4000,
        enabled: true,
      },
      viaIR: true,
    },
  },

  allowUnlimitedContractSize: true,

  etherscan: {
    apiKey: {
      bsc: "FJNBPNAMI7MPZ8NJXY3ITUP5DYFRF9QSN1",
    },
  },

  gasReporter: {
    currency: "USD",
    L1: "binance",
  },

  abiExporter: [
    {
      path: "./abi",
      runOnCompile: true,
      pretty: false,
      clear: true,
    },
  ],

  typechain: {
    outDir: "./typechain",
  },

  networks: {
    hardhat: {
      accounts: { count: 60 },
    },
    anvil: {
      chainId: 31337,
      url: "http://127.0.0.1:8545/",
    },
    localhost: {
      chainId: 31337,
      url: "http://localhost:8545",
      accounts: [
        "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
      ],
    },
    chaple: {
      url: "https://data-seed-prebsc-1-s1.bnbchain.org:8545/",
      chainId: 97,
      accounts: [PRIVATE_KEY],
      gasPrice: 1000000000,
    },
    bsc: {
      url: "https://bsc-dataseed.bnbchain.org",
      chainId: 56,
      accounts: [PRIVATE_KEY],
    },
  },
};
