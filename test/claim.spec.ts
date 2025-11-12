import { expect } from "chai";
import hre from "hardhat";
import { Contract, Signer } from "ethers";
import {parseUnits} from "viem";

// @ts-ignore
const { ethers, network } = hre;

async function setNextTimestamp(ts: number) {
    await network.provider.send("evm_setNextBlockTimestamp", [ts]);
    await network.provider.send("evm_mine");
}
async function increaseTo(ts: number) {
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    if (ts > now) await setNextTimestamp(ts);
}
const CENTS = (n: number) => ethers.toBigInt(n);

describe("Early Deposit and 4th Claim Issues", () => {
    let usdt: Contract;
    let core: Contract;
    let vip: Contract;
    let period: number;

    let U: Signer, D: Signer, TREAS: Signer;
    let addr: Record<string, string>;

    beforeEach(async () => {
        [U, D, TREAS] = (await ethers.getSigners()).slice(0, 3);
        addr = {
            U: await U.getAddress(),
            D: await D.getAddress(),
            TREAS: await TREAS.getAddress(),
        };

        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("Tether USD", "USDT", 18);
        await usdt.waitForDeployment();

        const AMZ = await ethers.getContractFactory("AMZToken");
        core = await AMZ.deploy(await usdt.getAddress(), addr.TREAS);
        await core.waitForDeployment();

        const VIP = await ethers.getContractFactory("VIPModule");
        vip = await VIP.deploy(await core.getAddress());
        await vip.waitForDeployment();

        await (await core.setVipModule(await vip.getAddress())).wait();

        period = Number(await core.rewardPeriod());

        // Mint USDT to users
        await (await usdt.connect(U).mint(await U.getAddress(), parseUnits("1000000", 18))).wait();
        await (await usdt.connect(U).approve(await core.getAddress(), parseUnits("1000000", 18))).wait();
    });

    async function deposit(signer: Signer, cents: number, ref: string) {
        await (await core.connect(signer).deposit(CENTS(cents), ref)).wait();
    }

    async function getUserInfo(address: string) {
        return await core.getUser(address);
    }

    it("Test 1: Early phase 1 deposit should preserve claim schedule", async () => {
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        await increaseTo(now + 100);

        // Phase 0 deposit
        await deposit(U, 10_000, addr.TREAS);
        let info = await getUserInfo(addr.U);
        const phase0Time = Number(info.lastDepositAt);
        const firstClaimTime = phase0Time + period;

        console.log("Phase 0 deposit at:", phase0Time);
        console.log("First claim expected at:", firstClaimTime);

        // Claim 3 times
        for (let i = 1; i <= 3; i++) {
            await increaseTo(phase0Time + (period * i) + 1);
            await (await core.connect(U).claimAll()).wait();
            info = await getUserInfo(addr.U);
            console.log(`After claim ${i}:`, {
                claimCounts: info.baseTranche.payoutsMade,
                nextClaimAt: Number(info.nextClaimAt),
                lastDepositAt: Number(info.lastDepositAt)
            });
        }

        info = await getUserInfo(addr.U);
        console.log('info', info.baseTranche.payoutsMade)
        expect(info.baseTranche.payoutsMade).to.equal(3);
        const fourthClaimTime = Number(info.nextClaimAt);
        console.log("4th claim should be at:", fourthClaimTime);

        // Early deposit for phase 1 (10 days before cycle end)
        const cycleEnd = phase0Time + (period * 4);
        const earlyDepositTime = cycleEnd - period;

        console.log("Cycle ends at:", cycleEnd);
        console.log("Early deposit at:", earlyDepositTime);

        await increaseTo(earlyDepositTime);
        await deposit(U, 5_000, addr.TREAS); // Phase 1: half of base

        info = await getUserInfo(addr.U);
        console.log("After early phase 1 deposit:", {
            currentPhase: info.currentPhase,
            nextPhase: info.nextPhase,
            claimCounts: info.baseTranche.payoutsMade,
            nextClaimAt: Number(info.nextClaimAt),
            lastDepositAt: Number(info.lastDepositAt)
        });

        // The 4th claim should still be claimable at the original time
        await increaseTo(fourthClaimTime + 1);
        await (await core.connect(U).claimAll()).wait();

        info = await getUserInfo(addr.U);
        console.log("After 4th claim:", {
            claimCounts: info.baseTranche.payoutsMade,
            nextClaimAt: Number(info.nextClaimAt)
        });

        expect(info.baseTranche.payoutsMade).to.equal(4, "Should have completed 4 claims");
        expect(info.halfTranche.payoutsMade).to.equal(0, "Should have completed 0 claims");
        expect(info.lastDepositAt).to.equal(phase0Time + (period * 4), "Should have completed 0 claims");
        expect(info.nextClaimAt).to.be.eq(phase0Time + (period * 5) + 4, "Should have completed 0 claims");

        await increaseTo(phase0Time + (period * 5) + 5);
        await (await core.connect(U).claimAll()).wait();

        info = await getUserInfo(addr.U);
        console.log("After 5th claim:", {
            baseTrancheClaimCounts: info.baseTranche.payoutsMade,
            halfTrancheClaimCounts: info.halfTranche.payoutsMade,
            nextClaimAt: Number(info.nextClaimAt)
        });

        expect(info.baseTranche.payoutsMade).to.equal(5, "Should have completed 5 claims");
        expect(info.halfTranche.payoutsMade).to.equal(1, "Should have completed 0 claims");
        expect(info.lastDepositAt).to.equal(phase0Time + (period * 4), "Should have completed 0 claims");
    });

    it("Test 2: Multiple early deposits should maintain schedule integrity", async () => {
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        await increaseTo(now + 100);

        // Phase 0 deposit
        await deposit(U, 10_000, addr.TREAS);
        let info = await getUserInfo(addr.U);
        const phase0Time = Number(info.lastDepositAt);

        // Claim twice
        for (let i = 1; i <= 2; i++) {
            await increaseTo(phase0Time + (period * i) + 1);
            await (await core.connect(U).claimAll()).wait();
        }

        info = await getUserInfo(addr.U);
        expect(info.baseTranche.payoutsMade).to.equal(2);
        const thirdClaimTime = Number(info.nextClaimAt);

        // Early phase 1 deposit
        const cycleEnd = phase0Time + (period * 4);
        await increaseTo(phase0Time + (period * 3));
        await deposit(U, 5_000, addr.TREAS);

        // info = await getUserInfo(addr.U);
        // expect(info.baseTranche.payoutsMade).to.equal(3);
        expect(info.nextClaimAt).to.equal(phase0Time + (period * 3) + 2, "All 4 claims should complete");
        // Should still be able to claim at expected time
        await increaseTo(phase0Time + (period * 4) + 4);
        await (await core.connect(U).claimAll()).wait();

        info = await getUserInfo(addr.U);
        expect(info.baseTranche.payoutsMade).to.equal(4, "All 4 claims should complete");
        expect(info.halfTranche.payoutsMade).to.equal(0, "All 4 claims should complete");
        expect(info.quarterTranche.payoutsMade).to.equal(0, "All 4 claims should complete");
        expect(info.nextClaimAt).to.equal(phase0Time + (period * 5) + 5, "All 4 claims should complete");
        // Early phase 2 deposit
        await increaseTo(phase0Time + (period * 7));
        await deposit(U, 2_500, addr.TREAS); // Quarter
        info = await getUserInfo(addr.U);
        // 4th claim should still work
        await increaseTo(Number(info.nextClaimAt + 1n));
        await (await core.connect(U).claimAll()).wait();

        info = await getUserInfo(addr.U);
        expect(info.baseTranche.payoutsMade).to.equal(7, "All 4 claims should complete");
        expect(info.halfTranche.payoutsMade).to.equal(3, "All 4 claims should complete");
        expect(info.quarterTranche.payoutsMade).to.equal(0, "All 4 claims should complete");
    });

    it("Test 3: Verify nextClaimAt doesn't break after early deposit", async () => {
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        await increaseTo(now + 100);

        await deposit(U, 10_000, addr.TREAS);
        let info = await getUserInfo(addr.U);
        const phase0Time = Number(info.lastDepositAt);

        // Claim 3 times
        for (let i = 1; i <= 3; i++) {
            await increaseTo(phase0Time + (period * i) + 1);
            await (await core.connect(U).claimAll()).wait();
        }

        info = await getUserInfo(addr.U);
        const nextClaimBeforeDeposit = Number(info.nextClaimAt);

        // Early deposit
        const cycleEnd = phase0Time + (period * 4);
        await increaseTo(cycleEnd - period);
        await deposit(U, 5_000, addr.TREAS);

        info = await getUserInfo(addr.U);
        const nextClaimAfterDeposit = Number(info.nextClaimAt);

        console.log("nextClaimAt before early deposit:", nextClaimBeforeDeposit);
        console.log("nextClaimAt after early deposit:", nextClaimAfterDeposit);
        console.log("lastDepositAt after early deposit:", Number(info.lastDepositAt));

        // nextClaimAt should NOT have changed for phase 1/2 deposits with existing claims
        expect(nextClaimAfterDeposit).to.equal(
            nextClaimBeforeDeposit,
            "nextClaimAt should not change on early phase 1 deposit when claims are pending"
        );
    });

    it("Test 4: Claim timing after lastDepositAt update from early deposit", async () => {
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        await increaseTo(now + 100);

        await deposit(U, 10_000, addr.TREAS);
        let info = await getUserInfo(addr.U);
        const phase0Time = Number(info.lastDepositAt);

        // Make 2 claims
        for (let i = 1; i <= 2; i++) {
            await increaseTo(phase0Time + (period * i) + 1);
            await (await core.connect(U).claimAll()).wait();
        }

        const cycleEnd = phase0Time + (period * 4);

        // Early deposit
        await increaseTo(cycleEnd - period);
        await deposit(U, 5_000, addr.TREAS);

        info = await getUserInfo(addr.U);
        console.log("State after early deposit:", {
            lastDepositAt: Number(info.lastDepositAt),
            nextClaimAt: Number(info.nextClaimAt),
            claimCounts: info.claimCounts,
            currentPhase: info.currentPhase
        });

        // Try to claim remaining slots
        const claimTimes = [
            phase0Time + (period * 3),
            phase0Time + (period * 4)
        ];

        for (let i = 0; i < claimTimes.length; i++) {
            await increaseTo(claimTimes[i] + 1);
            const tx = await core.connect(U).claimAll();
            const receipt = await tx.wait();

            info = await getUserInfo(addr.U);
            console.log(`After claim ${i + 3}:`, {
                claimCounts: info.claimCounts,
                nextClaimAt: Number(info.nextClaimAt),
                success: receipt.status === 1
            });
        }

        info = await getUserInfo(addr.U);
        expect(info.baseTranche.payoutsMade).to.equal(4, "Should complete all 4 claims despite early deposit");
    });
});

