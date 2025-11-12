import { expect } from "chai";
import hre from "hardhat";
import { Contract, Signer } from "ethers";

// @ts-ignore
const { ethers, network } = hre;

describe("DepositExpiresAt", function () {
  let amz: Contract;
  let vip: Contract;
  let usdt: Contract;
  let owner: Signer;
  let user1: Signer;
  let user2: Signer;
  let treasury: Signer;

  const DAY = 60; // 1 minute in test environment
  const REWARD_PERIOD = 10 * DAY;
  const MAX_PAYOUTS = 4;
  const CYCLE_DURATION = REWARD_PERIOD * MAX_PAYOUTS; // 40 days

  beforeEach(async function () {
    [owner, user1, user2, treasury] = await ethers.getSigners();

    // Deploy mock USDT (18 decimals to match AMZToken default)
    const USDTMock = await ethers.getContractFactory("USDTMock");
    usdt = await USDTMock.deploy("Tether USD", "USDT", 18);
    await usdt.waitForDeployment();

    // Deploy AMZToken
    const AMZToken = await ethers.getContractFactory("AMZToken");
    amz = await AMZToken.deploy(await usdt.getAddress(), await treasury.getAddress());

    // Deploy VIPModule
    const VIPModule = await ethers.getContractFactory("VIPModule");
    vip = await VIPModule.deploy(await amz.getAddress());

    // Set VIP module
    await amz.setVipModule(await vip.getAddress());

    // Mint USDT to users
    await usdt.mint(await user1.getAddress(), ethers.parseEther("100000"));
    await usdt.mint(await user2.getAddress(), ethers.parseEther("100000"));

    // Approve AMZ to spend USDT
    await usdt.connect(user1).approve(await amz.getAddress(), ethers.MaxUint256);
    await usdt.connect(user2).approve(await amz.getAddress(), ethers.MaxUint256);
  });

  describe("Normal Deposit", function () {
    it("should set depositExpiresAt to 40 days from deposit time for normal deposit", async function () {
      const depositAmount = 10_000; // $100 in cents

      // Get timestamp before deposit
      const blockBefore = await ethers.provider.getBlock("latest");
      const timestampBefore = blockBefore!.timestamp;

      // Make deposit
      await amz.connect(user1).deposit(depositAmount, await treasury.getAddress());

      // Get timestamp after deposit
      const blockAfter = await ethers.provider.getBlock("latest");
      const timestampAfter = blockAfter!.timestamp;

      // Check depositExpiresAt
      const isExpired = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpired).to.be.false;

      // Fast forward to just before expiry (39.9 days)
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION - DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredBefore = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredBefore).to.be.false;

      // Fast forward past expiry (40+ days)
      await ethers.provider.send("evm_increaseTime", [2 * DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAfter = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAfter).to.be.true;
    });
  });

  describe("Early Deposit - Base", function () {
    it("should set depositExpiresAt to current cycle end + 40 days for early base deposit", async function () {
      const depositAmount = 10_000; // $100

      // Initial deposit
      await amz.connect(user1).deposit(depositAmount, await treasury.getAddress());

      // Fast forward to day 30 (3rd claim time = 30 days)
      await ethers.provider.send("evm_increaseTime", [REWARD_PERIOD * 3]);
      await ethers.provider.send("evm_mine", []);

      // Make early deposit
      await amz.connect(user1).deposit(depositAmount, await treasury.getAddress());

      // User should not be expired yet (we're at day 30, expiry should be at day 80)
      const isExpiredAt30 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt30).to.be.false;

      // Fast forward to day 40 (end of first cycle)
      await ethers.provider.send("evm_increaseTime", [REWARD_PERIOD]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt40 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt40).to.be.false;

      // Fast forward to day 79 (just before expiry)
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION - DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt79 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt79).to.be.false;

      // Fast forward to day 81 (past expiry at day 80)
      await ethers.provider.send("evm_increaseTime", [2 * DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt81 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt81).to.be.true;
    });
  });

  describe("Early Deposit - Phase (Half)", function () {
    it("should set depositExpiresAt correctly for early half deposit", async function () {
      const baseAmount = 10_000; // $100
      const halfAmount = 5_000;  // $50

      // Initial base deposit
      await amz.connect(user1).deposit(baseAmount, await treasury.getAddress());

      // Fast forward to day 30 (can make early deposit)
      await ethers.provider.send("evm_increaseTime", [REWARD_PERIOD * 3]);
      await ethers.provider.send("evm_mine", []);

      // Make early half deposit
      await amz.connect(user1).deposit(halfAmount, await treasury.getAddress());

      // Check that user is not expired at day 30
      const isExpiredAt30 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt30).to.be.false;

      // Fast forward to day 79 (just before expiry at day 80)
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION - DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt79 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt79).to.be.false;

      // Fast forward past expiry
      await ethers.provider.send("evm_increaseTime", [2 * DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAfter = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAfter).to.be.true;
    });
  });

  describe("Phase Activation", function () {
    it("should update depositExpiresAt when phase is activated immediately", async function () {
      const baseAmount = 10_000; // $100
      const halfAmount = 5_000;  // $50

      // Initial base deposit
      await amz.connect(user1).deposit(baseAmount, await treasury.getAddress());

      // Fast forward to day 40 (complete first cycle)
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION]);
      await ethers.provider.send("evm_mine", []);

      // Make half deposit (should activate immediately)
      await amz.connect(user1).deposit(halfAmount, await treasury.getAddress());

      // depositExpiresAt should now be set to current time + 40 days
      const isExpiredNow = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredNow).to.be.false;

      // Fast forward to day 79 (just before new expiry)
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION - DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredBefore = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredBefore).to.be.false;

      // Fast forward past expiry
      await ethers.provider.send("evm_increaseTime", [2 * DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAfter = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAfter).to.be.true;
    });

    it("should update depositExpiresAt when early deposit phase is activated", async function () {
      const baseAmount = 10_000; // $100
      const halfAmount = 5_000;  // $50

      // Initial base deposit
      await amz.connect(user1).deposit(baseAmount, await treasury.getAddress());

      // Fast forward to day 30 and make early half deposit
      await ethers.provider.send("evm_increaseTime", [REWARD_PERIOD * 3]);
      await ethers.provider.send("evm_mine", []);
      await amz.connect(user1).deposit(halfAmount, await treasury.getAddress());

      // Fast forward to day 40 (when early deposit activates)
      await ethers.provider.send("evm_increaseTime", [REWARD_PERIOD]);
      await ethers.provider.send("evm_mine", []);

      // Trigger activation by claiming
      await amz.connect(user1).claimAll();

      // depositExpiresAt should be at day 80 (day 40 + 40 days)
      const isExpiredAt40 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt40).to.be.false;

      // Fast forward to day 79
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION - DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt79 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt79).to.be.false;

      // Fast forward to day 81
      await ethers.provider.send("evm_increaseTime", [2 * DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt81 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt81).to.be.true;
    });
  });

  describe("Multiple Phases", function () {
    it("should correctly track depositExpiresAt through base -> half -> quarter cycle", async function () {
      const baseAmount = 10_000;    // $100
      const halfAmount = 5_000;     // $50
      const quarterAmount = 2_500;  // $25

      // Initial base deposit at day 0
      await amz.connect(user1).deposit(baseAmount, await treasury.getAddress());

      // Fast forward to day 30, make early half deposit
      await ethers.provider.send("evm_increaseTime", [REWARD_PERIOD * 3]);
      await ethers.provider.send("evm_mine", []);
      await amz.connect(user1).deposit(halfAmount, await treasury.getAddress());

      // depositExpiresAt should be at day 80 (40 + 40)
      const isExpiredAt30 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt30).to.be.false;

      // Fast forward to day 70, make early quarter deposit
      await ethers.provider.send("evm_increaseTime", [REWARD_PERIOD * 4]);
      await ethers.provider.send("evm_mine", []);
      await amz.connect(user1).deposit(quarterAmount, await treasury.getAddress());

      // depositExpiresAt should now be at day 120 (80 + 40)
      const isExpiredAt70 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt70).to.be.false;

      // Fast forward to day 119
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION + REWARD_PERIOD - DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt119 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt119).to.be.false;

      // Fast forward to day 121
      await ethers.provider.send("evm_increaseTime", [2 * DAY]);
      await ethers.provider.send("evm_mine", []);

      const isExpiredAt121 = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredAt121).to.be.true;
    });
  });

  describe("_isExpired function", function () {
    it("should return correct expiration status based on depositExpiresAt", async function () {
      const depositAmount = 10_000;

      // Make deposit
      await amz.connect(user1).deposit(depositAmount, await treasury.getAddress());

      // Should not be expired initially
      const isExpiredInitial = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredInitial).to.be.false;

      // Fast forward past expiry
      await ethers.provider.send("evm_increaseTime", [CYCLE_DURATION + DAY]);
      await ethers.provider.send("evm_mine", []);

      // Should be expired now
      const isExpiredFinal = await amz.claimsBlocked(await user1.getAddress(), 0);
      expect(isExpiredFinal).to.be.true;

      // Verify _isExpired is used in claimReferral
      // This should fail because user is expired
      await expect(
        amz.connect(user1).claimReferral()
      ).to.be.revertedWith("deposit expired");
    });
  });
});