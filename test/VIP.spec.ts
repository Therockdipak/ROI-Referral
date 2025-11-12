// test/vipModule.spec.ts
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
    if (ts <= now) return;
    await setNextTimestamp(ts);
}

describe("VIPModule integration (with AMZToken core)", () => {
    let usdt: Contract;
    let core: Contract;       // AMZToken
    let vip: Contract;        // VIPModule
    let owner: Signer, treasury: Signer, alice: Signer, bob: Signer, carol: Signer, dana: Signer, eve: Signer, frank: Signer, gabe: Signer;
    let ownerA: string, treasuryA: string, aliceA: string, bobA: string, carolA: string, danaA: string, eveA: string, frankA: string, gabeA: string;

    const CENTS = (n: number) => ethers.toBigInt(n); // inputs are already USD cents

    before(async () => {
        [owner, treasury, alice, bob, carol, dana, eve, frank, gabe] = await ethers.getSigners();
        ownerA    = await owner.getAddress();
        treasuryA = await treasury.getAddress();
        aliceA    = await alice.getAddress();
        bobA      = await bob.getAddress();
        carolA    = await carol.getAddress();
        danaA     = await dana.getAddress();
        eveA      = await eve.getAddress();
        frankA    = await frank.getAddress();
        gabeA     = await gabe.getAddress();

        // Deploy mock USDT (18 decimals to match AMZToken default)
        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("Tether USD", "USDT", 18);
        await usdt.waitForDeployment();

        // Deploy AMZToken core
        const AMZ = await ethers.getContractFactory("AMZToken");
        core = await AMZ.deploy(await usdt.getAddress(), treasuryA);
        await core.waitForDeployment();

        // Deploy VIPModule and link it
        const VIP = await ethers.getContractFactory("VIPModule");
        vip = await VIP.deploy(await core.getAddress());
        await vip.waitForDeployment();

        await (await core.connect(owner).setVipModule(await vip.getAddress())).wait();
    });

    function getPeriodAndMax() {
        return Promise.all([
            core.rewardPeriod().then((x: any) => Number(x)),
            core.maxPayout().then((x: any) => Number(x)),
        ]);
    }

    async function firstDeposit(signer: Signer, amountCents: number, ref: string) {
        // deposit(uint256 cents, address ref)
        await (await usdt.connect(owner).mint(await signer.getAddress(), parseUnits("1000000", 18))).wait();
        await (await usdt.connect(signer).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
        await (await core.connect(signer).deposit(CENTS(amountCents), ref)).wait();
    }
    async function allowedRedeDeposit(signer: Signer, amountCents: number) {
        // Any base (phase 0) amount from {100,200,400,800,1600,3200,6400} USD is allowed anytime
        // contract expects cents
        await (await core.connect(signer).deposit(CENTS(amountCents), treasuryA)).wait();
    }

    async function getUserStateView(addr: string) {
        // VIPModule view with windows and tables
        return vip.getUserStateView(addr);
    }

    async function getCoreUser(addr: string) {
        return core.getUser(addr);
    }

    it("VIP: upgrade mid-window → old salary lapses; new level starts at claim boundary (one-time + per-claim)", async () => {
        const [period] = await getPeriodAndMax();

        // A) Alice self base $100, link to sentinel (treasury)
        await firstDeposit(alice, 10_000, treasuryA); // $100
        // Bob is Alice's direct and makes first deposit => opens VIP1 for Alice
        await firstDeposit(bob, 10_000, aliceA);

        // Capture VIP start anchor
        let vAlice = await getUserStateView(aliceA);
        expect(vAlice.vip.open).to.eq(true);
        expect(vAlice.currentLevel).to.eq(1); // VIP1 opened
        const vipStart = Number(vAlice.vip.startAt);

        // B) Before first boundary, Alice upgrades base to $200 (VIP2 self requirement)
        await allowedRedeDeposit(alice, 20_000);

        // Bob must become VIP1 to satisfy Alice's directsVip1 >= 1, and team >= 2
        await firstDeposit(carol, 10_000, bobA); // makes Bob VIP1; increments Alice.directsVip1 + team
        console.log('Carol & Alice address', bobA, aliceA)
        // C) Move to boundary 1; claim
        await increaseTo(vipStart + (period * 2) + 1);

        // Read per-claim + onetime schedule
        const tables = await vip.getAllLevelTables();
        const perClaim1 = Number(tables.perClaimCents[1]);   // level 2
        const perClaim = Number(tables.perClaimCents[2]);   // level 2
        const oneTime1  = Number(tables.oneTimeCents[1]);
        const oneTime  = Number(tables.oneTimeCents[2]);

        const tx = await vip.connect(alice).claim();
        const rc = await tx.wait();

        // Check ClaimCredit events: we expect one-time (L2) then per-claim (L2)
        const claimEvents = rc!.logs
            .map(l => {
                try { return vip.interface.parseLog(l); } catch { return null; }
            })
            .filter(Boolean)
            .filter((e: any) => e!.name === "ClaimCredit") as any[];

        console.log(claimEvents.map(e => ({ isRede: e.args.isRede, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));


        // At least 2 credits for VIP path at boundary 1
        expect(claimEvents.length).to.be.greaterThanOrEqual(2);
        // Sum credited cents to Alice in this tx
        const sumCents = claimEvents.reduce((acc, e) => acc + Number(e.args.cents), 0);
        expect(sumCents).to.equal(perClaim + oneTime + perClaim1 + oneTime1);

        // Verify VIP window advanced to 1/4 and level is 2 now
        vAlice = await getUserStateView(aliceA);
        expect(vAlice.currentLevel).to.eq(2);
        expect(vAlice.vip.claimsMade).to.eq(1);
        expect(vAlice.vip.baseLevel).to.eq(2);
    });

    it("When 4 VIP claims finish without upgrade → open REDE window (level based on rede counts during VIP window)", async () => {
        const [period] = await getPeriodAndMax();

        // D) Dana path: Open VIP1 (self $100 + one direct Eve)
        await firstDeposit(dana, 10_000, treasuryA);
        await firstDeposit(eve,  10_000, danaA);

        let v = await getUserStateView(danaA);
        expect(v.vip.open).to.eq(true);
        const vipStart = Number(v.vip.startAt);
        const perClaimL1 = Number((await vip.getAllLevelTables()).perClaimCents[1]);

        // While Dana's VIP1 window is open, Eve performs a redeposit (allowed ticket)
        await allowedRedeDeposit(eve, 10_000);

        // Execute 4 VIP claims one-by-one at boundaries (no upgrade for Dana)
        for (let i = 1; i <= 4; i++) {
            await increaseTo(vipStart + period * i + 2);
            if(i == 4) {
                await allowedRedeDeposit(dana, 10_000/2);
            }
            const tx = await vip.connect(dana).claim();
            const rc = await tx.wait();
            // Ensure a VIP per-claim credit happened
            const events = rc!.logs
                .map(l => { try { return vip.interface.parseLog(l); } catch { return null; } })
                .filter(Boolean) as any[];
            const centsThisTx = events
                .filter(e => e.name === "ClaimCredit")
                .reduce((acc, e) => acc + Number(e.args.cents), 0);
            console.log(events.map(e => ({ isRede: e.args.isRede, isOneTime: e.args.isOneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));

            // per-claim cents for VIP1 (one-time only on first boundary)
            if (i === 1) {
                const oneTimeL1 = Number((await vip.getAllLevelTables()).oneTimeCents[1]);
                expect(centsThisTx).to.equal(perClaimL1 + oneTimeL1);
            } else {
                console.log('centsThisTx', centsThisTx, perClaimL1)
                expect(centsThisTx).to.equal(perClaimL1);
            }
        }

        // After 4th claim, VIP closed and REDE should open at L1 (because Eve redeposited once)
        v = await getUserStateView(danaA);
        expect(v.vip.open).to.eq(false);
        expect(v.rede.open).to.eq(true);
        expect(v.rede.baseLevel).to.eq(1);
        expect(v.rede.claimsMade).to.eq(0);
    });

    it("During REDE claim boundary: pay REDE first, then if upgraded, pay VIP (one-time + per-claim) and switch", async () => {
        const [period] = await getPeriodAndMax();

        // We continue with Dana from previous test where REDE is open at level 1.
        let v = await getUserStateView(danaA);
        expect(v.rede.open).to.eq(true);
        expect(v.rede.baseLevel).to.eq(1);
        const redeStart = Number(v.rede.startAt);

        // Upgrade Dana to VIP2 BEFORE the first rede boundary:
        // 1) self base to $200
        await allowedRedeDeposit(dana, 20_000);
        // 2) make Eve reach VIP1 (Eve gets a direct Frank)
        await firstDeposit(frank, 10_000, eveA);
        v = await getUserStateView(danaA);
        expect(v.rede.open).to.eq(true);
        expect(v.currentLevel).to.eq(2);
        console.log('frankA', frankA, danaA)
        // Move to REDE boundary 1 and claim
        await increaseTo(redeStart + period + 3);

        const tables = await vip.getAllLevelTables();
        const redePerClaimL1 = Number(tables.perClaimCents[1]); // old REDE level
        const vipPerClaimL2  = Number(tables.perClaimCents[2]);
        const vipOneTimeL2   = Number(tables.oneTimeCents[2]);

        const tx = await vip.connect(dana).claim();
        const rc = await tx.wait();

        // Extract ClaimCredit events; verify ordering & totals:
        const evs = rc!.logs
            .map(l => { try { return vip.interface.parseLog(l); } catch { return null; } })
            .filter(Boolean)
            .filter((e: any) => e.name === "ClaimCredit") as any[];

        // We expect at least: REDE per-claim (L1), VIP per-claim (L2), VIP one-time (L2)
        const centsList = evs.map(e => Number(e.args.cents));
        const total = centsList.reduce((a, b) => a + b, 0);
        console.log(evs.map(e => ({ isRede: e.args.isRede, isOneTime: e.args.oneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));
        expect(total).to.equal(redePerClaimL1 + vipPerClaimL2 + vipOneTimeL2);

        // State should now have switched to VIP window at L2 with 1/4 consumed
        v = await getUserStateView(danaA);
        expect(v.vip.open).to.eq(true);
        expect(v.vip.baseLevel).to.eq(2);
        expect(v.vip.claimsMade).to.eq(1);
        expect(v.rede.open).to.eq(false);
    });

    it("Claim gate: reverts after lastDepositAt + (max * period)", async () => {
        const [period, max] = await getPeriodAndMax();

        // Fresh user Gabe
        await firstDeposit(gabe, 10_000, treasuryA);
        // open VIP by giving one direct (not strictly needed for gate)
        await firstDeposit(bob, 10_000, gabeA);

        // Move BEYOND gate limit
        const u = await getCoreUser(gabeA);
        const lastDepositAt = Number(u[10]); // lastDepositAt
        await increaseTo(lastDepositAt + period * max + 60);

        await expect(vip.connect(gabe).claim()).to.be.revertedWith("Please activate your account first");
    });
});
