import { expect } from "chai";
import { ethers } from "hardhat";
import { AMZToken, USDTMock, VIPModule } from "../typechain";
import { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";

describe("Claim Limit Bug Fix Test", function () {
  let token: AMZToken;
  let usdt: USDTMock;
  let vipModule: VIPModule;
  let treasury: SignerWithAddress;
  let user: SignerWithAddress;

  const PLAN_100 = 10_000n; // $100 in cents
  const PLAN_50 = 5_000n;   // $50 (half)
  const PLAN_25 = 2_500n;   // $25 (quarter)

  beforeEach(async () => {
    [treasury, user] = await ethers.getSigners();

    // Deploy USDT mock
    const USDTFactory = await ethers.getContractFactory("USDTMock");
    usdt = await USDTFactory.deploy();

    // Deploy AMZToken
    const AMZFactory = await ethers.getContractFactory("AMZToken");
    token = await AMZFactory.deploy(
      await usdt.getAddress(),
      treasury.address
    );

    // Deploy VIPModule
    const VIPFactory = await ethers.getContractFactory("VIPModule");
    vipModule = await VIPFactory.deploy(await token.getAddress());

    // Link VIP module
    await token.setVipModule(await vipModule.getAddress());

    // Mint USDT to user
    await usdt.mint(user.address, ethers.parseEther("10000"));
    await usdt.connect(user).approve(await token.getAddress(), ethers.parseEther("10000"));
  });

  it("Should limit claims to max 4 per cycle (not exceed due to commented break)", async function () {
    // Make base deposit
    await token.connect(user).deposit(PLAN_100, treasury.address);

    // Get user data
    let userData = await token.getUser(user.address);
    console.log("After base deposit:");
    console.log("  Base claims made:", userData.baseTranche.totalClaimsMade);
    console.log("  Base claims taken:", userData.baseTranche.totalClaimsTaken);
    console.log("  Base claims available:", userData.baseTranche.totalClaimsAvailable);

    expect(userData.baseTranche.totalClaimsAvailable).to.equal(4n);

    // Advance time by 1 claim period (10 minutes in test, which is DAY * 10)
    await ethers.provider.send("evm_increaseTime", [600]);
    await ethers.provider.send("evm_mine", []);

    // Claim once
    await token.connect(user).claimAll();
    userData = await token.getUser(user.address);
    console.log("\nAfter 1st claim:");
    console.log("  Base claims made:", userData.baseTranche.totalClaimsMade);
    console.log("  Base claims taken:", userData.baseTranche.totalClaimsTaken);
    expect(userData.baseTranche.totalClaimsMade).to.equal(1n);
    expect(userData.baseTranche.totalClaimsTaken).to.equal(1n);

    // Advance and claim again
    await ethers.provider.send("evm_increaseTime", [600]);
    await ethers.provider.send("evm_mine", []);
    await token.connect(user).claimAll();
    userData = await token.getUser(user.address);
    console.log("\nAfter 2nd claim:");
    console.log("  Base claims made:", userData.baseTranche.totalClaimsMade);
    console.log("  Base claims taken:", userData.baseTranche.totalClaimsTaken);
    expect(userData.baseTranche.totalClaimsMade).to.equal(2n);
    expect(userData.baseTranche.totalClaimsTaken).to.equal(2n);

    // Advance and claim again
    await ethers.provider.send("evm_increaseTime", [600]);
    await ethers.provider.send("evm_mine", []);
    await token.connect(user).claimAll();
    userData = await token.getUser(user.address);
    console.log("\nAfter 3rd claim:");
    console.log("  Base claims made:", userData.baseTranche.totalClaimsMade);
    console.log("  Base claims taken:", userData.baseTranche.totalClaimsTaken);
    expect(userData.baseTranche.totalClaimsMade).to.equal(3n);
    expect(userData.baseTranche.totalClaimsTaken).to.equal(3n);

    // Advance and claim the 4th time
    await ethers.provider.send("evm_increaseTime", [600]);
    await ethers.provider.send("evm_mine", []);
    await token.connect(user).claimAll();
    userData = await token.getUser(user.address);
    console.log("\nAfter 4th claim:");
    console.log("  Base claims made:", userData.baseTranche.totalClaimsMade);
    console.log("  Base claims taken:", userData.baseTranche.totalClaimsTaken);
    expect(userData.baseTranche.totalClaimsMade).to.equal(4n);
    expect(userData.baseTranche.totalClaimsTaken).to.equal(4n);

    // Try to claim a 5th time (should fail or return 0)
    await ethers.provider.send("evm_increaseTime", [600]);
    await ethers.provider.send("evm_mine", []);

    // Should revert with "nothing due"
    await expect(
      token.connect(user).claimAll()
    ).to.be.revertedWith("nothing due");

    console.log("\n✅ PASS: Cannot claim more than 4 times per cycle");
  });

  it("Should enforce max 12 claims across all 3 cycles", async function () {
    // Deposit base
    await token.connect(user).deposit(PLAN_100, treasury.address);

    // Claim 4 times from base (cycle 1)
    for (let i = 0; i < 4; i++) {
      await ethers.provider.send("evm_increaseTime", [600]);
      await ethers.provider.send("evm_mine", []);
      await token.connect(user).claimAll();
    }

    let userData = await token.getUser(user.address);
    console.log("\nAfter base cycle 1 (4 claims):");
    console.log("  Base totalClaimsTaken:", userData.baseTranche.totalClaimsTaken);
    expect(userData.baseTranche.totalClaimsTaken).to.equal(4n);

    // Deposit half to add +4 claims to base
    await token.connect(user).deposit(PLAN_50, treasury.address);
    userData = await token.getUser(user.address);
    console.log("\nAfter half deposit:");
    console.log("  Base totalClaimsAvailable:", userData.baseTranche.totalClaimsAvailable);
    expect(userData.baseTranche.totalClaimsAvailable).to.equal(8n);

    // Claim 4 more times from base (cycle 2)
    for (let i = 0; i < 4; i++) {
      await ethers.provider.send("evm_increaseTime", [600]);
      await ethers.provider.send("evm_mine", []);
      await token.connect(user).claimAll();
    }

    userData = await token.getUser(user.address);
    console.log("\nAfter base cycle 2 (8 total claims):");
    console.log("  Base totalClaimsTaken:", userData.baseTranche.totalClaimsTaken);
    expect(userData.baseTranche.totalClaimsTaken).to.equal(8n);

    // Deposit quarter to add +4 claims to base (should cap at 12)
    await token.connect(user).deposit(PLAN_25, treasury.address);
    userData = await token.getUser(user.address);
    console.log("\nAfter quarter deposit:");
    console.log("  Base totalClaimsAvailable:", userData.baseTranche.totalClaimsAvailable);
    expect(userData.baseTranche.totalClaimsAvailable).to.equal(12n); // Capped at 12

    // Claim 4 more times from base (cycle 3)
    for (let i = 0; i < 4; i++) {
      await ethers.provider.send("evm_increaseTime", [600]);
      await ethers.provider.send("evm_mine", []);
      await token.connect(user).claimAll();
    }

    userData = await token.getUser(user.address);
    console.log("\nAfter base cycle 3 (12 total claims):");
    console.log("  Base totalClaimsTaken:", userData.baseTranche.totalClaimsTaken);
    expect(userData.baseTranche.totalClaimsTaken).to.equal(12n);

    // Try to claim again (should fail)
    await ethers.provider.send("evm_increaseTime", [600]);
    await ethers.provider.send("evm_mine", []);

    await expect(
      token.connect(user).claimAll()
    ).to.be.revertedWith("nothing due");

    console.log("\n✅ PASS: Cannot exceed 12 total claims per phase");
  });
});