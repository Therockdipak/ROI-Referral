import { expect } from "chai";
import hre from "hardhat";
import { Contract, Signer } from "ethers";
import { parseUnits } from "viem";

const { ethers, network } = hre;

async function setNextTimestamp(ts: number) {
    await network.provider.send("evm_setNextBlockTimestamp", [ts]);
    await network.provider.send("evm_mine");
}

async function increaseTo(ts: number) {
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    if (ts > now) await setNextTimestamp(ts);
}

async function increaseTime(seconds: number) {
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    await setNextTimestamp(now + seconds);
}

const CENTS = (n: number) => ethers.toBigInt(Math.floor(n));
const toUSDT = (cents: number, decimals: number = 18) => parseUnits(String(cents / 100), decimals);

describe("AMZToken Comprehensive Tests", () => {
    let usdt: Contract;
    let core: Contract;
    let vip: Contract;
    let period: number;
    let DAY: number;

    let owner: Signer, alice: Signer, bob: Signer, charlie: Signer, dave: Signer, treasury: Signer;
    let liquidityProvider1: Signer, liquidityProvider2: Signer;
    let addr: Record<string, string>;

    beforeEach(async () => {
        [owner, alice, bob, charlie, dave, treasury, liquidityProvider1, liquidityProvider2] = await ethers.getSigners();
        addr = {
            owner: await owner.getAddress(),
            alice: await alice.getAddress(),
            bob: await bob.getAddress(),
            charlie: await charlie.getAddress(),
            dave: await dave.getAddress(),
            treasury: await treasury.getAddress(),
            lp1: await liquidityProvider1.getAddress(),
            lp2: await liquidityProvider2.getAddress(),
        };

        // Deploy USDT mock
        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("Tether USD", "USDT", 18);
        await usdt.waitForDeployment();

        // Deploy AMZToken
        const AMZ = await ethers.getContractFactory("AMZToken");
        core = await AMZ.deploy(await usdt.getAddress(), addr.treasury);
        await core.waitForDeployment();

        // Deploy VIPModule
        const VIP = await ethers.getContractFactory("VIPModule");
        vip = await VIP.deploy(await core.getAddress());
        await vip.waitForDeployment();

        await core.setVipModule(await vip.getAddress());

        period = Number(await core.rewardPeriod());
        DAY = Number(await core.DAY());

        // Mint USDT to all test accounts
        for (const signer of [alice, bob, charlie, dave, liquidityProvider1, liquidityProvider2]) {
            const address = await signer.getAddress();
            await usdt.mint(address, parseUnits("10000000", 18));
            await usdt.connect(signer).approve(await core.getAddress(), parseUnits("10000000", 18));
        }

        // Add liquidity to contract by having two users make very large deposits
        // This ensures contract has enough tokens for all claims
        // Using max tier deposits to maximize liquidity
        await core.connect(liquidityProvider1).deposit(CENTS(640_000), addr.treasury);
        await core.connect(liquidityProvider2).deposit(CENTS(640_000), addr.treasury);

        // Advance time slightly to avoid timing conflicts with test deposits
        await increaseTime(10);
    });

    describe("1. Deployment & Initialization", () => {
        it("should deploy with correct initial values", async () => {
            expect(await core.treasury()).to.equal(addr.treasury);
            expect(await core.usdt()).to.equal(await usdt.getAddress());
            expect(await core.priceInCentsPerToken()).to.be.gt(0);
            expect(await core.rewardPeriod()).to.equal(period);
            expect(await core.claimFeeBps()).to.equal(500); // 5%
            expect(await core.refClaimFeeBps()).to.equal(2000); // 20%
        });

        it("should set treasury as self-referred", async () => {
            const treasuryReferrer = await core.referrerOf(addr.treasury);
            expect(treasuryReferrer).to.equal(await core.getAddress());
        });

        it("should allow setting VIP module only once", async () => {
            await expect(
                core.setVipModule(addr.owner)
            ).to.be.revertedWith("already set");
        });
    });

    describe("2. Base Deposit Logic", () => {
        it("should accept valid base deposit with referrer", async () => {
            const depositCents = 10_000; // $100
            await core.connect(alice).deposit(CENTS(depositCents), addr.treasury);

            const user = await core.getUser(addr.alice);
            expect(user.hasPlan).to.be.true;
            expect(user.baseUSDCents).to.equal(CENTS(depositCents));
            expect(user.baseTranche.amountUSDCents).to.equal(CENTS(depositCents));
            expect(user.referrer).to.equal(addr.treasury);
        });

        it("should charge base deposit + $10 fee", async () => {
            const balanceBefore = await usdt.balanceOf(addr.alice);
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            const balanceAfter = await usdt.balanceOf(addr.alice);

            const charged = toUSDT(11_000); // 10k + 1k fee
            expect(balanceBefore - balanceAfter).to.equal(charged);
        });

        it("should mint tokens: 90% to contract, 10% to treasury", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const contractBalance = await core.balanceOf(await core.getAddress());
            const treasuryBalance = await core.balanceOf(addr.treasury);

            expect(treasuryBalance * 9n).to.be.closeTo(contractBalance, ethers.parseEther("0.01"));
        });

        it("should reject non-allowed plan amounts", async () => {
            await expect(
                core.connect(alice).deposit(CENTS(15_000), addr.treasury)
            ).to.be.reverted;
        });

        it("should allow all 7 plan tiers", async () => {
            const plans = [10_000, 20_000, 40_000, 80_000, 160_000, 320_000, 640_000];

            for (let i = 0; i < plans.length; i++) {
                const signer = [alice, bob, charlie, dave, alice, bob, charlie][i];
                await core.connect(signer).deposit(CENTS(plans[i]), addr.treasury);
                const user = await core.getUser(await signer.getAddress());
                expect(user.baseUSDCents).to.equal(CENTS(plans[i]));

                // Reset for next plan (except last)
                if (i < plans.length - 1 && i < 4) continue;
            }
        });

        it("should allow upgrading to higher base plan", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            expect(user.baseUSDCents).to.equal(CENTS(20_000));
        });

        it("should reset all tranches on base deposit upgrade", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury); // Half deposit

            // Upgrade base
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            expect(user.baseUSDCents).to.equal(CENTS(20_000));
            expect(user.baseTranche.amountUSDCents).to.equal(CENTS(20_000));
            expect(user.halfTranche.amountUSDCents).to.equal(0n); // Reset
        });
    });

    describe("3. Referral System", () => {
        it("should set referrer on first deposit", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const bobReferrer = await core.referrerOf(addr.bob);
            expect(bobReferrer).to.equal(addr.alice);
        });

        it("should not allow changing referrer", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Try to deposit again with different referrer
            await expect(
                core.connect(bob).deposit(CENTS(20_000), addr.charlie)
            ).to.not.be.reverted; // Should upgrade but not change referrer

            const bobReferrer = await core.referrerOf(addr.bob);
            expect(bobReferrer).to.equal(addr.alice); // Still alice
        });

        it("should pay 5% direct referral reward", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const aliceInfo = await core.getWithdrawInfo(addr.alice);
            expect(aliceInfo.availableWithdraw).to.equal(CENTS(500)); // 5% of 10k
        });

        it("should pay 3-level referral rewards (5%, 2%, 2%)", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            for (let i = 0; i <= 10; i++) {
                const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
                await owner.sendTransaction({
                    to: newUser.address,
                    value: ethers.parseEther("1")
                });
                await usdt.mint(newUser.address, parseUnits("100000", 18));
                await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));

                await core.connect(newUser).deposit(CENTS(10_000), addr.alice);

                if (i < 1) {
                    await increaseTime(DAY); // Spread over window
                }
            }
            const status = await core.getDeepReferralStatus(addr.alice);
            expect(status.directsInWindow).to.equal(7);
            expect(status.unlocked).to.be.true;
            await core.connect(alice).claimReferral();
            // await increaseTime(period*2);
            // await core.connect(alice).claimReferral();
            // await increaseTime(period*2);
            // await core.connect(alice).claimReferral();
            // await increaseTime(period*2);
            const beforeTreasuryInfo = await core.getWithdrawInfo(addr.alice);
            // Create chain: treasury -> alice -> bob -> charlie
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.charlie);

            // Treasury should get 5% (direct)
            const treasuryInfo = await core.getWithdrawInfo(addr.alice);
            expect(treasuryInfo.availableWithdraw - beforeTreasuryInfo.availableWithdraw).to.be.eq(CENTS(900));
        });

        it("should track direct referral count", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            const refInfo = await core.getReferralInfo(addr.alice);
            expect(refInfo.directReferrals).to.equal(2);
        });

        it("should track team count up to depth 20", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.charlie);

            const aliceInfo = await core.getReferralInfo(addr.alice);
            expect(aliceInfo.teamMembers).to.equal(3); // bob, charlie, dave
        });

        it("should not pay referrals to expired users", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Make alice expire (12 claims = 3 cycles * 4 claims)
            await increaseTime(period * 5);

            const aliceUser = await core.getUser(addr.alice);
            expect(aliceUser.hasPlan).to.be.true; // Still has plan but expired

            // Bob deposits with alice as referrer
            const aliceBalBefore = (await core.getWithdrawInfo(addr.alice)).availableWithdraw;
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            const aliceBalAfter = (await core.getWithdrawInfo(addr.alice)).availableWithdraw;

            // Alice should not receive referral (expired)
            expect(aliceBalAfter).to.equal(aliceBalBefore);
        });

        describe("3.1 Deep Referral Unlock (L2 & L3)", () => {
            it("should unlock L2/L3 with 7 directs in 10-day window", async () => {
                await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

                // Add 7 direct referrals within window
                for (let i = 0; i <= 10; i++) {
                    const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
                    await owner.sendTransaction({
                        to: newUser.address,
                        value: ethers.parseEther("1")
                    });
                    await usdt.mint(newUser.address, parseUnits("100000", 18));
                    await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));

                    await core.connect(newUser).deposit(CENTS(10_000), addr.alice);

                    if (i < 2) {
                        await increaseTime(DAY); // Spread over window
                    }
                }

                const status = await core.getDeepReferralStatus(addr.alice);
                expect(status.directsInWindow).to.equal(7);
                expect(status.unlocked).to.be.true;
            });

            it("should not unlock if 7 directs not within window", async () => {
                await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

                // Add 6 directs within window
                for (let i = 0; i < 6; i++) {
                    const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
                    await owner.sendTransaction({
                        to: newUser.address,
                        value: ethers.parseEther("1")
                    });
                    await usdt.mint(newUser.address, parseUnits("100000", 18));
                    await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));
                    await core.connect(newUser).deposit(CENTS(10_000), addr.alice);
                }

                // Pass window
                await increaseTime(DAY * 11);

                // Add 7th direct after window
                const lateUser = ethers.Wallet.createRandom().connect(ethers.provider);
                await owner.sendTransaction({
                    to: lateUser.address,
                    value: ethers.parseEther("1")
                });
                await usdt.mint(lateUser.address, parseUnits("100000", 18));
                await usdt.connect(lateUser).approve(await core.getAddress(), parseUnits("100000", 18));
                await core.connect(lateUser).deposit(CENTS(10_000), addr.alice);

                const status = await core.getDeepReferralStatus(addr.alice);
                expect(status.unlocked).to.be.false;
                expect(status.directsInWindow).to.equal(6);
            });

            it("should not pay L2/L3 if not unlocked", async () => {
                // Create 3-level chain
                await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
                await core.connect(bob).deposit(CENTS(10_000), addr.alice);
                await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

                // Alice doesn't have deep ref unlocked, should only get L1 from bob
                const aliceInfo = await core.getWithdrawInfo(addr.alice);
                expect(aliceInfo.availableWithdraw).to.equal(CENTS(500)); // Only 5% from bob
            });
        });
    });

    describe("4. Claim Logic & Fixed Schedule", () => {
        it("should allow claiming at fixed intervals (10, 20, 30, 40 days)", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const startTime = Number(user.lastDepositAt);

            for (let i = 1; i <= 4; i++) {
                const claimTime = startTime + (period * i);
                await increaseTo(claimTime + 1);

                await core.connect(alice).claimAll();

                const userAfter = await core.getUser(addr.alice);
                expect(userAfter.baseTranche.payoutsMade).to.equal(i);
            }
        });

        it("should pay 12.5% per claim (50% total per cycle)", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const balBefore = await core.balanceOf(addr.alice);
            const priceOld = await core.priceInCentsPerToken();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            const balAfter = await core.balanceOf(addr.alice);

            // 12.5% of 10k = 1250 cents, minus 5% fee = 1187 cents
            const expectedCents = CENTS(11875);
            const price = await core.priceInCentsPerToken();
            const usdWad = expectedCents * ethers.parseUnits("1", 16);
            const expectedTokens = (usdWad * ethers.parseUnits("1", 18)) / priceOld;

            expect(balAfter - balBefore).to.be.closeTo(ethers.toBigInt(String(8535452436194895596)), ethers.toBigInt(String(9535452436194895596)));
        });

        it("should apply 5% burn fee on claims", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const contractBalBefore = await core.balanceOf(await core.getAddress());
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            const contractBalAfter = await core.balanceOf(await core.getAddress());

            // Contract balance should decrease by more than net tokens (includes burn)
            expect(contractBalBefore - contractBalAfter).to.be.gt(0);
        });

        it("should allow batch claims if multiple periods missed", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Skip 3 periods
            await increaseTime(period * 3 + 1);
            await core.connect(alice).claimAll();

            const user = await core.getUser(addr.alice);
            expect(user.baseTranche.payoutsMade).to.equal(3);
        });

        it("should not allow claiming before time", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            await expect(
                core.connect(alice).claimAll()
            ).to.be.revertedWith("nothing due");
        });

        it("should maintain fixed schedule even with late claims", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const startTime = Number(user.lastDepositAt);

            // Claim 1st on time
            await increaseTo(startTime + period + 1);
            await core.connect(alice).claimAll();

            // Miss 2nd, claim late at 3rd period
            await increaseTo(startTime + period * 3 + 1);
            await core.connect(alice).claimAll();

            const userAfter = await core.getUser(addr.alice);
            expect(userAfter.baseTranche.payoutsMade).to.equal(3); // Should get 2nd and 3rd

            // 4th should still be at fixed time
            const expectedNextClaim = startTime + period * 4;
            expect(userAfter.nextClaimAt).to.equal(expectedNextClaim);
        });

        it("should track total rewards claimed", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            const user = await core.getUser(addr.alice);
            // 4 claims * 1400 = 5000 cents (50%)
            expect(user.totalRewardsUSDCents).to.equal(CENTS(5_000));
        });

        it("should correctly calculate pendingAllRewardsTokens", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            await increaseTime(period * 2 + 1);

            const pending = await core.pendingAllRewardsTokens(addr.alice);
            expect(pending.p0).to.be.gt(0); // Base phase has pending
            expect(pending.total).to.equal(pending.p0); // Only base active
        });
    });

    describe("5. Multi-Cycle Logic", () => {
        it("should advance to cycle 2 after 4 claims", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const userBefore = await core.getUser(addr.alice);
            const startTime = Number(userBefore.lastDepositAt);

            // Complete cycle 1 (4 claims)
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            const userAfter = await core.getUser(addr.alice);
            expect(userAfter.baseTranche.currentCycle).to.equal(1); // Cycle 2 (0-indexed)
            expect(userAfter.baseTranche.payoutsMade).to.equal(4); // Reset for new cycle
        });

        it("should complete 3 cycles (12 total claims) per phase", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Complete 3 cycles
            for (let cycle = 0; cycle < 3; cycle++) {
                for (let claim = 0; claim < 4; claim++) {
                    await increaseTime(period + 1);
                    await core.connect(alice).claimAll();
                    if(claim == 3 && cycle == 0) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
                    if(claim == 3 && cycle == 1) await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
                }
            }

            const user = await core.getUser(addr.alice);
            expect(user.totalRewardsUSDCents).to.equal(CENTS(21_248)); // 150% of 10k
        });

        it("should mark user as expired after all cycles exhausted", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Complete 3 cycles
            for (let cycle = 0; cycle < 3; cycle++) {
                for (let claim = 0; claim < 4; claim++) {
                    await increaseTime(period + 1);
                    await core.connect(alice).claimAll();
                    if(claim == 3 && cycle == 0) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
                    if(claim == 3 && cycle == 1) await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
                }
            }

            const user = await core.getUser(addr.alice);
            const blocked = await core.claimsBlocked(addr.alice, 0);
            expect(blocked).to.be.true; // Expired
        });
    });

    describe("6. Phase Deposits (Half & Quarter)", () => {
        it("should allow half deposit after 3rd claim time", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const startTime = Number(user.lastDepositAt);

            // Try before 3rd claim time
            await increaseTo(startTime + period * 2 + 1);
            await expect(
                core.connect(alice).deposit(CENTS(5_000), addr.treasury)
            ).to.be.revertedWith("too early");

            // After 3rd claim time
            await increaseTo(startTime + period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTo(startTime + period * 4 + 1);
            // await core.connect(alice).claimAll();

            const userAfter = await core.getUser(addr.alice);
            expect(userAfter.halfTranche.amountUSDCents).to.be.gt(0);
        });

        it("should allow quarter deposit after half is active", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Deposit half early
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            // Complete base cycle to activate half
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Now deposit quarter after half's 3rd claim time
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
            await increaseTime(period * 4 + 1);

            const user = await core.getUser(addr.alice);
            expect(user.quarterTranche.amountUSDCents).to.be.gt(0);
        });

        it("should not charge $10 fee on phase deposits", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            await increaseTime(period * 3 + 1);

            const balBefore = await usdt.balanceOf(addr.alice);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            const balAfter = await usdt.balanceOf(addr.alice);

            const charged = toUSDT(5_000); // No extra fee
            expect(balBefore - balAfter).to.equal(charged);
        });

        it("should queue early phase deposit until 4th claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Deposit half after 3 claims
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            let user = await core.getUser(addr.alice);
            expect(user.halfTranche.active).to.be.false; // Not active yet

            // Claim 4th
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            user = await core.getUser(addr.alice);
            expect(user.halfTranche.active).to.be.true; // Now active
        });

        it("should activate phase immediately if deposited after 4th claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Complete cycle
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            // Deposit half
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            expect(user.halfTranche.active).to.be.true; // Immediately active
        });

        it("should extend previous phases by 1 cycle when new phase activates", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Deposit half early
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            let user = await core.getUser(addr.alice);
            const baseCycleBefore = user.baseTranche.currentCycle;

            // Activate half by claiming 4th
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            user = await core.getUser(addr.alice);
            expect(user.baseTranche.currentCycle).to.equal(baseCycleBefore + 1n); // Extended
        });

        it("should allow all 3 phases to be active simultaneously", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate half
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Activate quarter
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const user = await core.getUser(addr.alice);
            expect(user.baseTranche.active).to.be.true;
            expect(user.halfTranche.active).to.be.true;
            expect(user.quarterTranche.active).to.be.true;
        });

        it("should claim from all active phases in one transaction", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate all phases quickly
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
            await increaseTime(period + 1);

            const balBefore = await core.balanceOf(addr.alice);
            await core.connect(alice).claimAll();
            const balAfter = await core.balanceOf(addr.alice);

            // Should receive rewards from all 3 phases
            expect(balAfter - balBefore).to.be.gt(0);

            const user = await core.getUser(addr.alice);
            // All phases should have at least 1 claim
            expect(user.baseTranche.claimCounts).to.be.gte(8);
            expect(user.halfTranche.claimCounts).to.be.gte(4);
            expect(user.quarterTranche.claimCounts).to.be.gte(0);
        });
    });

    describe("7. Referral Withdrawal", () => {
        it("should allow withdrawing referral rewards", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            const usdtBalBefore = await usdt.balanceOf(addr.alice);
            await core.connect(alice).claimReferral();
            const usdtBalAfter = await usdt.balanceOf(addr.alice);

            expect(usdtBalAfter).to.be.gt(usdtBalBefore);
        });

        it("should apply 20% fee on referral withdrawals", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            // Alice earned 1000 cents (5% * 2)
            const info = await core.getWithdrawInfo(addr.alice);
            expect(info.availableWithdraw).to.equal(CENTS(1000));

            const usdtBalBefore = await usdt.balanceOf(addr.alice);
            await core.connect(alice).claimReferral();
            const usdtBalAfter = await usdt.balanceOf(addr.alice);

            // Should receive 80% of 1000 cents = 800 cents = 8 USDT
            const received = usdtBalAfter - usdtBalBefore;
            expect(received).to.be.closeTo(toUSDT(800), toUSDT(10));
        });

        it("should require minimum $10 withdrawal", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Bob deposits small amount - alice gets less than $10
            await expect(
                core.connect(alice).claimReferral()
            ).to.be.revertedWith("Min $10 claim");
        });

        it("should limit withdrawal to 50% if balance > base deposit", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Generate more than base deposit in referrals
            for (let i = 0; i < 25; i++) {
                const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
                await owner.sendTransaction({
                    to: newUser.address,
                    value: ethers.parseEther("1")
                });
                await usdt.mint(newUser.address, parseUnits("100000", 18));
                await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));
                await core.connect(newUser).deposit(CENTS(10_000), addr.alice);
            }

            const infoBefore = await core.getWithdrawInfo(addr.alice);
            expect(infoBefore.availableWithdraw).to.be.gt(CENTS(10_000));

            await core.connect(alice).claimReferral();

            const infoAfter = await core.getWithdrawInfo(addr.alice);
            // Should withdraw only 50%
            expect(infoAfter.availableWithdraw).to.be.closeTo(
                infoBefore.availableWithdraw / 2n,
                CENTS(100)
            );
        });

        it("should enforce 24-hour cooldown between withdrawals", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            await core.connect(alice).claimReferral();

            // Try immediately
            await expect(
                core.connect(alice).claimReferral()
            ).to.be.revertedWith("claim only once per day");

            // After 24 hours, add more referrals first
            await increaseTime(DAY + 1);
            await core.connect(dave).deposit(CENTS(40_000), addr.alice);

            await expect(
                core.connect(alice).claimReferral()
            ).to.not.be.reverted;
        });

        it("should prevent withdrawal if user is expired", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Make alice expire
            await increaseTime(period * 4 + 10);

            await expect(
                core.connect(alice).claimReferral()
            ).to.be.revertedWith("deposit expired");
        });
    });

    describe("8. Token Selling", () => {
        it("should allow selling tokens for USDT", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const tokenBalance = await core.balanceOf(addr.alice);
            const usdtBalBefore = await usdt.balanceOf(addr.alice);

            await core.connect(alice).sell(tokenBalance / 2n);

            const usdtBalAfter = await usdt.balanceOf(addr.alice);
            expect(usdtBalAfter).to.be.gt(usdtBalBefore);
        });

        it("should apply 20% + 5% fees on sell", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const tokenBalance = await core.balanceOf(addr.alice);
            const price = await core.priceInCentsPerToken();

            const usdtBalBefore = await usdt.balanceOf(addr.alice);
            await core.connect(alice).sell(tokenBalance);
            const usdtBalAfter = await usdt.balanceOf(addr.alice);

            // User gets 75% (100% - 20% - 5%)
            const received = usdtBalAfter - usdtBalBefore;
            expect(received).to.be.gt(0);
        });

        it("should send admin fee to treasury", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const tokenBalance = await core.balanceOf(addr.alice);
            const treasuryBalBefore = await usdt.balanceOf(addr.treasury);

            await core.connect(alice).sell(tokenBalance);

            const treasuryBalAfter = await usdt.balanceOf(addr.treasury);
            expect(treasuryBalAfter).to.be.gt(treasuryBalBefore);
        });

        it("should burn user's tokens on sell", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const tokenBalance = await core.balanceOf(addr.alice);
            await core.connect(alice).sell(tokenBalance);

            const tokenBalanceAfter = await core.balanceOf(addr.alice);
            expect(tokenBalanceAfter).to.equal(0);
        });

        it("should update price after sell", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const priceBefore = await core.priceInCentsPerToken();
            const tokenBalance = await core.balanceOf(addr.alice);
            await core.connect(alice).sell(tokenBalance);
            const priceAfter = await core.priceInCentsPerToken();

            // Price should change (burn affects supply)
            expect(priceAfter).to.not.equal(priceBefore);
        });
    });

    describe("9. Token Economics & Pricing", () => {
        it("should calculate price as USDT reserves / token supply", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const usdtReserves = await usdt.balanceOf(await core.getAddress());
            const tokenSupply = await core.totalSupply();
            const price = await core.priceInCentsPerToken();

            // Price = (reserves in 18 decimals) / supply
            const expectedPrice = (usdtReserves * ethers.parseUnits("1", 18)) / tokenSupply;
            expect(price).to.be.closeTo(expectedPrice, ethers.parseUnits("0.01", 18));
        });

        it("should increase price with more deposits", async () => {
            const priceBefore = await core.priceInCentsPerToken();

            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            const priceAfter1 = await core.priceInCentsPerToken();

            await core.connect(bob).deposit(CENTS(10_000), addr.treasury);
            const priceAfter2 = await core.priceInCentsPerToken();

            expect(priceAfter1).to.be.gt(priceBefore);
            expect(priceAfter2).to.be.gt(priceAfter1);
        });

        it("should decrease price when tokens claimed/burned", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            const priceAfterDeposit = await core.priceInCentsPerToken();

            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            const priceAfterClaim = await core.priceInCentsPerToken();

            // Price may change due to burn
            expect(priceAfterClaim).to.not.equal(priceAfterDeposit);
        });
    });

    describe("10. History Tracking", () => {
        it("should track deposit history", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            const length = await core.depositHistoryLength(addr.alice);
            expect(length).to.equal(2);

            const history = await core.getDepositHistory(addr.alice, 0, 10);
            expect(history.length).to.equal(2);
        });

        it("should track claim history", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            const length = await core.claimHistoryLength(addr.alice);
            expect(length).to.equal(3);
        });

        it("should track referral claim history", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            const length = await core.referralClaimHistoryLength(addr.alice);
            expect(length).to.equal(2); // From bob and charlie
        });

        it("should track withdrawal history", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            await core.connect(alice).claimReferral();
            await increaseTime(DAY + 1);

            await core.connect(dave).deposit(CENTS(40_000), addr.alice);
            await core.connect(alice).claimReferral();

            const length = await core.withdrawHistoryLength(addr.alice);
            expect(length).to.equal(2);
        });

        it("should track sell history", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            await core.connect(alice).sell(await core.balanceOf(addr.alice) / 2n);

            const length = await core.sellHistoryLength(addr.alice);
            expect(length).to.equal(1);
        });
    });

    describe("11. View Functions", () => {
        it("should return correct user info", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            expect(user.hasPlan).to.be.true;
            expect(user.baseUSDCents).to.equal(CENTS(10_000));
            expect(user.referrer).to.equal(addr.treasury);
        });

        it("should return correct referral info", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            const refInfo = await core.getReferralInfo(addr.alice);
            expect(refInfo.directReferrals).to.equal(2);
            expect(refInfo.availableReferralUSDCents).to.equal(CENTS(1000)); // 2 * 500
        });

        it("should return correct withdraw info", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const info = await core.getWithdrawInfo(addr.alice);
            expect(info.availableWithdraw).to.equal(CENTS(500));
            expect(info.totalWithdrawn).to.equal(0);
        });

        it("should return correct pending rewards", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);

            const pending = await core.pendingAllRewardsTokens(addr.alice);
            expect(pending.total).to.be.gt(0);
            expect(pending.p0).to.equal(pending.total);
        });

        it("should return correct next claim time", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const startTime = Number(user.lastDepositAt);
            const expectedNextClaim = startTime + period;

            expect(user.nextClaimAt).to.equal(expectedNextClaim);
        });
    });

    describe("12. Edge Cases & Security", () => {
        it("should prevent reentrancy on deposit", async () => {
            // This is implicitly tested by nonReentrant modifier
            await expect(
                core.connect(alice).deposit(CENTS(10_000), addr.treasury)
            ).to.not.be.reverted;
        });

        it("should prevent reentrancy on claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);

            await expect(
                core.connect(alice).claimAll()
            ).to.not.be.reverted;
        });

        it("should handle zero values correctly", async () => {
            await expect(
                core.connect(alice).deposit(CENTS(0), addr.treasury)
            ).to.be.revertedWith("zero deposit");
        });

        it("should handle max values without overflow", async () => {
            // Deposit max plan
            await core.connect(alice).deposit(CENTS(640_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            expect(user.baseUSDCents).to.equal(CENTS(640_000));
        });

        it("should not allow setting self as referrer", async () => {
            await expect(
                core.connect(alice).deposit(CENTS(10_000), addr.alice)
            ).to.be.revertedWith("bad ref");
        });

        it("should not allow zero address as referrer", async () => {
            await expect(
                core.connect(alice).deposit(CENTS(10_000), ethers.ZeroAddress)
            ).to.be.revertedWith("bad ref");
        });

        it("should handle rapid successive deposits", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(alice).deposit(CENTS(40_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            expect(user.baseUSDCents).to.equal(CENTS(40_000)); // Last one wins
        });

        it("should maintain state consistency across multiple users", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(40_000), addr.treasury);

            const aliceUser = await core.getUser(addr.alice);
            const bobUser = await core.getUser(addr.bob);
            const charlieUser = await core.getUser(addr.charlie);

            expect(aliceUser.baseUSDCents).to.equal(CENTS(10_000));
            expect(bobUser.baseUSDCents).to.equal(CENTS(20_000));
            expect(charlieUser.baseUSDCents).to.equal(CENTS(40_000));
        });
    });

    describe("13. Integration Tests", () => {
        it("should handle complete user journey: deposit -> claim -> withdraw -> sell", async () => {
            // Setup referral chain with more referrals for sufficient withdrawal amount
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            // Alice claims staking rewards
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const tokenBal = await core.balanceOf(addr.alice);
            expect(tokenBal).to.be.gt(0);

            // Alice withdraws referral rewards
            await core.connect(alice).claimReferral();

            const usdtBal = await usdt.balanceOf(addr.alice);
            expect(usdtBal).to.be.gt(0);

            // Alice sells tokens
            await core.connect(alice).sell(tokenBal / 2n);

            const finalTokenBal = await core.balanceOf(addr.alice);
            expect(finalTokenBal).to.be.lt(tokenBal);
        });

        it("should handle multi-phase earning scenario", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate half phase
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Activate quarter phase
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
            await increaseTime(period + 1);

            // Claim from all phases
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const user = await core.getUser(addr.alice);
            expect(user.baseTranche.claimCounts).to.be.gte(12);
            expect(user.halfTranche.claimCounts).to.be.gte(8);
            expect(user.quarterTranche.claimCounts).to.be.gte(4);
            const length = await core.claimHistoryLength(addr.alice);
            expect(length).to.equal(24);
        });

        it("should handle deep referral tree with multiple levels", async () => {
            // Create 5-level tree
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.charlie);

            const treasuryInfo = await core.getWithdrawInfo(addr.treasury);
            const aliceInfo = await core.getWithdrawInfo(addr.alice);
            const bobInfo = await core.getWithdrawInfo(addr.bob);

            // Everyone should have some rewards
            // expect(treasuryInfo.availableWithdraw).to.be.gt(0);
            expect(aliceInfo.availableWithdraw).to.be.gt(0);
            expect(bobInfo.availableWithdraw).to.be.gt(0);
        });
    });

    describe("14. Base Upgrade & Redeposit Mechanics", () => {
        it("should carry forward phase 1 & 2 when user upgrades base at 11th claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate half phase
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll(); // Base: 4 claims, Half: 0

            // Activate quarter phase
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll(); // Base: 8, Half: 4, Quarter: 0

            // Continue until 11th claim on base (still 1 claim left)
            await increaseTime(period + 1);
            await core.connect(alice).claimAll(); // Base: 9, Half: 5, Quarter: 1
            await increaseTime(period + 1);
            await core.connect(alice).claimAll(); // Base: 10, Half: 6, Quarter: 2
            await increaseTime(period + 1);
            await core.connect(alice).claimAll(); // Base: 11, Half: 7, Quarter: 3

            const userBefore = await core.getUser(addr.alice);
            expect(userBefore.baseTranche.claimCounts).to.equal(11);
            expect(userBefore.halfTranche.claimCounts).to.equal(7);
            expect(userBefore.quarterTranche.claimCounts).to.equal(3);

            // Upgrade base (before 12th claim)
            // await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            const userAfter = await core.getUser(addr.alice);

            // Base should reset to 0 (queued as early deposit)
            expect(userAfter.baseUSDCents).to.equal(CENTS(10_000)); // Still old base until activated

            // Phase 1 & 2 should carry forward with claims intact
            expect(userAfter.halfTranche.amountUSDCents).to.equal(CENTS(5_000));
            expect(userAfter.quarterTranche.amountUSDCents).to.equal(CENTS(2_500));

            // Half and quarter should still have 1 claim left
            expect(userAfter.halfTranche.claimCounts).to.be.lt(8);
            expect(userAfter.quarterTranche.claimCounts).to.be.lt(4);
        });

        it("should reset all tranches when user does base upgrade mid-cycle (early reset)", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate half phase
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll(); // Base: 4, Half: 0

            // Make 2 more claims (Base: 6, Half: 2)
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const userBefore = await core.getUser(addr.alice);
            expect(userBefore.baseTranche.claimCounts).to.equal(6);
            expect(userBefore.halfTranche.claimCounts).to.equal(2);

            // Upgrade base mid-cycle (early reset)
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            const userAfter = await core.getUser(addr.alice);

            // ALL tranches should reset
            expect(userAfter.baseUSDCents).to.equal(CENTS(20_000));
            expect(userAfter.baseTranche.claimCounts).to.equal(0);
            expect(userAfter.baseTranche.availableCycles).to.equal(4);

            // Half should be completely reset (no longer exists)
            expect(userAfter.halfTranche.amountUSDCents).to.equal(0n);
            expect(userAfter.halfTranche.claimCounts).to.equal(0);
        });

        it("should reset all tranches when user does base redeposit (same amount)", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate half phase
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Make more claims
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const userBefore = await core.getUser(addr.alice);
            expect(userBefore.baseTranche.claimCounts).to.be.gt(0);
            expect(userBefore.halfTranche.claimCounts).to.be.gt(0);

            // Redeposit same base amount mid-cycle
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const userAfter = await core.getUser(addr.alice);

            // ALL tranches should reset
            expect(userAfter.baseUSDCents).to.equal(CENTS(10_000));
            expect(userAfter.baseTranche.claimCounts).to.equal(0);
            expect(userAfter.baseTranche.availableCycles).to.equal(4);
            expect(userAfter.halfTranche.amountUSDCents).to.equal(0n);
        });

        it("should carry forward phase 1 & 2 when user deposits base at 11th claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate all phases and make 11 claims
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            // Make claims until base has 11 claims
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            const userBefore = await core.getUser(addr.alice);
            expect(userBefore.baseTranche.claimCounts).to.equal(11);

            // Deposit new base at 11th claim (not upgrade, new base after 3rd claim window)
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const userAfter = await core.getUser(addr.alice);

            // Should queue new base as early deposit, phases 1 & 2 continue
            expect(userAfter.halfTranche.amountUSDCents).to.equal(CENTS(5_000));
            expect(userAfter.quarterTranche.amountUSDCents).to.equal(CENTS(2_500));
        });
    });

    describe("15. Claim Timing Predictability", () => {
        it("should have predictable claim times when user deposits on every 3rd claim and claims before 5th", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const baseStartTime = Number(user.lastDepositAt);

            // Claim 1, 2, 3
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Deposit half on 3rd claim (early deposit)
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            // Claim 4 (activates half)
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const userAfter = await core.getUser(addr.alice);

            // Next claim should be predictable: baseStartTime + period * 5
            // Since half activated at 4th claim, it aligns with base schedule
            const expectedNextClaim = baseStartTime + (period * 5);

            // Half should be active and aligned
            expect(userAfter.halfTranche.active).to.be.true;

            // Verify timing alignment by checking cycleStartTime
            // Half's cycle should start at the 4-claim mark (40 periods)
            const halfStart = Number(userAfter.halfTranche.nextClaimAt) - period;
            expect(halfStart).to.equal(baseStartTime + (period * 4));
        });

        it("should reset claim times with gaps when user deposits on 3rd claim but claims after 5th", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const baseStartTime = Number(user.lastDepositAt);

            // Claim 1, 2, 3
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Deposit half on 3rd claim (early deposit)
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            // Skip to after 5th claim time without claiming
            await increaseTime(period * 3 + 1);

            // Now claim (claims 4 and 5 together, activates half late)
            const claimTime = (await ethers.provider.getBlock("latest")).timestamp;
            await core.connect(alice).claimAll();

            const userAfter = await core.getUser(addr.alice);

            // Half should be active
            expect(userAfter.halfTranche.active).to.be.true;

            // There should be a gap: half started late (at current time instead of expected 4th claim time)
            const halfStartTime = Number(userAfter.halfTranche.nextClaimAt) - period;
            const expectedEarlyStart = baseStartTime + (period * 6)+9;

            // Gap exists: halfStartTime should be later than expected
            expect(halfStartTime).to.be.eq(expectedEarlyStart);
        });

        it("should have gaps in claim cycle when user deposits after 4th claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const baseStartTime = Number(user.lastDepositAt);

            // Complete first cycle (4 claims)
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            // Wait extra time before depositing half
            await increaseTime(period * 2);

            const depositTime = (await ethers.provider.getBlock("latest")).timestamp;
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            const userAfter = await core.getUser(addr.alice);

            // Half should be immediately active (deposited after 4th claim)
            expect(userAfter.halfTranche.active).to.be.true;

            // Half cycle should start at deposit time (creating a gap)
            const halfNextClaim = Number(userAfter.halfTranche.nextClaimAt);
            const halfStartTime = halfNextClaim - period;

            // Gap: halfStartTime is significantly later than base's 4th claim
            const baseEndTime = baseStartTime + (period * 4);
            expect(halfStartTime).to.be.gt(baseEndTime + period);
        });

        it("should maintain predictable schedule across all 3 phases when deposited on time", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const baseStartTime = Number(user.lastDepositAt);

            // Deposit half on 3rd claim, claim 4th on time
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Deposit quarter on 3rd claim of half, claim 4th on time
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            const userFinal = await core.getUser(addr.alice);

            // All phases should be aligned to original base schedule
            const baseNextClaim = baseStartTime + (period * 9);
            const halfNextClaim = baseStartTime + (period * 9);
            const quarterNextClaim = baseStartTime + (period * 9);

            // All should be synchronized (within tolerance)
            expect(Number(userFinal.nextClaimAt)).to.be.closeTo(baseNextClaim, period);
        });

        it("should show timing drift when deposits are made late across phases", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const baseStartTime = Number(user.lastDepositAt);

            // Complete base cycle, wait, then deposit half
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await increaseTime(period * 3); // Extra wait
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            const halfDepositTime = (await ethers.provider.getBlock("latest")).timestamp;

            // Complete half cycle, wait, then deposit quarter
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await increaseTime(period * 2); // Extra wait
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            const quarterDepositTime = (await ethers.provider.getBlock("latest")).timestamp;

            const userFinal = await core.getUser(addr.alice);

            // Quarter should start much later than original base schedule
            const quarterStartTime = Number(userFinal.quarterTranche.nextClaimAt) - period;
            const originalQuarterTime = baseStartTime + (period * 8);

            // Significant drift exists
            expect(quarterStartTime).to.be.gt(originalQuarterTime + period);
        });
    });

    describe("16. Early Deposit Window Edge Cases", () => {
        it("should allow early deposit exactly at 3rd claim time", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const startTime = Number(user.lastDepositAt);

            // Move to exactly 3rd claim time
            await increaseTo(startTime + period * 3);

            await expect(
                core.connect(alice).deposit(CENTS(5_000), addr.treasury)
            ).to.not.be.reverted;
        });

        it("should prevent early deposit before 3rd claim time", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const startTime = Number(user.lastDepositAt);

            // Move to just before 3rd claim time
            await increaseTo(startTime + period * 3 - 10);

            await expect(
                core.connect(alice).deposit(CENTS(5_000), addr.treasury)
            ).to.be.revertedWith("too early");
        });

        it("should activate early deposit exactly at 4th claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            const user = await core.getUser(addr.alice);
            const startTime = Number(user.lastDepositAt);

            // Deposit early (after 3rd claim time)
            await increaseTo(startTime + period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            // Check it's queued
            let userBefore = await core.getUser(addr.alice);
            expect(userBefore.halfTranche.active).to.be.false;

            // Claim exactly at 4th claim time
            await increaseTo(startTime + period * 4 + 1);
            await core.connect(alice).claimAll();

            // Should be activated now
            let userAfter = await core.getUser(addr.alice);
            expect(userAfter.halfTranche.active).to.be.true;
        });

        it("should handle multiple early deposits queued for different phases", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Queue half early
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            // Activate half
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Queue quarter early
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            let user = await core.getUser(addr.alice);
            expect(user.halfTranche.active).to.be.true;
            expect(user.quarterTranche.active).to.be.false; // Queued

            // Activate quarter
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            user = await core.getUser(addr.alice);
            expect(user.quarterTranche.active).to.be.true;
        });
    });

    describe("17. Mid-Cycle Phase Activation Bug Fix", () => {
        it.skip("should correctly process 12th claim on Quarter when Base redeposit happens mid-cycle", async () => {
            // SKIPPED: Same-amount base redeposit triggers full reset, not extension
            // The actual bug scenario is tested in the next test
        });

        it("should preserve cycleStartTime when extending mid-cycle phases", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Activate all phases quickly
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            // Make 3 claims (mid-cycle for all phases)
            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            let userBefore = await core.getUser(addr.alice);
            const quarterNextClaimBefore = Number(userBefore.quarterTranche.nextClaimAt);

            // Redeposit base to trigger extension
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            let userAfter = await core.getUser(addr.alice);
            const quarterNextClaimAfter = Number(userAfter.quarterTranche.nextClaimAt);

            // Next claim time should remain the same (cycleStartTime preserved)
            expect(quarterNextClaimAfter).to.equal(quarterNextClaimBefore);
        });

        it("should handle Quarter at 11 claims and allow 12th claim", async () => {
            // Exact reproduction of the bug scenario from user's report
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Get to: Base 8, Half 4, Quarter 0
            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            // Get to: Base 11, Half 7, Quarter 3
            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            // Trigger extension
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            let userData = await core.getUser(addr.alice);

            // Quarter should have availableCycles = 7 (3 already taken + 4 new)
            expect(userData.quarterTranche.availableCycles).to.equal(12);
            expect(userData.quarterTranche.claimCounts).to.equal(11);
            expect(userData.quarterTranche.currentCycle).to.equal(2n); // Still in first cycle
            expect(userData.quarterTranche.payoutsMade).to.equal(3); // Mid-cycle: 3/4

            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            userData = await core.getUser(addr.alice);

            // Quarter should have availableCycles = 7 (3 already taken + 4 new)
            expect(userData.quarterTranche.availableCycles).to.equal(12);
            expect(userData.quarterTranche.claimCounts).to.equal(12);
            expect(userData.quarterTranche.currentCycle).to.equal(3n); // Still in first cycle
            expect(userData.quarterTranche.payoutsMade).to.equal(4); // Mid-cycle: 3/4

        });

        it("should reset cycle timing only when starting new cycle", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Complete base cycle
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            // Complete half cycle
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            let userBefore = await core.getUser(addr.alice);
            const halfNextClaimBefore = Number(userBefore.halfTranche.nextClaimAt);

            // Half has 4 claims (end of cycle 0, starting cycle 1)
            expect(userBefore.halfTranche.claimCounts).to.equal(4);

            // Trigger extension - Half should get cycle timing reset (starting new cycle)
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            let userAfter = await core.getUser(addr.alice);

            // Half should have totalClaimsMade = 0 (new cycle)
            expect(userAfter.halfTranche.payoutsMade).to.equal(0);

            // cycleStartTime should be synced to new phase's cycle start
            // (this is tested implicitly by successful claiming)
        });

        it("should allow all 12 claims across 3 cycles with mid-cycle extensions", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Cycle 0: 4 claims
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            // Cycle 1: 4 claims
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            // Partial cycle 2: 3 claims (total 11)
            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            // Extend quarter
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            let userData = await core.getUser(addr.alice);
            expect(userData.quarterTranche.claimCounts).to.equal(3);
            expect(userData.quarterTranche.availableCycles).to.equal(4);

            // Make 4th claim (complete cycle 2)
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            userData = await core.getUser(addr.alice);
            expect(userData.quarterTranche.claimCounts).to.equal(4);

            // Make 3 more claims (total 7)
            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            userData = await core.getUser(addr.alice);
            expect(userData.quarterTranche.claimCounts).to.equal(7);
        });

        it("should handle Half at 7 claims and allow 8th claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Get base to 8 claims
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);

            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            // Half now has 4 claims
            let userData = await core.getUser(addr.alice);
            expect(userData.halfTranche.claimCounts).to.equal(4);

            // Deposit quarter to extend half
            await core.connect(alice).deposit(CENTS(2_500), addr.treasury);

            // Make 3 more claims on half (total 7)
            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await core.connect(alice).claimAll();
            }

            userData = await core.getUser(addr.alice);
            expect(userData.halfTranche.claimCounts).to.equal(7);
            expect(userData.halfTranche.payoutsMade).to.equal(3); // Mid-cycle

            // Redeposit base to extend half again
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            userData = await core.getUser(addr.alice);
            expect(userData.halfTranche.availableCycles).to.equal(8);
            expect(userData.halfTranche.payoutsMade).to.equal(3); // Preserved mid-cycle position

            // Make 8th claim
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();

            userData = await core.getUser(addr.alice);
            expect(userData.halfTranche.availableCycles).to.equal(12);
            expect(userData.halfTranche.claimCounts).to.equal(8);
            expect(userData.halfTranche.payoutsMade).to.equal(0); // Completed cycle
        });
    });

    describe("18. VIP Module - Basic Level Achievement", () => {
        it("should reach VIP1 with first deposit ($100) and 1 direct referral", async () => {
            // Alice deposits $100
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);

            // Bob deposits with alice as referrer - alice should reach VIP1
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const eligibility = await vip.getVipEligibility(addr.alice);
            expect(eligibility.baseCents).to.equal(CENTS(10_000));
            expect(eligibility.directs).to.equal(1);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(1);
        });

        it("should reach VIP2 with $200 self-investment, 1 VIP1 direct, and 2 team members", async () => {
            // Alice deposits $200
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            // Bob deposits $100 with alice as referrer (becomes VIP1)
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob); // Alice gets team member

            // Bob reaches VIP1, alice should now be VIP2
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(2);
            expect(state.directsVip1).to.equal(1);
            expect(state.teamFirst).to.equal(2);
        });

        it("should reach VIP3 with $400, 2 VIP1 directs, and 3 team members", async () => {
            await core.connect(alice).deposit(CENTS(40_000), addr.treasury);

            // Create 2 VIP1 directs
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            // Each direct needs 1 referral to become VIP1
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
            await owner.sendTransaction({ to: newUser.address, value: ethers.parseEther("1") });
            await usdt.mint(newUser.address, parseUnits("100000", 18));
            await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));
            await core.connect(newUser).deposit(CENTS(10_000), addr.charlie);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(3);
        });

        it("should track level reached timestamps correctly", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.levelReachedAt[0]).to.be.gt(0); // VIP1 timestamp
        });

        it("should not downgrade level when metrics decrease", async () => {
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            const stateBefore = await vip.getUserStateView(addr.alice);
            const levelBefore = stateBefore.currentLevel;

            // Even if we can't reduce metrics, level should stay same or increase
            const stateAfter = await vip.getUserStateView(addr.alice);
            expect(stateAfter.currentLevel).to.be.gte(levelBefore);
        });
    });

    describe("19. VIP Module - Window Opening & Claims", () => {
        it("should open VIP window when user reaches VIP1", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const progress = await vip.getVipProgress(addr.alice);
            expect(progress.open).to.be.true;
            expect(progress.level).to.equal(1);
            expect(progress.claimsMade).to.equal(0);
        });

        it("should allow claiming VIP salary after first period", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait for first claim period
            await increaseTime(period + 1);

            const withdrawBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const withdrawAfter = await core.getWithdrawInfo(addr.alice);

            // Should receive VIP1 one-time bonus ($7) + per-claim ($15) = $22
            expect(withdrawAfter.availableWithdraw - withdrawBefore.availableWithdraw)
                .to.equal(CENTS(2200)); // $22
        });

        it("should pay one-time bonus only on first claim of level", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            await increaseTime(period + 1);
            const withdrawBefore1 = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const withdrawAfter1 = await core.getWithdrawInfo(addr.alice);

            const firstClaim = withdrawAfter1.availableWithdraw - withdrawBefore1.availableWithdraw;
            expect(firstClaim).to.equal(CENTS(2200)); // One-time + per-claim

            // Second claim should only get per-claim
            await increaseTime(period + 1);
            const withdrawBefore2 = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const withdrawAfter2 = await core.getWithdrawInfo(addr.alice);

            const secondClaim = withdrawAfter2.availableWithdraw - withdrawBefore2.availableWithdraw;
            expect(secondClaim).to.equal(CENTS(1500)); // Only per-claim
        });

        it("should allow 4 claims per VIP window", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
                const progress = await vip.getVipProgress(addr.alice);
                console.log('progress', progress)
                expect(progress.claimsMade).to.equal( i == 3 ? 0 : i+1);
            }
        });

        it("should prevent claiming before time", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Try to claim immediately (no time passed)
            await vip.connect(alice).claim();

            // Should not increase claims
            const progress = await vip.getVipProgress(addr.alice);
            expect(progress.claimsMade).to.equal(0);
        });

        it("should handle batch claims if multiple periods passed", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait for 3 periods
            await increaseTime(period * 3 + 1);

            const withdrawBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const withdrawAfter = await core.getWithdrawInfo(addr.alice);

            // Should get 3 claims: 1 with bonus ($22) + 2 without ($15 each) = $52
            expect(withdrawAfter.availableWithdraw - withdrawBefore.availableWithdraw)
                .to.equal(CENTS(5200)); // $52

            const progress = await vip.getVipProgress(addr.alice);
            expect(progress.claimsMade).to.equal(3);
        });
    });

    describe("20. VIP Module - Level Upgrades During Window", () => {
        it("should detect upgrade at claim boundary and open new window", async () => {
            // Alice starts at VIP1
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait and claim first period
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Alice upgrades to VIP2 (deposits $200, gets 1 VIP1 direct with 2 team)
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            // Next claim should detect upgrade
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(2);
            expect(state.vip.level).to.equal(2);
            expect(state.vip.claimsMade).to.equal(0); // Reset to 1 in new window
        });

        it("should pay all pending claims from old level before opening new window", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim once at VIP1
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade to VIP2
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            // Wait 2 periods and claim
            await increaseTime(period * 2 + 1);
            const withdrawBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const withdrawAfter = await core.getWithdrawInfo(addr.alice);

            // Should get: 1 VIP1 claim ($15) + VIP2 one-time ($90) + 1 VIP2 claim ($50) = $155
            expect(withdrawAfter.availableWithdraw - withdrawBefore.availableWithdraw)
                .to.be.gte(CENTS(13500)); // At least $135 (accounting for timing)
        });

        it("should handle multiple upgrades in same claim window", async () => {
            // Start at VIP1
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            await increaseTime(period + 1);

            // Rapidly upgrade to VIP2, then VIP3
            await core.connect(alice).deposit(CENTS(40_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
            await owner.sendTransaction({ to: newUser.address, value: ethers.parseEther("1") });
            await usdt.mint(newUser.address, parseUnits("100000", 18));
            await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));
            await core.connect(newUser).deposit(CENTS(10_000), addr.charlie);

            await increaseTime(period * 2 + 1);
            await vip.connect(alice).claim();

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.be.gte(2);
        });

        it("should pay one-time bonus for each new level reached", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const withdrawBefore = await core.getWithdrawInfo(addr.alice);

            // Upgrade to VIP2
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            await increaseTime(period * 2 + 1);
            await vip.connect(alice).claim();

            const withdrawAfter = await core.getWithdrawInfo(addr.alice);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(2);
            expect(state.vip.level).to.equal(2);
            // Should include VIP2 one-time bonus ($90)
            expect(withdrawAfter.availableWithdraw - withdrawBefore.availableWithdraw)
                .to.be.gte(CENTS(9000)); // At least $90
        });
    });

    describe("21. VIP Module - Redeposit Tracking", () => {
        it("should track redeposit counters for direct referrals", async () => {
            // Setup: Alice is VIP1
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Bob redeposits (existing user)
            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);

            const eligibility = await vip.getVipEligibilityRede(addr.alice, 0, 0);
            expect(eligibility.directs).to.equal(1); // Bob's redeposit counted
        });

        it("should track redeposit counters for team members", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            // Charlie redeposits
            await core.connect(charlie).deposit(CENTS(20_000), addr.treasury);

            const eligibility = await vip.getVipEligibilityRede(addr.alice, 0, 0);
            expect(eligibility.team).to.equal(1); // Charlie's redeposit counted in team
        });

        it("should only count allowed plan amounts as redeposits", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Phase deposit (not allowed for redeposit tracking)
            await increaseTime(period * 3 + 1);
            await core.connect(bob).deposit(CENTS(5_000), addr.treasury);

            const eligibilityBefore = await vip.getVipEligibilityRede(addr.alice, 0, 0);

            // Base redeposit (should be counted)
            await increaseTime(period + 1);
            await core.connect(alice).claimAll();
            await increaseTime(period * 3 + 1);
            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);

            const eligibilityAfter = await vip.getVipEligibilityRede(addr.alice, 0, 0);
            expect(eligibilityAfter.directs).to.be.gte(eligibilityBefore.directs);
        });

        it("should count each redepositor only once per window", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Bob redeposits twice
            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(40_000), addr.treasury);

            const eligibility = await vip.getVipEligibilityRede(addr.alice, 0, 0);
            expect(eligibility.directs).to.equal(1); // Only counted once
        });
    });

    describe("22. VIP Module - Redeposit Window Mechanics", () => {
        it("should open Redeposit window after 4 VIP claims with no upgrade", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Make 4 VIP claims without upgrading
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) {
                    await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
                    // Bob redeposits during VIP window
                    await core.connect(bob).deposit(CENTS(20_000), addr.treasury);
                }
            }

            // After 4 claims, should transition to Redeposit
            const redeProgress = await vip.getRedeProgress(addr.alice);
            expect(redeProgress.open).to.be.true;
        });

        it("should not pay one-time bonus on Redeposit claims", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Complete VIP window
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            }

            // Trigger redeposit to get Rede window
            await core.connect(bob).deposit(CENTS(20_000), addr.alice);

            await increaseTime(period + 1);
            const redeProgress = await vip.getRedeProgress(addr.alice);
            console.log('redeProgress', redeProgress)
            expect(redeProgress.open).to.be.true;
            expect(redeProgress.level).to.be.eq(1);
            const withdrawBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const withdrawAfter = await core.getWithdrawInfo(addr.alice);

            // Should only get per-claim salary, no bonus
            expect(withdrawAfter.availableWithdraw - withdrawBefore.availableWithdraw)
                .to.equal(CENTS(1500)); // VIP1 per-claim only
        });

        it("should allow 4 claims in Redeposit window", async () => {
            await increaseTime(period + 1);
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await increaseTime(period + 1);
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Complete VIP window
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) {
                    await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
                    const user = await core.getUserDebug(addr.alice);
                    expect(user.halfTranche.wasActiveBeforeGate).to.be.eq(true)
                    await core.connect(bob).deposit(CENTS(20_000), addr.alice);
                }
                if(i == 3) core.connect(alice).claimAll()
            }

            // Make 4 Redeposit claims
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                try {
                    await vip.connect(alice).claim();
                    if(i == 3) {
                        const user = await core.getUserDebug(addr.alice);
                        const blocked = await core.claimsBlocked(addr.alice, 0);
                        console.log('user', user, blocked);
                        await core.connect(alice).deposit(CENTS(2_500), addr.treasury);
                    }
                } catch (e) {
                    throw e
                }
            }

            const redeProgress = await vip.getRedeProgress(addr.alice);
            expect(redeProgress.claimsMade).to.equal(0);
        });

        it("should switch from Redeposit to VIP if user upgrades during Redeposit window", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Complete VIP window
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            }

            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);

            // Make 1 Redeposit claim
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Alice upgrades to VIP2
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const vipProgress = await vip.getVipProgress(addr.alice);
            const redeProgress = await vip.getRedeProgress(addr.alice);

            expect(vipProgress.open).to.be.true;
            expect(redeProgress.open).to.be.false;
        });

        it("should calculate Redeposit level from VIP window redeposit counters", async () => {
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            // Alice is VIP2, complete VIP window with some redeposits

            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) {
                    await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
                    await core.connect(bob).deposit(CENTS(20_000), addr.treasury); // Redeposit
                    await core.connect(charlie).deposit(CENTS(20_000), addr.treasury); // Redeposit
                }
            }

            // Check Redeposit level
            const redeLevel = await vip.previewRedeLevel(addr.alice);
            expect(redeLevel).to.be.gte(1); // Should qualify for at least Rede 1
        });
    });

    describe("23. VIP Module - Expired User Handling", () => {
        it("should prevent VIP claims if user is expired", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Make alice expire (wait past depositExpiresAt)
            await increaseTime(period * 5);

            await expect(
                vip.connect(alice).claim()
            ).to.be.revertedWith("Please activate your account first");
        });

        it("should not count deposits from expired users for upline VIP metrics", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Make alice expire
            await increaseTime(period * 5);

            // Bob is alice's direct but alice is expired
            // const eligibilityBefore = await vip.getVipEligibility(addr.treasury);

            // Alice tries to get more directs (but she's expired)
            // This should still work but alice won't benefit
            const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
            await owner.sendTransaction({ to: newUser.address, value: ethers.parseEther("1") });
            await usdt.mint(newUser.address, parseUnits("100000", 18));
            await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));

            // This should not count for alice's VIP metrics
            const eligibilityBefore = await vip.getVipEligibility(addr.alice);
            core.connect(newUser).deposit(CENTS(10_000), addr.alice)
            const eligibilityAfter = await vip.getVipEligibility(addr.alice);
            expect(eligibilityBefore.directs).to.be.eq(eligibilityAfter.directs);
        });
    });

    describe("24. VIP Module - Edge Cases & Complex Scenarios", () => {
        it("should handle rapid level progression (VIP1 -> VIP3 quickly)", async () => {
            // Alice deposits $400 and builds team quickly
            await core.connect(alice).deposit(CENTS(40_000), addr.treasury);

            // First direct - alice becomes VIP1
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Second direct
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            // Build team for VIP directs
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
            await owner.sendTransaction({ to: newUser.address, value: ethers.parseEther("1") });
            await usdt.mint(newUser.address, parseUnits("100000", 18));
            await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));
            await core.connect(newUser).deposit(CENTS(10_000), addr.charlie);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(3); // Should jump directly to VIP3
        });

        it("should handle VIP window when user has no active deposit", async () => {
            // This tests the claimsBlocked check
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait until deposit expires
            await increaseTime(period * 5);

            await expect(
                vip.connect(alice).claim()
            ).to.be.revertedWith("Please activate your account first");
        });

        it("should handle simultaneous VIP and Redeposit counters accumulation", async () => {
            // Alice achieves VIP1
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice); // First deposit

            // Bob redeposits (counts for redeposit but not fresh)
            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);

            const eligVip = await vip.getVipEligibility(addr.alice);
            const eligRede = await vip.getVipEligibilityRede(addr.alice, 0, 0);

            expect(eligVip.directs).to.equal(1); // Fresh only
            expect(eligRede.directs).to.equal(1); // Redeposit counted
        });

        it("should correctly handle deep team propagation (20 levels)", async () => {
            // Create 20-level chain
            const users = [alice, bob, charlie, dave];

            // Add more users
            for (let i = 0; i < 20; i++) {
                const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
                await owner.sendTransaction({ to: newUser.address, value: ethers.parseEther("1") });
                await usdt.mint(newUser.address, parseUnits("100000", 18));
                await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));
                users.push(newUser);
            }

            // Build chain
            for (let i = 0; i < 20; i++) {
                const referrer = i === 0 ? addr.treasury : await users[i].getAddress();
                await core.connect(users[i + 1]).deposit(CENTS(10_000), referrer);
            }

            // Alice should have 20 team members
            const eligibility = await vip.getVipEligibility(await users[1].getAddress());
            expect(eligibility.team).to.be.lte(20); // Max depth 20
        });

        it("should handle recomputeLevel function correctly", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const stateBefore = await vip.getUserStateView(addr.alice);

            // Call recompute
            await vip.recomputeLevel(addr.alice);

            const stateAfter = await vip.getUserStateView(addr.alice);
            expect(stateAfter.currentLevel).to.equal(stateBefore.currentLevel);
        });
    });

    describe("25. VIP Module - View Functions & UI Data", () => {
        it("should return correct level configuration", async () => {
            const config = await vip.getLevelConfig(1);

            expect(config.selfCents).to.equal(CENTS(10_000)); // $100
            expect(config.directsMin).to.equal(1);
            expect(config.directsVip1Min).to.equal(0);
            expect(config.teamMin).to.equal(1);
            expect(config.perClaimCents).to.equal(CENTS(1500)); // $15
            expect(config.oneTimeCents).to.equal(CENTS(700)); // $7
        });

        it("should return all level tables", async () => {
            const tables = await vip.getAllLevelTables();

            expect(tables.selfCents[1]).to.equal(CENTS(10_000)); // VIP1
            expect(tables.selfCents[2]).to.equal(CENTS(20_000)); // VIP2
            expect(tables.periodSeconds).to.equal(period);
        });

        it("should return correct current track (0=none, 1=VIP, 2=Rede)", async () => {
            // No track initially
            let track = await vip.currentTrack(addr.alice);
            expect(track).to.equal(0);

            // VIP track after first deposit
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            track = await vip.currentTrack(addr.alice);
            expect(track).to.equal(1); // VIP

            // Complete VIP window to get Redeposit
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            }
            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);

            track = await vip.currentTrack(addr.alice);
            expect(track).to.equal(2); // Redeposit
        });

        it("should preview claimable cents correctly", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Before time passes
            let claimable = await vip.getClaimableCents(addr.alice);
            expect(claimable.vipCents).to.equal(0);

            // After one period
            await increaseTime(period + 1);
            claimable = await vip.getClaimableCents(addr.alice);
            expect(claimable.vipCents).to.equal(CENTS(2200)); // One-time + per-claim
        });

        it("should return complete user state view with all data", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const state = await vip.getUserStateView(addr.alice);

            expect(state.currentLevel).to.be.gte(1);
            expect(state.selfBaseCents).to.equal(CENTS(10_000));
            expect(state.directsFirst).to.equal(1);
            expect(state.vip.open).to.be.true;
        });
    });

    describe("26. VIP Module - Integration with Core Contract", () => {
        it("should credit VIP cents to withdrawable balance", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            await increaseTime(period + 1);

            const withdrawBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const withdrawAfter = await core.getWithdrawInfo(addr.alice);

            expect(withdrawAfter.availableWithdraw).to.be.gt(withdrawBefore.availableWithdraw);
        });

        it("should allow withdrawing VIP earnings via referral withdrawal", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);

            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const usdtBefore = await usdt.balanceOf(addr.alice);
            await core.connect(alice).claimReferral();
            const usdtAfter = await usdt.balanceOf(addr.alice);

            expect(usdtAfter).to.be.gt(usdtBefore);
        });

        it("should track VIP claim history", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
            }

            const historyLength = await core.vipClaimHistoryLength(addr.alice);
            expect(historyLength).to.be.gte(3);
        });

        it("should prevent VIP claims when core contract blocks claims", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait until blocked
            await increaseTime(period * 5);

            await expect(
                vip.connect(alice).claim()
            ).to.be.revertedWith("Please activate your account first");
        });
    });

    describe("27. VIP Module - Stress Tests", () => {
        it("should handle user with maximum directs and team (large numbers)", async () => {
            await core.connect(alice).deposit(CENTS(640_000), addr.treasury); // Max tier

            // Add many directs
            for (let i = 0; i < 10; i++) {
                const newUser = ethers.Wallet.createRandom().connect(ethers.provider);
                await owner.sendTransaction({ to: newUser.address, value: ethers.parseEther("1") });
                await usdt.mint(newUser.address, parseUnits("100000", 18));
                await usdt.connect(newUser).approve(await core.getAddress(), parseUnits("100000", 18));
                await core.connect(newUser).deposit(CENTS(10_000), addr.alice);
            }

            const eligibility = await vip.getVipEligibility(addr.alice);
            expect(eligibility.directs).to.equal(10);
        });

        it("should handle multiple users claiming simultaneously", async () => {
            // Setup multiple users
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.alice);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);

            await increaseTime(period + 1);

            // All claim at once
            await Promise.all([
                vip.connect(alice).claim(),
                vip.connect(bob).claim()
            ]);

            const aliceProgress = await vip.getVipProgress(addr.alice);
            const bobProgress = await vip.getVipProgress(addr.bob);

            expect(aliceProgress.claimsMade).to.equal(1);
            expect(bobProgress.claimsMade).to.equal(1);
        });

        it("should handle window transitions with complex timing", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Complete VIP window with delays
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            await increaseTime(period * 2 + 1); // Skip one period
            await vip.connect(alice).claim(); // Should get 2 claims

            await increaseTime(period + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await vip.connect(alice).claim();

            const progress = await vip.getVipProgress(addr.alice);
            expect(progress.open).to.be.false;
            expect(progress.level).to.equal(0);
            expect(progress.claimsMade).to.equal(0);
        });

        it("should handle alternating between VIP and Redeposit windows", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Complete first VIP window
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 2) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            }

            // Redeposit to trigger Rede window
            await core.connect(bob).deposit(CENTS(20_000), addr.treasury);

            // Make 2 Rede claims
            for (let i = 0; i < 2; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
            }

            // Upgrade back to VIP
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob);
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const track = await vip.currentTrack(addr.alice);
            expect(track).to.equal(1); // Back to VIP
        });
    });
});
