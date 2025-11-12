import { expect } from "chai";
import { Contract, Signer } from "ethers";
import { parseUnits } from "ethers";
import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

// @ts-ignore
const ethers = hre.ethers;

async function increaseTime(seconds: bigint) {
    await ethers.provider.send("evm_increaseTime", [Number(seconds)]);
    await ethers.provider.send("evm_mine", []);
}
const toWei = (n: number | string, dec = 18) => ethers.parseUnits(String(n), dec);

const addr = async (s: any) => ("getAddress" in s ? await s.getAddress() : s.address);


describe("AMZToken – early deposit (2d) + 100+50 first deposit layering", () => {
    let owner: Signer, alice: Signer, treasury: Signer, referrer: Signer;
    let usdt: Contract, amz: Contract;

    // handy getters
    const addr = async (s: Signer) => await s.getAddress();

    beforeEach(async () => {
        [owner, alice, treasury, referrer] = await ethers.getSigners();

        // Deploy mock USDT
        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("USDTMock", "USDT", 18);
        await usdt.waitForDeployment();

        // Deploy AMZToken (uses 18-decimal usdt in your contract)
        const AMZ = await ethers.getContractFactory("AMZToken");
        amz = await AMZ.deploy(await usdt.getAddress(), await addr(treasury));
        await amz.waitForDeployment();

        // Fund Alice with USDT and approve
        const big = parseUnits("1000000", 18); // plenty
        await usdt.mint(await addr(alice), big);
        await usdt.connect(alice).approve(await amz.getAddress(), big);
    });

    it("allows first deposit of 100 with bundled +50; then after 4th claim the $50 tranche starts; and 2-day-early deposit works", async () => {
        const DAY = await amz.DAY();                 // 60 (since 1 minutes)
        const rewardPeriod = await amz.rewardPeriod(); // 10 * DAY
        const twoDays = DAY * 2n;

        // ---- 1) First deposit (100 USD cents) with referrer
        const baseCents = 10_000n; // $100
        const ref = await addr(referrer);

        // Deposit at phase 0 – contract internally pulls 1.5x USDT and mints 80% tokens, but keeps baseUSDCents = 10000
        await amz.connect(alice).deposit(baseCents, ref);

        // Sanity check base set
        const user0 = await amz.getUser(await addr(alice));
        expect(user0[0]).to.equal(true);          // hasPlan
        expect(user0[1]).to.equal(baseCents);     // baseUSDCents = 10000
        expect(user0[2]).to.equal(1);             // nextPhase = 1 (half is next in the cycle)
        // baseTranche/halfTranche/quarterTranche views:
        // user0[3], user0[4], user0[5] are TrancheView tuples
        let baseTranche = user0[3];
        let halfTranche = user0[4];
        let quarterTranche = user0[5];

        // Initially only base tranche amount should be set by _evaluateVIP(phase=0)
        expect(baseTranche.amountUSDCents).to.equal(baseCents);
        expect(halfTranche.amountUSDCents).to.equal(0);
        expect(quarterTranche.amountUSDCents).to.equal(0);

        // ---- 2) Make claims at 10/20/30 minutes (3 claims)
        // Claim #1 (t=+10m)
        await increaseTime(rewardPeriod);
        await amz.connect(alice).claimAll();

        // Claim #2 (t=+20m)
        await increaseTime(rewardPeriod);
        await amz.connect(alice).claimAll();

        // Claim #3 (t=+30m)
        await increaseTime(rewardPeriod);
        await amz.connect(alice).claimAll();

        // Check that half is still inactive before 4th claim (payoutsMade for half is 0)
        let userA = await amz.getUser(await addr(alice));
        baseTranche = userA[3];
        halfTranche = userA[4];
        expect(Number(baseTranche.payoutsMade)).to.equal(3);
        expect(Number(halfTranche.payoutsMade)).to.equal(0);

        // ---- 3) 4th claim (t=+40m): should activate $50 tranche (half)
        await increaseTime(rewardPeriod);
        await amz.connect(alice).claimAll();

        // After the 4th claim, contract code activates half tranche & resets global claim counter.
        let userB = await amz.getUser(await addr(alice));
        baseTranche = userB[3];
        halfTranche = userB[4];

        // Base paid 4 so far; half was just activated (0 payouts yet), and is active
        expect(Number(baseTranche.payoutsMade)).to.equal(4);
        expect(halfTranche.active).to.equal(true);
        expect(Number(halfTranche.payoutsMade)).to.equal(0);

        // ---- 4) Now 3 more claims at 50/60/70 minutes
        // #5 (t=+50m)
        await increaseTime(rewardPeriod);
        await amz.connect(alice).claimAll();

        // #6 (t=+60m)
        await increaseTime(rewardPeriod);
        await amz.connect(alice).claimAll();

        // #7 (t=+70m)
        await increaseTime(rewardPeriod);
        await amz.connect(alice).claimAll();

        // Now base should be 7 payouts, half should be 3 payouts; quarter untouched
        let userC = await amz.getUser(await addr(alice));
        baseTranche = userC[3];
        halfTranche = userC[4];
        quarterTranche = userC[5];

        expect(Number(baseTranche.payoutsMade)).to.equal(7);
        expect(Number(halfTranche.payoutsMade)).to.equal(3);
        expect(Number(quarterTranche.payoutsMade)).to.equal(0);

        // ---- 5) Early deposit test (2-day early allowed)
        // For phase gating, the contract checks `lastDepositAt + 4*rewardPeriod` with a 2-day early window.
        // We’ll use a FRESH user (Bob) to isolate the boundary.
        const [, , , , bob] = await ethers.getSigners();
        await usdt.mint(await addr(bob), parseUnits("1000000", 18));
        await usdt.connect(bob).approve(await amz.getAddress(), parseUnits("1000000", 18));

        // Bob first deposit (phase 0, base 100)
        await amz.connect(bob).deposit(10_000n, await addr(referrer));
        const u0 = await amz.getUserFull(await addr(bob));
        const lastDepositAt = u0[2] as bigint; // uint256 lastDepositAt
        const rp = (await amz.rewardPeriod()) as bigint;

        // Target second deposit time window boundary:
        // allowed at: lastDepositAt + 4*rp - 2*DAY
        const boundary = lastDepositAt + (4n * rp) - (2n * DAY);
        const cycleEnd      = lastDepositAt + 4n * rp; // end of 4 steps (40 days)
        const earliest      = cycleEnd - 2n * DAY;       // first allowed timestamp

        await time.setNextBlockTimestamp(Number(earliest - 1n));
        // await ethers.provider.send("evm_mine", []);

        // Move to JUST BEFORE boundary (1 sec before): expect revert "early deposit"
        // const nowBlock = await ethers.provider.getBlock("latest");
        // const now = BigInt(nowBlock!.timestamp);
        // if (now < boundary - 1n) {
        //     await increaseTime((boundary - 1n) - now);
        // }


        // Try to deposit half early (should revert: still > 2 days early)
        await expect(
            amz.connect(bob).deposit(5_000n, await addr(referrer))
        ).to.be.revertedWith("too early (can deposit 2 days before due)");

        // Advance 1 second to EXACT boundary (allowed now)
        await time.setNextBlockTimestamp(Number(earliest));

        // Now deposit half should SUCCEED
        await amz.connect(bob).deposit(5_000n, await addr(referrer));

        // Verify Bob’s half tranche amount is set
        const ub = await amz.getUser(await addr(bob));
        const bobHalf = ub[4];
        expect(bobHalf.amountUSDCents).to.equal(5_000n);
        expect(bobHalf.active).to.equal(true);
    });

    it("blocks claims for ~12 days when depositing 2 days early, then allows claim", async () => {
        const [deployer, alice, referrer] = await ethers.getSigners();

        // Deploy mock USDT (18 decimals for simplicity)
        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("USDTMock", "USDT", 18);

        // Deploy AMZToken (your contract)
        const AMZ = await ethers.getContractFactory("AMZToken");
        const amz = await AMZ.deploy(await addr(usdt), await addr(deployer));

        // Mint USDT to alice & approve AMZ
        await usdt.mint(await addr(alice), toWei("100000", 18));
        await usdt.connect(alice).approve(await addr(amz), ethers.MaxUint256);

        // Read chain timing settings from the contract (so tests are robust)
        const DAY = (await amz.DAY()) as bigint;                 // 1 minutes in your dev config
        const rp  = (await amz.rewardPeriod()) as bigint;        // 10 * DAY by default
        const WINDOW = 2n * DAY;                                 // early deposit window (2 days)
        const MAX = await amz.MAX_PAYOUTS();                     // 4

        // 1) First deposit — base $100 (10_000 cents)
        await amz.connect(alice).deposit(10_000n, await addr(referrer));

        // Pull user timing
        const u0Full = await amz.getUserFull(await addr(alice));
        const lastDepositAt = u0Full[2] as bigint;               // uint256 lastDepositAt
        const cycleEnd      = lastDepositAt + 4n * rp;           // end of 4-step cycle
        const earliest      = cycleEnd - WINDOW;                 // first allowed early deposit time

        // Move to EXACTLY the earliest time
        await time.setNextBlockTimestamp(Number(earliest));
        // await time.mine();

        // 2) Early deposit for HALF tranche ($50 = 5_000 cents)
        await amz.connect(alice).deposit(5_000n, await addr(referrer));

        // Contract should schedule claims to start **from due day**:
        // nextClaimAt must be at (cycleEnd + rewardPeriod), NOT (now + rp).
        const u1Full = await amz.getUserFull(await addr(alice));
        const nextClaimAt = u1Full[6] as bigint;

        const expectedNext = cycleEnd + rp; // "12 days" after the early deposit: 2d (to reach cycleEnd) + 10d (rp)
        expect(nextClaimAt).to.equal(expectedNext);

        // 3) Before that instant, claiming should revert "nothing due"
        await time.setNextBlockTimestamp(Number(expectedNext - 1n));
        // await time.mine();

        await expect(amz.connect(alice).claimAll()).to.be.revertedWith("nothing due");

        // 4) At that instant, claim should work
        await time.setNextBlockTimestamp(Number(expectedNext));
        // await time.mine();

        // Now claim should succeed (some tokens paid out)
        await expect(amz.connect(alice).claimAll()).to.not.be.reverted;

        // Double-check pending before/after around that boundary
        // (Optional) you can assert pendingAllRewardsTokens > 0 after due
        const pendingAfter = await amz.pendingAllRewardsTokens(await addr(alice));
        expect(pendingAfter[0]).to.equal(0n); // because we just claimed at due boundary
    });

    it("drives 100 -> 50 -> 25 -> 200 deposit cycle with claims only when due", async () => {
        const [deployer, bob, referrer] = await ethers.getSigners();

        // Deploy mock USDT and AMZ
        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("USDTMock", "USDT", 18);
        const AMZ = await ethers.getContractFactory("AMZToken");
        const amz = await AMZ.deploy(await addr(usdt), await addr(deployer));

        // Fund & approve
        await usdt.mint(await addr(bob), toWei("100000", 18));
        await usdt.connect(bob).approve(await addr(amz), ethers.MaxUint256);

        const DAY = (await amz.DAY()) as bigint;
        const rp  = (await amz.rewardPeriod()) as bigint; // 10 * DAY
        const WINDOW = 2n * DAY;

        // === STEP A: First deposit ($100 base)
        await amz.connect(bob).deposit(10_000n, await addr(referrer));
        let u = await amz.getUserFull(await addr(bob));
        let lastDepositAt = u[2] as bigint;
        let cycleEnd      = lastDepositAt + 4n * rp;
        let earliest      = cycleEnd - WINDOW;

        // Claim 4 times (each 10 days)
        for (let i = 0; i < 4; i++) {
            const nextClaimAt = (await amz.getUserFull(await addr(bob)))[6] as bigint;
            await time.setNextBlockTimestamp(Number(nextClaimAt));
            // await time.mine();
            await expect(amz.connect(bob).claimAll()).to.not.be.reverted;
        }

        // === STEP B: Deposit $50 (half)
        // Respect the early window rule: let’s do it exactly at earliest
        u = await amz.getUserFull(await addr(bob));
        lastDepositAt = u[2] as bigint;
        cycleEnd      = lastDepositAt + 4n * rp;
        earliest      = cycleEnd - WINDOW;

        await time.setNextBlockTimestamp(Number(earliest));
        // await time.mine();

        await amz.connect(bob).deposit(5_000n, await addr(referrer));

        // After this early deposit, claim must start after 12 days (due day + rp)
        {
            const uHalf = await amz.getUserFull(await addr(bob));
            const nextClaimAt = uHalf[6] as bigint;
            const expectedNext = cycleEnd + rp;
            expect(nextClaimAt).to.equal(expectedNext);

            // Try 1 second before -> revert nothing due
            await time.setNextBlockTimestamp(Number(expectedNext - 1n));
            // await time.mine();
            await expect(amz.connect(bob).claimAll()).to.be.revertedWith("nothing due");

            // At due -> should succeed
            await time.setNextBlockTimestamp(Number(expectedNext));
            // await time.mine();
            await expect(amz.connect(bob).claimAll()).to.not.be.reverted;
        }

        // Claim 3 more times to complete this 40-day activation
        for (let i = 0; i < 3; i++) {
            const nextClaimAt = (await amz.getUserFull(await addr(bob)))[6] as bigint;
            await time.setNextBlockTimestamp(Number(nextClaimAt));
            // await time.mine();
            await expect(amz.connect(bob).claimAll()).to.not.be.reverted;
        }

        // === STEP C: Deposit $25 (quarter)
        // Let the $50 cycle fully complete before depositing $25
        u = await amz.getUserFull(await addr(bob));
        lastDepositAt = u[2] as bigint;
        cycleEnd      = lastDepositAt + 4n * rp;
        earliest      = cycleEnd - WINDOW;

        await time.setNextBlockTimestamp(Number(earliest));
        // await time.mine();

        await amz.connect(bob).deposit(2_500n, await addr(referrer));

        // Claims for quarter begin at (due day + rp) again if early
        {
            const uQ = await amz.getUserFull(await addr(bob));
            const nextClaimAt = uQ[6] as bigint;
            const expectedNext = cycleEnd + rp;
            expect(nextClaimAt).to.equal(expectedNext);

            await time.setNextBlockTimestamp(Number(expectedNext));
            // await time.mine();
            await expect(amz.connect(bob).claimAll()).to.not.be.reverted;

            // claim remaining 3 periods:
            for (let i = 0; i < 3; i++) {
                const nca = (await amz.getUserFull(await addr(bob)))[6] as bigint;
                await time.setNextBlockTimestamp(Number(nca));
                // await time.mine();
                await expect(amz.connect(bob).claimAll()).to.not.be.reverted;
            }
        }

        // === STEP D: Deposit $200 (base reset / upgrade)
        // Follow the same early rule if desired
        u = await amz.getUserFull(await addr(bob));
        lastDepositAt = u[2] as bigint;
        cycleEnd      = lastDepositAt + 4n * rp;
        earliest      = cycleEnd - WINDOW;

        await time.setNextBlockTimestamp(Number(earliest));
        // await time.mine();

        await amz.connect(bob).deposit(20_000n, await addr(referrer));

        // Should not be able to claim immediately before due boundary
        {
            const uBaseUp = await amz.getUserFull(await addr(bob));
            const nextClaimAt = uBaseUp[6] as bigint;
            const expectedNext = cycleEnd + rp;
            expect(nextClaimAt).to.equal(expectedNext);

            await time.setNextBlockTimestamp(Number(expectedNext - 1n));
            // await time.mine();
            await expect(amz.connect(bob).claimAll()).to.be.revertedWith("nothing due");

            // At due -> claim OK
            await time.setNextBlockTimestamp(Number(expectedNext));
            // await time.mine();
            await expect(amz.connect(bob).claimAll()).to.not.be.reverted;
        }
    });

});
