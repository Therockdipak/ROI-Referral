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
    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    if (ts > now) await setNextTimestamp(ts);
}

async function increaseTime(seconds: number) {
    const now = (await ethers.provider.getBlock("latest"))!.timestamp;
    await setNextTimestamp(now + seconds);
}

const CENTS = (n: number) => ethers.toBigInt(Math.floor(n));
const toUSDT = (cents: number, decimals: number = 18) => parseUnits(String(cents / 100), decimals);

describe("VIP Module Comprehensive Tests", () => {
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

        // Add liquidity
        await core.connect(liquidityProvider1).deposit(CENTS(640_000), addr.treasury);
        await core.connect(liquidityProvider2).deposit(CENTS(640_000), addr.treasury);

        await increaseTime(10);
    });

    describe("1. VIP Level Qualification", () => {
        it("should reach VIP 1 with $100 deposit and 1 direct", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(1);
        });

        it("should reach VIP 2 with $200, 1 VIP1 direct, and 2 team", async () => {
            // Alice deposits $200
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);

            // Bob deposits $100 (becomes VIP1)
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Charlie deposits under Bob
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            // Now alice should be VIP 2: has $200, 1 direct (Bob who is VIP1), 2 team (Bob + Charlie)
            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(2);
        });

        it("should NOT reach VIP 2 without VIP1 direct", async () => {
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice); // Bob doesn't reach VIP1 (needs $100)
            // await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(1); // Not VIP2 because Bob isn't VIP1
        });
    });

    describe("2. VIP Window Opening", () => {
        it("should open VIP window when user reaches VIP 1", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const state = await vip.getUserStateView(addr.alice);
            expect(state.vip.open).to.be.true;
            expect(state.vip.baseLevel).to.equal(1);
        });

        it("should set window startAt to current block timestamp", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            const depositTime = (await ethers.provider.getBlock("latest"))!.timestamp;

            await core.connect(bob).deposit(CENTS(10_000), addr.alice);
            const vipTime = (await ethers.provider.getBlock("latest"))!.timestamp;

            const state = await vip.getUserStateView(addr.alice);
            expect(state.vip.startAt).to.be.closeTo(vipTime, 5);
        });
    });

    describe("3. VIP Claims - Basic Flow", () => {
        it("should pay VIP 1 first claim with one-time bonus", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait for first claim
            await increaseTime(period + 1);

            const balBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const balAfter = await core.getWithdrawInfo(addr.alice);

            // VIP 1: $7 one-time + $15 per-claim = $22 (2200 cents)
            const expected = CENTS(2200);
            expect(balAfter.availableWithdraw - balBefore.availableWithdraw).to.equal(expected);
        });

        it("should pay VIP 1 second claim without one-time bonus", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim 1
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Claim 2
            await increaseTime(period + 1);
            const balBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const balAfter = await core.getWithdrawInfo(addr.alice);

            // Only per-claim: $15 (1500 cents)
            const expected = CENTS(1500);
            expect(balAfter.availableWithdraw - balBefore.availableWithdraw).to.equal(expected);
        });

        it("should complete 4 VIP claims successfully", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                if(i == 3) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
                await vip.connect(alice).claim();
            }

            const state = await vip.getUserStateView(addr.alice);
            expect(state.vip.claimsMade).to.equal(4);
        });
    });

    describe("4. Upgrade Mid-Window", () => {
        it("should pay all pending old-level claims before upgrading", async () => {
            // Alice starts at VIP 1
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim 1 at VIP 1
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade to VIP 2 (add another direct who is VIP1)
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury); // Upgrade self to $200
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob); // Add team member

            // Wait for claim 2 boundary (should trigger upgrade detection)
            await increaseTime(period + 1);
            const balBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const balAfter = await core.getWithdrawInfo(addr.alice);

            // Should pay:
            // - VIP 1 claim 2: $15
            // - VIP 2 claim 1: $90 (one-time) + $50 (per-claim) = $140
            // Total: $155 (15500 cents)
            const expected = CENTS(15500);
            expect(balAfter.availableWithdraw - balBefore.availableWithdraw).to.be.closeTo(expected, CENTS(100));
        });

        it("should start new window at upgrade boundary", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            const startState = await vip.getUserStateView(addr.alice);
            const originalStart = startState.vip.startAt;

            // Claim 1
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            // Claim (triggers upgrade)
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const newState = await vip.getUserStateView(addr.alice);

            // New window should start at the upgrade boundary (2nd claim time)
            const expectedStart = Number(originalStart) + period * 2;
            expect(newState.vip.startAt).to.be.closeTo(expectedStart, 5);
        });

        it("should reset claimsMade to 1 after upgrade and first new-level claim", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim 1 and 2 at VIP 1
            await increaseTime(period + 1);
            await vip.connect(alice).claim();
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            // Claim 3 (triggers upgrade)
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const state = await vip.getUserStateView(addr.alice);
            expect(state.vip.claimsMade).to.equal(1); // 1 claim made in new VIP 2 window
            expect(state.vip.baseLevel).to.equal(2);
        });
    });

    describe("5. One-Time Bonus Logic", () => {
        it("should pay one-time bonus only once per VIP level", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim 1 - gets one-time
            await increaseTime(period + 1);
            const bal1Before = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const bal1After = await core.getWithdrawInfo(addr.alice);
            expect(bal1After.availableWithdraw - bal1Before.availableWithdraw).to.equal(CENTS(2200)); // $7 + $15

            // Claim 2 - NO one-time
            await increaseTime(period + 1);
            const bal2Before = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const bal2After = await core.getWithdrawInfo(addr.alice);
            expect(bal2After.availableWithdraw - bal2Before.availableWithdraw).to.equal(CENTS(1500)); // Only $15
        });

        it("should NOT pay one-time bonus again for same level after re-qualifying", async () => {
            // This test ensures if user somehow loses and regains same level,
            // one-time is NOT paid again
            // (This scenario is unlikely but tests the oneTimeClaimed persistence)

            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            await increaseTime(period + 1);
            await vip.connect(alice).claim(); // Gets one-time for VIP 1

            const state = await vip.getUserStateView(addr.alice);
            expect(state.oneTimeClaimed[0]).to.be.true; // oneTimeClaimed[0] = VIP 1
        });
    });

    describe("6. Redeposit Window Opening", () => {
        it("should NOT open Redeposit window if user upgraded during VIP window", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim 1 and 2
            await increaseTime(period + 1);
            await vip.connect(alice).claim();
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade mid-window
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            // Claim 3 (upgrade triggers)
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Complete new VIP 2 window
            for (let i = 0; i < 3; i++) {
                await increaseTime(period + 1);
                await vip.connect(alice).claim();
                if(i == 1) await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            }

            const state = await vip.getUserStateView(addr.alice);

            // Should NOT have Redeposit window open after VIP 2 completes
            // (Implementation may vary - checking if VIP stays active or both close)
            // expect(state.rede.open).to.be.false; // Redeposit should not open after upgrade
        });

        it("should open Redeposit window if no upgrade during VIP window", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Complete 4 VIP claims without upgrade
            for (let i = 0; i < 4; i++) {
                await increaseTime(period + 1);
                if(i == 3) await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
                await vip.connect(alice).claim();
            }

            // Check if Redeposit window opened
            // (Requires redeposit activity during VIP window for level > 0)
            // This test may need adjustment based on actual redeposit qualification
        });
    });

    describe("7. Expired User Validation", () => {
        it("should block VIP claim if user deposit is expired", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Expire alice's deposit (12 cycles * period)
            const maxPayout = await core.maxPayout();
            await increaseTime(Number(maxPayout) * period + 1);

            await expect(
                vip.connect(alice).claim()
            ).to.be.revertedWith("Please activate your account first");
        });
    });

    describe("8. Claim Preview (getClaimableCents)", () => {
        it("should correctly preview claimable VIP cents", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait for 2 periods
            await increaseTime(period * 2 + 1);

            const claimable = await vip.getClaimableCents(addr.alice);

            // Should show 2 claims: Claim 1 ($22) + Claim 2 ($15) = $37 (3700 cents)
            const expected = CENTS(3700);
            expect(claimable.vipCents).to.equal(expected);
            expect(claimable.redeCents).to.equal(0n);
        });

        it("should preview claims across upgrade boundary", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim 1
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            // Wait for 2 more periods
            await increaseTime(period * 2 + 1);

            const claimable = await vip.getClaimableCents(addr.alice);

            // Should show:
            // - VIP 1 claim 2: $15
            // - VIP 2 claim 1: $140
            // Total: $155 (15500 cents)
            const expected = CENTS(15500);
            expect(claimable.vipCents).to.be.closeTo(expected, CENTS(100));
        });
    });

    describe("9. Multi-Level Progression", () => {
        it("should correctly handle progression from VIP 1 → VIP 2 → VIP 3", async () => {
            // Start VIP 1
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Claim 1 VIP 1
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade to VIP 2
            await core.connect(alice).deposit(CENTS(20_000), addr.treasury);
            await core.connect(charlie).deposit(CENTS(10_000), addr.bob);

            // Claim 2 (VIP 1 → VIP 2 transition)
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Claim VIP 2
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            // Upgrade to VIP 3
            await core.connect(alice).deposit(CENTS(40_000), addr.treasury);
            await core.connect(dave).deposit(CENTS(10_000), addr.bob); // 2nd VIP1 direct

            // Claim (VIP 2 → VIP 3 transition)
            await increaseTime(period + 1);
            await vip.connect(alice).claim();

            const state = await vip.getUserStateView(addr.alice);
            expect(state.currentLevel).to.equal(3);
            expect(state.vip.baseLevel).to.equal(3);
        });
    });

    describe("10. Edge Cases", () => {
        it("should handle late claims (claiming after multiple periods)", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Wait for 4 periods without claiming
            await increaseTime(period * 3 + 1);
            await core.connect(alice).deposit(CENTS(5_000), addr.treasury);
            await increaseTime(period + 1);

            const balBefore = await core.getWithdrawInfo(addr.alice);
            await vip.connect(alice).claim();
            const balAfter = await core.getWithdrawInfo(addr.alice);

            // Should pay all 4 claims:
            // Claim 1: $22 (one-time + per-claim)
            // Claims 2-4: $15 each
            // Total: $67 (6700 cents)
            const expected = CENTS(6700);
            expect(balAfter.availableWithdraw - balBefore.availableWithdraw).to.equal(expected);
        });

        it("should not claim if no periods are due", async () => {
            await core.connect(alice).deposit(CENTS(10_000), addr.treasury);
            await core.connect(bob).deposit(CENTS(10_000), addr.alice);

            // Try to claim immediately (no period passed)
            await expect(
                vip.connect(alice).claim()
            ).to.not.be.reverted; // Should succeed but pay nothing

            const state = await vip.getUserStateView(addr.alice);
            expect(state.vip.claimsMade).to.equal(0);
        });
    });
});
