import { expect } from "chai";
import hre from "hardhat";
import { Contract, Signer } from "ethers";

// @ts-ignore
const { ethers } = hre;

describe("Treasury", function () {
  let treasury: Contract, mockToken: Contract;
  let owner: Signer, beneficiary1: Signer, beneficiary2: Signer, beneficiary3: Signer, anyone: Signer;

  beforeEach(async function () {
    [owner, beneficiary1, beneficiary2, beneficiary3, anyone] = await ethers.getSigners();

    // Deploy a simple mock ERC20 token for testing
    // We'll use USDTMock from the existing codebase
    const MockTokenFactory = await ethers.getContractFactory("USDTMock");
    mockToken = await MockTokenFactory.deploy("Mock Token", "MOCK", 18);

    // Deploy Treasury
    const TreasuryFactory = await ethers.getContractFactory("Treasury");
    treasury = await TreasuryFactory.deploy(await owner.getAddress());
  });

  describe("Deployment", function () {
    it("Should set the right owner", async function () {
      expect(await treasury.owner()).to.equal(await owner.getAddress());
    });

    it("Should start with no beneficiaries", async function () {
      expect(await treasury.getBeneficiaryCount()).to.equal(0);
    });
  });

  describe("Adding Beneficiaries", function () {
    it("Should allow owner to add beneficiaries", async function () {
      // Add beneficiaries: 40%, 20%, 40% (total 100%)
      await expect(treasury.addBeneficiary(await beneficiary1.getAddress(), 4000))
        .to.emit(treasury, "BeneficiaryAdded")
        .withArgs(await beneficiary1.getAddress(), 4000);

      await expect(treasury.addBeneficiary(await beneficiary2.getAddress(), 2000))
        .to.emit(treasury, "BeneficiaryAdded")
        .withArgs(await beneficiary2.getAddress(), 2000);

      await expect(treasury.addBeneficiary(await beneficiary3.getAddress(), 4000))
        .to.emit(treasury, "BeneficiaryAdded")
        .withArgs(await beneficiary3.getAddress(), 4000);

      expect(await treasury.getBeneficiaryCount()).to.equal(3);
    });

    it("Should update beneficiary if already exists", async function () {
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 10000);

      // Update the same beneficiary
      await expect(treasury.addBeneficiary(await beneficiary1.getAddress(), 5000))
        .to.emit(treasury, "BeneficiaryUpdated")
        .withArgs(await beneficiary1.getAddress(), 5000);

      expect(await treasury.getBeneficiaryCount()).to.equal(1);

      const beneficiaries = await treasury.getBeneficiaries();
      expect(beneficiaries[0].percentage).to.equal(5000);
    });

    it("Should revert if non-owner tries to add beneficiary", async function () {
      await expect(
        treasury.connect(anyone).addBeneficiary(await beneficiary1.getAddress(), 4000)
      ).to.be.revertedWithCustomError(treasury, "OwnableUnauthorizedAccount");
    });

    it("Should revert if percentage is zero", async function () {
      await expect(
        treasury.addBeneficiary(await beneficiary1.getAddress(), 0)
      ).to.be.revertedWithCustomError(treasury, "InvalidPercentage");
    });

    it("Should revert if percentage exceeds 10000", async function () {
      await expect(
        treasury.addBeneficiary(await beneficiary1.getAddress(), 10001)
      ).to.be.revertedWithCustomError(treasury, "InvalidPercentage");
    });

    it("Should revert if wallet is zero address", async function () {
      await expect(
        treasury.addBeneficiary(ethers.ZeroAddress, 10000)
      ).to.be.revertedWithCustomError(treasury, "InvalidPercentage");
    });
  });

  describe("Removing Beneficiaries", function () {
    it("Should allow owner to remove beneficiaries", async function () {
      // Add 3 beneficiaries
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 4000);
      await treasury.addBeneficiary(await beneficiary2.getAddress(), 2000);
      await treasury.addBeneficiary(await beneficiary3.getAddress(), 4000);

      // Remove middle one
      await expect(treasury.removeBeneficiary(await beneficiary2.getAddress()))
        .to.emit(treasury, "BeneficiaryRemoved")
        .withArgs(await beneficiary2.getAddress());

      expect(await treasury.getBeneficiaryCount()).to.equal(2);
    });

    it("Should revert if trying to remove non-existent beneficiary", async function () {
      await expect(
        treasury.removeBeneficiary(await beneficiary1.getAddress())
      ).to.be.revertedWithCustomError(treasury, "BeneficiaryNotFound");
    });

    it("Should revert if non-owner tries to remove beneficiary", async function () {
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 10000);

      await expect(
        treasury.connect(anyone).removeBeneficiary(await beneficiary1.getAddress())
      ).to.be.revertedWithCustomError(treasury, "OwnableUnauthorizedAccount");
    });
  });

  describe("Token Distribution", function () {
    it("Should distribute tokens according to splits", async function () {
      // Setup beneficiaries: 40%, 20%, 40%
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 4000);
      await treasury.addBeneficiary(await beneficiary2.getAddress(), 2000);
      await treasury.addBeneficiary(await beneficiary3.getAddress(), 4000);

      // Send 10,000 tokens to treasury
      const amountToDistribute = ethers.parseEther("10000");
      await mockToken.transfer(await treasury.getAddress(), amountToDistribute);

      // Anyone can trigger distribution
      await expect(treasury.connect(anyone).distribute(await mockToken.getAddress()))
        .to.emit(treasury, "TokensDistributed");

      // Check balances
      const beneficiary1Balance = await mockToken.balanceOf(await beneficiary1.getAddress());
      const beneficiary2Balance = await mockToken.balanceOf(await beneficiary2.getAddress());
      const beneficiary3Balance = await mockToken.balanceOf(await beneficiary3.getAddress());

      expect(beneficiary1Balance).to.equal(ethers.parseEther("4000")); // 40%
      expect(beneficiary2Balance).to.equal(ethers.parseEther("2000")); // 20%
      expect(beneficiary3Balance).to.equal(ethers.parseEther("4000")); // 40%
    });

    it("Should handle small amounts with rounding", async function () {
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 4000);
      await treasury.addBeneficiary(await beneficiary2.getAddress(), 2000);
      await treasury.addBeneficiary(await beneficiary3.getAddress(), 4000);

      // Send small amount
      const amountToDistribute = 1000n;
      await mockToken.transfer(await treasury.getAddress(), amountToDistribute);

      await treasury.distribute(await mockToken.getAddress());

      const beneficiary1Balance = await mockToken.balanceOf(await beneficiary1.getAddress());
      const beneficiary2Balance = await mockToken.balanceOf(await beneficiary2.getAddress());
      const beneficiary3Balance = await mockToken.balanceOf(await beneficiary3.getAddress());

      expect(beneficiary1Balance).to.equal(400n); // 40%
      expect(beneficiary2Balance).to.equal(200n); // 20%
      expect(beneficiary3Balance).to.equal(400n); // 40%
    });

    it("Should revert if no balance to distribute", async function () {
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 10000);

      await expect(
        treasury.distribute(await mockToken.getAddress())
      ).to.be.revertedWithCustomError(treasury, "NoBalance");
    });

    it("Should allow multiple distributions", async function () {
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 4000);
      await treasury.addBeneficiary(await beneficiary2.getAddress(), 2000);
      await treasury.addBeneficiary(await beneficiary3.getAddress(), 4000);

      // First distribution
      await mockToken.transfer(await treasury.getAddress(), ethers.parseEther("1000"));
      await treasury.distribute(await mockToken.getAddress());

      // Second distribution
      await mockToken.transfer(await treasury.getAddress(), ethers.parseEther("500"));
      await treasury.distribute(await mockToken.getAddress());

      // Check total balances
      const beneficiary1Balance = await mockToken.balanceOf(await beneficiary1.getAddress());
      const beneficiary2Balance = await mockToken.balanceOf(await beneficiary2.getAddress());
      const beneficiary3Balance = await mockToken.balanceOf(await beneficiary3.getAddress());

      expect(beneficiary1Balance).to.equal(ethers.parseEther("600")); // 40% of 1500
      expect(beneficiary2Balance).to.equal(ethers.parseEther("300")); // 20% of 1500
      expect(beneficiary3Balance).to.equal(ethers.parseEther("600")); // 40% of 1500
    });
  });

  describe("Native Currency Distribution", function () {
    it("Should distribute native currency according to splits", async function () {
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 4000);
      await treasury.addBeneficiary(await beneficiary2.getAddress(), 2000);
      await treasury.addBeneficiary(await beneficiary3.getAddress(), 4000);

      // Send 10 ETH to treasury
      const amountToDistribute = ethers.parseEther("10");
      await anyone.sendTransaction({
        to: await treasury.getAddress(),
        value: amountToDistribute,
      });

      const ben1BalanceBefore = await ethers.provider.getBalance(await beneficiary1.getAddress());
      const ben2BalanceBefore = await ethers.provider.getBalance(await beneficiary2.getAddress());
      const ben3BalanceBefore = await ethers.provider.getBalance(await beneficiary3.getAddress());

      await treasury.connect(anyone).distributeNative();

      const ben1BalanceAfter = await ethers.provider.getBalance(await beneficiary1.getAddress());
      const ben2BalanceAfter = await ethers.provider.getBalance(await beneficiary2.getAddress());
      const ben3BalanceAfter = await ethers.provider.getBalance(await beneficiary3.getAddress());

      expect(ben1BalanceAfter - ben1BalanceBefore).to.equal(ethers.parseEther("4")); // 40%
      expect(ben2BalanceAfter - ben2BalanceBefore).to.equal(ethers.parseEther("2")); // 20%
      expect(ben3BalanceAfter - ben3BalanceBefore).to.equal(ethers.parseEther("4")); // 40%
    });

    it("Should revert if no native balance to distribute", async function () {
      await treasury.addBeneficiary(await beneficiary1.getAddress(), 10000);

      await expect(
        treasury.distributeNative()
      ).to.be.revertedWithCustomError(treasury, "NoBalance");
    });
  });

  describe("Real-world Setup (40%, 20%, 40%)", function () {
    it("Should setup and distribute with real addresses", async function () {
      // Setup the three beneficiaries as specified
      const address1 = "0x6f57F56E00385bCa151E2986A4a3465666551ac2";
      const address2 = "0x68A29BDeb47E2d6EfB75D27BF6DEbDBC55AEfe15";
      const address3 = "0xCDcd6dA283D82dbB2d439FF3539d52c3A2a87F0F";

      await treasury.addBeneficiary(address1, 4000); // 40%
      await treasury.addBeneficiary(address2, 2000); // 20%
      await treasury.addBeneficiary(address3, 4000); // 40%

      // Send tokens to treasury (USDTMock only mints 100k tokens)
      const amountToDistribute = ethers.parseEther("10000");
      await mockToken.transfer(await treasury.getAddress(), amountToDistribute);

      // Distribute
      await treasury.distribute(await mockToken.getAddress());

      // Verify distributions
      const balance1 = await mockToken.balanceOf(address1);
      const balance2 = await mockToken.balanceOf(address2);
      const balance3 = await mockToken.balanceOf(address3);

      expect(balance1).to.equal(ethers.parseEther("4000")); // 40%
      expect(balance2).to.equal(ethers.parseEther("2000")); // 20%
      expect(balance3).to.equal(ethers.parseEther("4000")); // 40%
    });
  });
});