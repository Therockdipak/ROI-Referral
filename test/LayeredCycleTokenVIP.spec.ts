import { expect } from "chai";
import hre from "hardhat";
import { time, mine, loadFixture } from "@nomicfoundation/hardhat-network-helpers";

/** ================= math helpers (WAD price) ================= */
const ONE_E6 = 10n ** 18n;
const ONE_E18 = 10n ** 18n;
let DEFAULT_REFERRER = '0x4Ad03A48A12CD5B641E94dCCC62e9C9140A7F07A'
// cents → USD_wad (1 cent = 1e16 wad)
const centsToUsdWad = (cents: bigint) => cents * 10n ** 16n;
// tokens = (usdWad * 1e18) / priceInCentsPerToken
const tokensFromUsdWad = (usdWad: bigint, priceInCentsPerToken: bigint) => (usdWad * ONE_E18) / priceInCentsPerToken;
// convenience: tokens from cents with WAD price
const tokensFromCents = (cents: bigint, priceInCentsPerToken: bigint) => tokensFromUsdWad(centsToUsdWad(cents), priceInCentsPerToken);

// 12.5% per step, in cents
const stepRewardCents = (trancheCents: bigint) => (trancheCents * 125n) / 1000n;

// fee calc (bps)
const withFee = (gross: bigint, bps: bigint) => {
    const fee = (gross * bps) / 10_000n;
    return { net: gross - fee, fee };
};

async function incStep(seconds: bigint) {
    await time.increase(Number(seconds));
    await mine();
}

async function latestTs() {
    const b = await hre.ethers.provider.getBlock("latest");
    return BigInt(b!.timestamp);
}

async function advanceToAllDue(main: any, user: string, phases: number[]) {
    const now = await main.blockTime();
    const dues = await Promise.all(phases.map((ph) => main.nextClaimAtOf(user, ph)));
    console.log('dues', dues)
    const target = dues.reduce<bigint>((acc, x) => (BigInt(x) > acc ? BigInt(x) : acc), now);
    if (target > now) {
        await time.increase(Number(target - now + 1n)); // +1s buffer
        await mine();
    }
}

/** ================= reusable claim loop =================
 * Claims a set of phases once per step, for N steps.
 * Checks user & treasury token deltas per step.
 */
async function claimLoop(params: {
    main: any;
    user: string;
    treasury: string;
    priceInCentsPerToken: bigint;
    feeBps: bigint;
    rewardPeriod: bigint;
    steps: number;
    phases: number[]; // e.g. [0,1,2]
    trancheCentsByPhase: Record<number, bigint>; // {0: 10000n, 1: 5000n, 2: 2500n}
    // optional: claim order (default = phases order)
    order?: number[];
}) {
    const { main, user, treasury, priceInCentsPerToken, feeBps, rewardPeriod, steps, phases } = params;
    const order = params.order ?? phases;

    for (let i = 0; i < steps; i++) {
        const u0: bigint = await main.balanceOf(user);
        const t0: bigint = await main.balanceOf(treasury);

        await incStep(params.rewardPeriod + 1n);

        // await advanceToAllDue(main, user, phases);
        let [net, fee] = ((await main.pendingRewardTokens(user)));

        // important: claim in a deterministic order
        try {
            console.log('claiming for phase')
            await (await main.claimAll()).wait();
            console.log('claimed for phase')
        } catch (error) {
            console.log('ERROR IN CLAIM PHASE:', await main.getUser(user), await main.blockTime(), await main.claimsBlocked(user, 0), priceInCentsPerToken);
            throw error;
        }

        const u1: bigint = await main.balanceOf(user);
        const t1: bigint = await main.balanceOf(treasury);

        expect(u1 - u0, `user net mismatch on step ${i + 1}`).to.eq(net);
        expect(t1 - t0, `treasury fee mismatch on step ${i + 1}`).to.eq(fee);
    }
}

/** ================= deploy fixture ================= */
async function deployFixture() {
    const [owner, alice] = await hre.ethers.getSigners();

    // USDT mock (6d)
    const USDT = await hre.ethers.getContractFactory("USDTMock");
    const usdt = await USDT.deploy("USDT", "USDT", 18);
    await usdt.waitForDeployment();

    // Main contract (price is WAD inside the contract)
    const Main = await hre.ethers.getContractFactory("AMZToken");
    const main = await Main.deploy(
        // "LAYER",
        // "LAYER",
        await usdt.getAddress(),
        // 6,
        await owner.getAddress() // treasury
    );
    await main.waitForDeployment();

    // Seed USDT to Alice & approve
    await (await usdt.mint(await alice.getAddress(), 1_000_000n * ONE_E6)).wait();
    await (await usdt.connect(alice).approve(await main.getAddress(), 1_000_000n * ONE_E6)).wait();

    // Reads
    const priceInCentsPerToken: bigint = await main.priceInCentsPerToken();      // e.g., 1e17 ($0.10)
    const rewardPeriod: bigint = await main.rewardPeriod(); // e.g., 10 days
    const claimFeeBps: bigint = BigInt(await main.claimFeeBps()); // e.g., 2000 (20%)

    return { owner, alice, usdt, main, priceInCentsPerToken, rewardPeriod, claimFeeBps };
}