describe("VIP Level 7 Claims Validation", () => {
    let usdt: Contract;
    let core: Contract;
    let vip: Contract;
    let period: number;

    let U: Signer, TREAS: Signer;
    let directs: Signer[] = [];
    let team: Signer[] = [];
    let addr: Record<string, string>;
    let signers: Signer[]
    beforeEach(async () => {
        signers = await ethers.getSigners();
        U = signers[0];
        TREAS = signers[1];

        // Need 6 directs for VIP7
        for (let i = 2; i < 8; i++) {
            directs.push(signers[i]);
        }

        // Need additional team members (7 total for VIP7)
        for (let i = 8; i < 15; i++) {
            team.push(signers[i]);
        }

        addr = {
            U: await U.getAddress(),
            TREAS: await TREAS.getAddress(),
        };

        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("Tether USD", "USDT", 18);
        await usdt.waitForDeployment();

        const AMZ = await ethers.getContractFactory("AMZToken");
        core = await AMZ.deploy(await usdt.getAddress(), addr.TREAS);
        await core.waitForDeployment();

        const VIP = await ethers.getContractFactory("VIPModule");
        vip = await VIP.deploy(await core.getAddress());
        await vip.waitForDeployment();

        await (await core.setVipModule(await vip.getAddress())).wait();

        period = Number(await core.rewardPeriod());
    });

    async function firstDeposit(signer: Signer, cents: number, ref: string) {
        const signerAddr = await signer.getAddress();
        await (await usdt.connect(TREAS).mint(signerAddr, parseUnits("1000000", 18))).wait();
        await (await usdt.connect(signer).approve(await core.getAddress(), parseUnits("1000000", 18))).wait();
        await (await core.connect(signer).deposit(CENTS(cents), ref)).wait();
    }

    async function state(a: string) {
        return vip.getUserStateView(a);
    }

    async function tables() {
        return vip.getAllLevelTables();
    }

    it("Test VIP Level 7: Should achieve level 7 and receive rewards", async () => {
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        await increaseTo(now + 100);

        const tbl = await tables();
        console.log("VIP7 Requirements:");
        console.log("  Self stake:", Number(tbl.selfCents[7]) / 100, "USD");
        console.log("  Direct VIP1s needed:", Number(tbl.directsVip1Min[7]));
        console.log("  Team members needed:", Number(tbl.teamMin[7]));
        console.log("  Per-claim reward:", Number(tbl.vipPerClaimCents[7]) / 100, "USD");
        console.log("  One-time reward:", Number(tbl.vipOneTimeCents[7]) / 100, "USD");

        // Step 1: U deposits $6400 (VIP7 self-stake requirement)
        await firstDeposit(U, 640_000, addr.TREAS);

        let s = await state(addr.U);
        console.log("\nAfter U's deposit:");
        console.log("  Self base cents:", Number(s.selfBaseCents));
        console.log("  Current level:", Number(s.currentLevel));

        // Step 2: Create 6 directs, each becoming VIP1
        for (let i = 0; i < 6; i++) {
            const directAddr = await directs[i].getAddress();
            await firstDeposit(directs[i], 10_000, addr.U); // Direct deposits $100

            // Give each direct a sub-direct to make them VIP1
            await firstDeposit(team[i], 10_000, directAddr);

            s = await state(addr.U);
            console.log(`\nAfter direct ${i + 1} becomes VIP1:`);
            console.log("  Directs count:", Number(s.directsFirst));
            console.log("  DirectsVIP1 count:", Number(s.directsVip1));
            console.log("  Team count:", Number(s.teamFirst));
            console.log("  Current level:", Number(s.currentLevel));
        }

        // Step 3: Add one more team member to reach team requirement (7 total)
        await firstDeposit(team[6], 10_000, await directs[0].getAddress());

        s = await state(addr.U);
        console.log("\nFinal eligibility check:");
        console.log("  Self base cents:", Number(s.selfBaseCents), ">=", Number(tbl.selfCents[7]));
        console.log("  DirectsVIP1:", Number(s.directsVip1), ">=", Number(tbl.directsVip1Min[7]));
        console.log("  Team total:", Number(s.teamFirst), ">=", Number(tbl.teamMin[7]));
        console.log("  Current level:", Number(s.currentLevel));

        expect(Number(s.currentLevel)).to.equal(7, "Should have reached VIP level 7");
        expect(s.vip.open).to.equal(true, "VIP window should be open");
        expect(Number(s.vip.baseLevel)).to.equal(1, "VIP window should be at level 7");

        // Step 4: Try to claim VIP7 rewards
        const vipStart = Number(s.vip.startAt);
        await increaseTo(vipStart + 1);

        const beforeClaim = await core.getWithdrawInfo(addr.U);
        console.log("\nBefore claim:");
        console.log("  Available withdraw:", Number(beforeClaim.availableWithdraw));

        await (await vip.connect(U).claim()).wait();

        const afterClaim = await core.getWithdrawInfo(addr.U);
        console.log("\nAfter claim:");
        console.log("  Available withdraw:", Number(afterClaim.availableWithdraw));

        s = await state(addr.U);
        console.log("  Claims made:", Number(s.vip.claimsMade));
        console.log("  One-time claimed:", s.vip.oneTimeClaimed);

        const expectedOneTime = Number(tbl.vipOneTimeCents[7]);
        const expectedPerClaim = Number(tbl.vipPerClaimCents[7]);
        const totalExpected = expectedOneTime + expectedPerClaim;

        expect(Number(afterClaim.availableWithdraw)).to.be.greaterThan(
            Number(beforeClaim.availableWithdraw),
            "Should have received VIP7 rewards"
        );

        expect(Number(afterClaim.availableWithdraw) - Number(beforeClaim.availableWithdraw)).to.equal(
            totalExpected,
            `Should have received ${totalExpected} cents (${expectedOneTime} one-time + ${expectedPerClaim} per-claim)`
        );

        expect(Number(s.vip.claimsMade)).to.equal(1, "Should have made 1 claim");
        expect(s.vip.oneTimeClaimed).to.equal(true, "One-time should be claimed");
    });

    it("Test VIP Level 1-7: All levels should be achievable", async () => {
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        await increaseTo(now + 100);

        const tbl = await tables();

        // Test each level from 1 to 7
        for (let level = 1; level <= 7; level++) {
            console.log(`\n=== Testing VIP Level ${level} ===`);

            const selfReq = Number(tbl.selfCents[level]);
            const directsReq = Number(tbl.directsMin[level]);
            const directsVip1Req = Number(tbl.directsVip1Min[level]);
            const teamReq = Number(tbl.teamMin[level]);

            console.log("Requirements:");
            console.log("  Self:", selfReq / 100, "USD");
            console.log("  Directs:", directsReq);
            console.log("  DirectsVIP1:", directsVip1Req);
            console.log("  Team:", teamReq);

            // Create a fresh user for each level test
            const testUser = directs[level - 1];
            const testUserAddr = await testUser.getAddress();

            // Meet self-stake requirement
            await firstDeposit(testUser, selfReq, addr.TREAS);

            // Meet directs requirement
            for (let i = 0; i < Math.max(directsReq, directsVip1Req); i++) {
                const direct = team[i];
                const directAddr = await direct.getAddress();
                await firstDeposit(direct, 10_000, testUserAddr);

                // If we need VIP1 directs, make them VIP1
                if (i < directsVip1Req && level > 1) {
                    // Create a sub-team member for this direct
                    const subTeam = signers[15 + i];
                    await firstDeposit(subTeam, 10_000, directAddr);
                }
            }

            // Add more team members if needed
            const currentTeam = directsReq + directsVip1Req;
            for (let i = currentTeam; i < teamReq; i++) {
                const teamMember = signers[15 + i];
                await firstDeposit(teamMember, 10_000, await team[0].getAddress());
            }

            const s = await state(testUserAddr);
            console.log("Achieved:");
            console.log("  Level:", Number(s.currentLevel));
            console.log("  Self:", Number(s.selfBaseCents));
            console.log("  Directs:", Number(s.directsFirst));
            console.log("  DirectsVIP1:", Number(s.directsVip1));
            console.log("  Team:", Number(s.teamFirst));

            expect(Number(s.currentLevel)).to.be.gte(level, `Should achieve at least level ${level}`);
        }
    });

    it("Test _calcLevel loop: Should not skip level 1 check", async () => {
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        await increaseTo(now + 100);

        // User meets ONLY VIP1 requirements (not higher levels)
        await firstDeposit(U, 10_000, addr.TREAS); // $100 self-stake
        await firstDeposit(directs[0], 10_000, addr.U); // 1 direct

        let s = await state(addr.U);
        console.log("\nVIP1 Test:");
        console.log("  Self base:", Number(s.selfBaseCents));
        console.log("  Directs:", Number(s.directsFirst));
        console.log("  Current level:", Number(s.currentLevel));

        // This should be VIP1, not VIP0
        expect(Number(s.currentLevel)).to.equal(1, "Should achieve VIP level 1");
        expect(s.vip.open).to.equal(true, "VIP window should open for level 1");
    });
});
