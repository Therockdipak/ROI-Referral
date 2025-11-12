import { expect } from "chai";
import { Contract, Signer } from "ethers";
import hre from "hardhat";
import {parseUnits} from "viem";

// @ts-ignore

const { ethers, network } = hre;

const CENTS = (n: number) => ethers.toBigInt(n);

async function setNextTimestamp(ts: number) {
    await network.provider.send("evm_setNextBlockTimestamp", [ts]);
    await network.provider.send("evm_mine");
}
async function increaseTo(ts: number) {
    const now = (await ethers.provider.getBlock("latest")).timestamp;
    if (ts > now) await setNextTimestamp(ts);
}

describe("VIP: VIP1 → upgrade at day 8 → VIP2", () => {
    let usdt: Contract;
    let core: Contract; // AMZToken
    let vip: Contract;  // VIPModule
    let U: Signer, D: Signer, T1: Signer, T2: Signer, TREAS: Signer;
    let addr: Record<string, string>;

    const who = async (s: Signer) => s.getAddress();

    before(async () => {
        [U, D, T1, T2, TREAS] = (await ethers.getSigners()).slice(0, 5);
        addr = {
            U: await who(U),
            D: await who(D),
            T1: await who(T1),
            T2: await who(T2),
            TREAS: await who(TREAS),
        };

        // Deploy mock USDT
        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("Tether USD", "USDT", 18);
        await usdt.waitForDeployment();

        // Deploy core (AMZToken) and VIPModule
        const AMZ = await ethers.getContractFactory("AMZToken");
        core = await AMZ.deploy(await usdt.getAddress(), addr.TREAS);
        await core.waitForDeployment();

        const VIP = await ethers.getContractFactory("VIPModule");
        vip = await VIP.deploy(await core.getAddress());
        await vip.waitForDeployment();

        await (await core.setVipModule(await vip.getAddress())).wait();
    });

    async function firstDeposit(s: Signer, cents: number, ref: string) {
        await (await usdt.connect(U).mint(await s.getAddress(), parseUnits("1000000", 18))).wait();
        await (await usdt.connect(s).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
        await (await core.connect(s).deposit(CENTS(cents), ref)).wait();
    }
    async function redeDepositAllowed(s: Signer, cents: number) {
        // allowed rede ticket (100,200,400,...) to bump self plan
        await (await core.connect(s).deposit(CENTS(cents), addr.TREAS)).wait();
    }
    function parseClaims(rc: any) {
        const parsed = rc.logs
            .map((l: any) => { try { return vip.interface.parseLog(l); } catch { return null; } })
            .filter(Boolean) as any[];
        return parsed.filter(e => e.name === "ClaimCredit");
    }
    async function tables() {
        return vip.getAllLevelTables(); // { perClaimCents[], oneTimeCents[] }
    }
    async function viewState(a: string) {
        return vip.getUserStateView(a); // { currentLevel, vip:{open, startAt, baseLevel, claimsMade}, rede:{...} }
    }

    it("gets one VIP1 claim at boundary 1, then VIP2 from boundary 2 onward", async () => {
        // 1) Open VIP1 for U: U self $100, D first-deposit under U
        await firstDeposit(U, 10_000, addr.TREAS); // $100
        await firstDeposit(D, 10_000, addr.U);     // opens U's VIP window at L1

        const { period } = {
            period: Number(await core.rewardPeriod()),
        };

        const s0 = await viewState(addr.U);
        expect(s0.vip.open).to.eq(true);
        expect(Number(s0.vip.baseLevel)).to.eq(1);
        let vipStart = Number(s0.vip.startAt);

        // 2) After 8 days (80% of rewardPeriod), satisfy VIP2:
        //    - Self to $200
        //    - 1 direct who is VIP1 (make D → VIP1 by giving D a direct T1)
        //    - Team >= 2 (add T2 under D)
        const eightDaysOffset = Math.floor(period * 0.8);
        await increaseTo(vipStart + eightDaysOffset);

        await redeDepositAllowed(U, 20_000);      // self -> $200
        await firstDeposit(T1, 10_000, addr.D);   // makes D → VIP1
        await firstDeposit(T2, 10_000, addr.D);   // grows team to ≥2

        // 3) Boundary 1 claim: must pay VIP1 (one-time + per-claim at L1)
        await increaseTo(vipStart + period + 2);
        const tbl = await tables();
        const oneL1 = Number(tbl.oneTimeCents[1]);
        const perL1 = Number(tbl.perClaimCents[1]);
        const perL2 = Number(tbl.perClaimCents[2]);

        const rc1 = await (await vip.connect(U).claim()).wait();
        const evs1 = parseClaims(rc1);

        // Expect a VIP1 one-time credit (many impls tag one-time as isRede=true/slotIdx=1)
        const vip1One = evs1.find(e =>
            Number(e.args.level) === 1 && Number(e.args.cents) === oneL1
        );
        const vip1Per = evs1.find(e =>
            Number(e.args.level) === 1 && Number(e.args.cents) === perL1
        );
        console.log(evs1.map(e => ({ isRede: e.args.isRede, oneTime: e.args.oneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));
        expect(vip1One, "missing VIP1 one-time at boundary 1").to.exist;
        expect(vip1Per, "missing VIP1 per-claim at boundary 1").to.exist;

        let s1 = await viewState(addr.U);
        vipStart = Number(s1.vip.startAt);
        // expect(Number(s1.vip.claimsMade)).to.eq(1);
        // Level should now be considered L2 for future per-claims
        expect(Number(s1.currentLevel)).to.be.greaterThanOrEqual(2);

        // 4) Boundary 2 claim: should now pay VIP2 per-claim
        await increaseTo(vipStart + period * 2 + 2);
        const rc2 = await (await vip.connect(U).claim()).wait();
        const evs2 = parseClaims(rc2);

        const vip2Per = evs2.find(e =>
            Number(e.args.level) === 2 && Number(e.args.cents) === perL2
        );
        expect(vip2Per, "missing VIP2 per-claim at boundary 2").to.exist;

        const s2 = await viewState(addr.U);
        expect(Number(s2.vip.claimsMade)).to.eq(2);
        expect(Number(s2.currentLevel)).to.be.greaterThanOrEqual(2);
    });

});