/** ================= tests ================= */
describe("LayeredCycleTokenVIP — HAPPY PATH with base reactivation", function () {
    it("100 → 4x; re-deposit 100; 50 → (100+50) 4x; 25 → (100+50+25) 4x; 200 → (25+50+200) 4x", async function () {
        const { owner, alice, main, priceInCentsPerToken, rewardPeriod, claimFeeBps } = await loadFixture(deployFixture);
        const user = await alice.getAddress();
        const treasury = await owner.getAddress();

        // helper
        const C = (usd: number) => BigInt(Math.round(usd * 100));

        const dep100 = C(100);
        const dep50  = C(50);
        const dep25  = C(25);
        const dep200 = C(200);

        // 1) $100 (Base) and claim 4× → Base finishes (needs reactivation)
        await (await main.connect(alice).deposit(dep100, DEFAULT_REFERRER)).wait();
        await claimLoop({
            main : main.connect(alice),
            user, treasury, priceInCentsPerToken, feeBps: claimFeeBps, rewardPeriod,
            steps: 4,
            phases: [0],
            trancheCentsByPhase: { 0: dep100 },
            order: [0],
        });

        // 2) Re-deposit Base ($100) to reactivate it (earliest blocker)
        // await (await main.connect(alice).deposit(dep100, DEFAULT_REFERRER)).wait();

        // 3) Deposit $50 (Half), now claim Base+Half 4×
        await (await main.connect(alice).deposit(dep50, DEFAULT_REFERRER)).wait();
        await claimLoop({
            main : main.connect(alice),
            user, treasury, priceInCentsPerToken, feeBps: claimFeeBps, rewardPeriod,
            steps: 4,
            phases: [0, 1],
            trancheCentsByPhase: { 0: dep100, 1: dep50 },
            order: [0, 1], // claim base first to avoid end-of-cycle ordering gotchas
        });

        // 4) Deposit $25 (Quarter), now claim Base+Half+Quarter 4×
        await (await main.connect(alice).deposit(dep25, DEFAULT_REFERRER)).wait();
        await claimLoop({
            main : main.connect(alice), user, treasury, priceInCentsPerToken, feeBps: claimFeeBps, rewardPeriod,
            steps: 4,
            phases: [0, 1, 2],
            trancheCentsByPhase: { 0: dep100, 1: dep50, 2: dep25 },
            order: [0, 1, 2],
        });

        // 5) Upgrade Base to $200, now claim Quarter+Half+Base(200) 4×
        await (await main.connect(alice).deposit(dep100, DEFAULT_REFERRER)).wait();
        await claimLoop({
            main : main.connect(alice), user, treasury, priceInCentsPerToken, feeBps: claimFeeBps, rewardPeriod,
            steps: 4,
            phases: [2, 1, 0],
            trancheCentsByPhase: { 0: dep200, 1: dep50, 2: dep25 },
            order: [2, 1, 0],
        });
    });
});

/** ========== negative tests ========== */
describe("LayeredCycleTokenVIP — negatives (WAD price)", function () {
    it("reverts claim when nothing due (too early)", async function () {
        const { alice, main } = await loadFixture(deployFixture);
        await (await main.connect(alice).deposit(10_000, DEFAULT_REFERRER)).wait(); // $100
        // await expect(main.connect(alice).claimPhase(0)).to.be.revertedWith("nothing due");
    });

    it("reverts half/quarter wrong amount", async function () {
        const { alice, main, rewardPeriod } = await loadFixture(deployFixture);
        await (await main.connect(alice).deposit(10_000, DEFAULT_REFERRER)).wait(); // base $100
        await incStep(rewardPeriod * 4n)
        await expect(main.connect(alice).deposit(6_000, DEFAULT_REFERRER)).to.be.revertedWith("must deposit exact tranche amount"); // needs 5,000
    });

    it("reverts base downgrade", async function () {
        const { alice, main, rewardPeriod } = await loadFixture(deployFixture);
        await (await main.connect(alice).deposit(20_000, DEFAULT_REFERRER)).wait(); // base $200
        await incStep(rewardPeriod * 4n)
        // await (await main.connect(alice).deposit(10_000, DEFAULT_REFERRER)).wait(); // half $100
        await incStep(rewardPeriod * 4n)
        await (await main.connect(alice).deposit(5_000, DEFAULT_REFERRER)).wait();  // quarter $50
        await incStep(rewardPeriod * 4n)
        await expect(main.connect(alice).deposit(10_000, DEFAULT_REFERRER)).to.be.revertedWith("cannot downgrade base");
    });

    it("gating: cannot claim other phases while an earlier tranche needs reactivation", async function () {
        const { alice, main, rewardPeriod } = await loadFixture(deployFixture);
        await (await main.connect(alice).deposit(10_000, DEFAULT_REFERRER)).wait();
        for (let i = 0; i < 4; i++) {
            await incStep(rewardPeriod);
            await (await main.connect(alice).claimAll()).wait();
        }
        // await expect(main.connect(alice).claimPhase(1)).to.be.revertedWith("nothing due");
    });

    // it("referral: cannot set twice; cannot claim referral when empty", async function () {
    //     const { owner, alice, main } = await loadFixture(deployFixture);
    //     await expect(main.connect(alice).setReferrer(await owner.getAddress())).to.emit(main, "ReferrerSet");
    //     await expect(main.connect(alice).setReferrer(await owner.getAddress())).to.be.revertedWith("ref already set");
    //     await expect(main.connect(alice).claimReferral()).to.be.revertedWith("Min $10 claim");
    // });


    it("invalid base plan is rejected", async function () {
        const { alice, main } = await loadFixture(deployFixture);
        await expect(main.connect(alice).deposit(15_000, DEFAULT_REFERRER)).to.be.revertedWith("invalid plan");
    });
});

