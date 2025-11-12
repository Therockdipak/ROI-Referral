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

// describe("VIPModule – full coverage with AMZToken core", () => {
//     let usdt: Contract;
//     let core: Contract;   // AMZToken
//     let vip: Contract;    // VIPModule
//     let signers: Signer[];
//     let A: Signer, D1: Signer, D2: Signer, T1: Signer, T2: Signer, X1: Signer, X2: Signer, X3: Signer, X4: Signer, X5: Signer, X6: Signer, X7: Signer;
//     let addr: Record<string, string>;
//
//     const who = async (s: Signer) => s.getAddress();
//
//     before(async () => {
//         signers = await ethers.getSigners();
//         [A, D1, D2, T1, T2, X1, X2, X3, X4, X5, X6, X7] = signers.slice(0, 12);
//         addr = {
//             A: await who(A),
//             D1: await who(D1),
//             D2: await who(D2),
//             T1: await who(T1),
//             T2: await who(T2),
//             X1: await who(X1),
//             X2: await who(X2),
//             X3: await who(X3),
//             X4: await who(X4),
//             X5: await who(X5),
//             X6: await who(X6),
//             X7: await who(X7),
//         };
//
//         const USDT = await ethers.getContractFactory("USDTMock");
//         usdt = await USDT.deploy("Tether USD", "USDT", 18);
//         await usdt.waitForDeployment();
//
//         const AMZ = await ethers.getContractFactory("AMZToken");
//         // constructor(address _usdt, address _treasury)
//         core = await AMZ.deploy(await usdt.getAddress(), addr.X7 /* treasury */);
//         await core.waitForDeployment();
//
//         const VIP = await ethers.getContractFactory("VIPModule");
//         vip = await VIP.deploy(await core.getAddress());
//         await vip.waitForDeployment();
//
//         await (await core.setVipModule(await vip.getAddress())).wait();
//     });
//
//     async function periodMax() {
//         const p = await core.rewardPeriod();
//         const m = await core.maxPayout();
//         return { period: Number(p), max: Number(m) };
//     }
//
//     // --- convenience helpers ---
//     async function firstDeposit(signer: Signer, amountCents: number, ref: string) {
//         await (await usdt.connect(A).mint(await signer.getAddress(), parseUnits("1000000", 18))).wait();
//         await (await usdt.connect(signer).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
//         await (await core.connect(signer).deposit(CENTS(amountCents), ref)).wait();
//     }
//     async function redeDepositAllowed(signer: Signer, amountCents: number) {
//         await (await core.connect(signer).deposit(CENTS(amountCents), addr.X7)).wait();
//     }
//     async function vipState(user: string) {
//         const s = await vip.getUserStateView(user);
//         return s; // {currentLevel, vip:{open,startAt,baseLevel,claimsMade}, rede:{open,startAt,baseLevel,claimsMade}}
//     }
//     async function tables() {
//         return vip.getAllLevelTables(); // {perClaimCents[], oneTimeCents[]}
//     }
//     function parseClaims(rc: any) {
//         const parsed = rc.logs
//             .map((l: any) => { try { return vip.interface.parseLog(l); } catch { return null; } })
//             .filter(Boolean) as any[];
//         return parsed.filter(e => e.name === "ClaimCredit");
//     }
//     function sumCents(events: any[]) {
//         return events.reduce((a, e) => a + Number(e.args.cents), 0);
//     }
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 0) sanity: open VIP1 (A needs one direct first deposit)
//     // ————————————————————————————————————————————————————————————————————————
//     it("opens VIP1 after A has a first-deposit direct", async () => {
//         // A self $100 (does not open VIP itself—VIP is about fresh business of directs)
//         await firstDeposit(A, 10_000, addr.X7);
//         // D1 first deposit under A → should open A's VIP1 window
//         await firstDeposit(D1, 10_000, addr.A);
//
//         const s = await vipState(addr.A);
//         expect(s.vip.open).to.eq(true);
//         expect(s.currentLevel).to.eq(1); // VIP1 by arrays you shared
//         expect(Number(s.vip.claimsMade)).to.eq(0);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 1) upgrade mid-window (between start and boundary) → old lapses on claim, new starts
//     // ————————————————————————————————————————————————————————————————————————
//     it("VIP mid-window upgrade: level switches at the first claim boundary (one-time + per-claim at new level)", async () => {
//         const { period } = await periodMax();
//         const s0 = await vipState(addr.A);
//         const vipStart = Number(s0.vip.startAt);
//
//         // Upgrade to VIP2 before boundary:
//         // - A self meets $200
//         const deep1 = await core.getDeepReferralStatus(addr.A);
//         expect(deep1.unlocked).to.be.eq(false);
//         await redeDepositAllowed(A, 20_000);
//         // - make A have a VIP1 direct (D1 must itself get a direct T1)
//         await firstDeposit(T1, 10_000, addr.D1);
//         // - ensure team count >= 2 (T2 under D1 as well)
//         await firstDeposit(T2, 10_000, addr.D1);
//
//         // At boundary 1, claim:
//         await increaseTo(vipStart + (period * 2) + 2);
//         const tbl = await tables();
//         const oneL2 = Number(tbl.oneTimeCents[2]);
//         const perL2 = Number(tbl.perClaimCents[2]);
//
//         const oneL1 = Number(tbl.oneTimeCents[1]);
//         const perL1 = Number(tbl.perClaimCents[1]);
//
//         const tx = await vip.connect(A).claim();
//         const rc = await tx.wait();
//         const evs = parseClaims(rc);
//
//         // Expect exactly the pair for VIP (one-time L2 + per-claim L2)
//         const gotOne = evs.find(e => e.args.oneTime === true  && Number(e.args.level) === 2 && Number(e.args.cents) === oneL2);
//         const gotPer = evs.find(e => e.args.oneTime === false && Number(e.args.level) === 2 && Number(e.args.cents) === perL2);
//         expect(gotOne, "missing VIP one-time L2").to.exist;
//         expect(gotPer, "missing VIP per-claim L2").to.exist;
//
//         const gotOne1 = evs.find(e => e.args.oneTime === true  && Number(e.args.level) === 1 && Number(e.args.cents) === oneL1);
//         const gotPer1 = evs.find(e => e.args.oneTime === false && Number(e.args.level) === 1 && Number(e.args.cents) === perL1);
//         expect(gotOne1, "missing VIP one-time L2").to.exist;
//         expect(gotPer1, "missing VIP per-claim L2").to.exist;
//         expect(sumCents(evs)).to.equal(oneL1 + perL1 + oneL2 + perL2);
//
//
//         const s1 = await vipState(addr.A);
//         expect(s1.currentLevel).to.eq(2);
//         expect(Number(s1.vip.baseLevel)).to.eq(2);
//         expect(Number(s1.vip.claimsMade)).to.eq(1);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 2) upgrade exactly at boundary time → should count for that boundary
//     // ————————————————————————————————————————————————————————————————————————
//     it("upgrade right before claim at boundary applies to that claim", async () => {
//         console.log('STARTS FROM HERE');
//
//         const { period } = await periodMax();
//         let s0 = await vipState(addr.A);
//         const start = Number(s0.vip.startAt);
//
//         // Travel to just before boundary 2, then perform the last requirement bump for L3
//         await increaseTo(start + period * 2 - 2);
//         // For L3: assume self $400; directsVip1 >=2; team >=3
//         await redeDepositAllowed(A, 40_000);
//         // make D2 another direct first-deposit under A, and make D2 VIP1 by giving it X1
//         await firstDeposit(D2, 10_000, addr.A);
//         await firstDeposit(X1, 10_000, addr.D2);
//         // add one more team member somewhere deep to satisfy team >=3
//         await firstDeposit(X2, 10_000, addr.D1);
//
//         // Now claim at boundary 2
//         await increaseTo(start + period * 4 + 1);
//         const tbl = await tables();
//         const oneL3 = Number(tbl.oneTimeCents[3]);
//         const perL3 = Number(tbl.perClaimCents[3]);
//         s0 = await vipState(addr.A);
//         console.log('S0', s0)
//         const tx = await vip.connect(A).claim();
//         const rc = await tx.wait();
//         const evs = parseClaims(rc);
//         console.log(evs.map(e => ({ isRede: e.args.isRede, oneTime: e.args.oneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));
//         const gotOne = evs.find(e => Number(e.args.level) === 3 && e.args.oneTime === true  && Number(e.args.cents) === oneL3);
//         const gotPer = evs.find(e => Number(e.args.level) === 3 && e.args.oneTime === false && Number(e.args.cents) === perL3);
//         expect(gotOne).to.exist;
//         expect(gotPer).to.exist;
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 3) 4 VIP claims with no upgrade → open rede track; level determined by rede counts between VIP claims 1..4
//     // ————————————————————————————————————————————————————————————————————————
//     it("after 4 VIP claims without further upgrade → REDE opens based on rede counts in VIP window", async () => {
//         // Spin a clean user B path to isolate
//         const [B, B_D, B_T] = signers.slice(12, 15);
//         const Baddr = await who(B), BD = await who(B_D), BT = await who(B_T);
//         // B opens VIP1
//         await firstDeposit(B, 10_000, addr.X7);
//         await firstDeposit(B_D, 10_000, Baddr);
//
//         const { period } = await periodMax();
//         let s = await vipState(Baddr);
//         const start = Number(s.vip.startAt);
//         const tbl = await tables();
//         const perL1 = Number(tbl.perClaimCents[1]);
//         const oneL1 = Number(tbl.oneTimeCents[1]);
//
//         // During VIP window, count a redeposit from BD (allowed ticket) and another team rede under BD
//         await redeDepositAllowed(B_D, 10_000); // unique rede direct
//         await firstDeposit(B_T, 10_000, BD);   // new first deposit creates team; optional for rede logic
//
//         // Claim 4 times
//         for (let i = 1; i <= 4; i++) {
//             await increaseTo(start + period * i + 3);
//             if(i == 4) {
//                 await redeDepositAllowed(B, 10_000/2);
//             }
//             const rc = await (await vip.connect(B).claim()).wait();
//             const evs = parseClaims(rc);
//             const total = sumCents(evs);
//             if (i === 1) {
//                 expect(total).to.equal(perL1 + oneL1);
//             } else {
//                 expect(total).to.equal(perL1);
//             }
//         }
//
//         s = await vipState(Baddr);
//         expect(s.vip.open).to.eq(false);
//         expect(s.rede.open).to.eq(true);
//         // Base level for rede should be at least 1 due to one unique rede direct in VIP window.
//         expect(Number(s.rede.baseLevel)).to.be.greaterThanOrEqual(1);
//         expect(Number(s.rede.claimsMade)).to.eq(0);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 4) duplicate redeposits from SAME wallet within same window should not double count
//     // ————————————————————————————————————————————————————————————————————————
//     it("rede counts are unique per-wallet within a window", async () => {
//         const [C, C_D] = signers.slice(15, 17);
//         const Caddr = await who(C), CD = await who(C_D);
//         await firstDeposit(C, 10_000, addr.X7);
//         await firstDeposit(C_D, 10_000, Caddr); // opens VIP
//
//         const s0 = await vipState(Caddr);
//         expect(s0.vip.open).to.eq(true);
//
//         // same redepositor makes multiple allowed rede deposits in VIP window
//         await redeDepositAllowed(C_D, 10_000);
//         await redeDepositAllowed(C_D, 20_000);
//         await redeDepositAllowed(C_D, 40_000);
//
//         const { period } = await periodMax();
//         // exhaust 4 vip claims
//         const start = Number((await vipState(Caddr)).vip.startAt);
//         for (let i = 1; i <= 4; i++) {
//             await increaseTo(start + period * i + 2);
//             if(i == 4) {
//                 await redeDepositAllowed(C, 10_000/2);
//             }
//             await (await vip.connect(C).claim()).wait();
//         }
//
//         const s1 = await vipState(Caddr);
//         expect(s1.rede.open).to.eq(true);
//         // with only one unique rede-direct, base rede level should be minimal (e.g., 1), not 3
//         expect(Number(s1.rede.baseLevel)).to.be.lessThanOrEqual(1);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 5) invalid rede amounts (e.g., 150 USD) are ignored for rede counts
//     // ————————————————————————————————————————————————————————————————————————
//     it("invalid redeposit ticket amounts do not count towards rede level", async () => {
//         const [D, Dd] = signers.slice(17, 19);
//         const Daddr = await who(D), DdA = await who(Dd);
//         await firstDeposit(D, 10_000, addr.X7);
//         await firstDeposit(Dd, 10_000, Daddr);
//
//         const s2 = await vipState(Daddr);
//         // invalid ticket
//         // await (await core.connect(Dd).deposit(CENTS(10_000/2), addr.X7)).wait();
//
//         const { period } = await periodMax();
//         const start = Number((await vipState(Daddr)).vip.startAt);
//         for (let i = 1; i <= 4; i++) {
//             await increaseTo(start + period * i + 1);
//             if(i == 4) {
//                 await redeDepositAllowed(D, 10_000/2);
//             }
//             await (await vip.connect(D).claim()).wait();
//         }
//         const s = await vipState(Daddr);
//         // no valid rede counts → either not open or minimal level
//         expect(s.rede.open).to.eq(false);
//         expect(Number(s.rede.baseLevel)).to.be.lessThanOrEqual(1);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 6) When both REDE and VIP are payable at the same boundary: pay REDE first, then VIP
//     // ————————————————————————————————————————————————————————————————————————
//     it("rede precedence: pay rede first then vip in same boundary if upgraded", async () => {
//         // Fresh E scenario
//         const [E, Ed, Ez] = signers.slice(19, 22);
//         const Eaddr = await who(E), EdA = await who(Ed);
//         await firstDeposit(E, 10_000, addr.X7);
//         await firstDeposit(Ed, 10_000, Eaddr);
//         const { period } = await periodMax();
//
//         // exhaust 4 VIP claims to open REDE
//         const start = Number((await vipState(Eaddr)).vip.startAt);
//         const tbl = await tables();
//         const perL1 = Number(tbl.perClaimCents[1]);
//         const oneL1 = Number(tbl.oneTimeCents[1]);
//
//         for (let i = 1; i <= 4; i++) {
//             await increaseTo(start + period * i + 1);
//             if(i == 4) {
//                 await redeDepositAllowed(E, 10_000/2);
//             }
//             await (await vip.connect(E).claim()).wait();
//         }
//         await redeDepositAllowed(Ed, 10_000);
//         let s = await vipState(Eaddr);
//         expect(s.rede.open).to.eq(true);
//
//         // BEFORE first rede boundary, make E eligible for VIP2 (so at boundary: rede + vip)
//         await redeDepositAllowed(E, 20_000);
//         await firstDeposit(Ez, 10_000, EdA); // makes Ed VIP1, lifting E's directsVip1
//
//         const redeStart = Number((await vipState(Eaddr)).rede.startAt);
//         await increaseTo(redeStart + period + 1);
//         const oneL2 = Number(tbl.oneTimeCents[2]);
//         const perL2 = Number(tbl.perClaimCents[2]);
//
//         const rc = await (await vip.connect(E).claim()).wait();
//         const evs = parseClaims(rc);
//         // expect three credits: REDE per-claim (L1), VIP one-time L2, VIP per-claim L2
//         const redePer = evs.find(e => e.args.isRede === true  && Number(e.args.level) === 1 && Number(e.args.cents) === perL1);
//         const vipOne = evs.find(e => e.args.oneTime === true  && Number(e.args.level) === 2 && Number(e.args.cents) === oneL2); // if your one-time emits isRede=true
//         const vipPer = evs.find(e => e.args.isRede === false &&  e.args.oneTime === false && Number(e.args.level) === 2 && Number(e.args.cents) === perL2);
//         expect(redePer, "missing REDE per-claim L1").to.exist;
//         expect(vipOne,  "missing VIP one-time L2").to.exist;
//         expect(vipPer,  "missing VIP per-claim L2").to.exist;
//
//         s = await vipState(Eaddr);
//         expect(s.vip.open).to.eq(true);
//         expect(Number(s.vip.claimsMade)).to.eq(1);
//         expect(s.rede.open).to.eq(false);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 7) Rede 4th claim: if still not upgraded, re-evaluate rede level from claims 1..4, then reset
//     // ————————————————————————————————————————————————————————————————————————
//     it("rede re-assignment at 4th claim if no VIP upgrade; window resets", async () => {
//         const [F, Fd1, Fd1d, Fd2, Fd2d] = signers.slice(22, 27);
//         const Faddr = await who(F), Fd1A = await who(Fd1), Fd2A = await who(Fd2);
//         // Open VIP1 for F, then finish to open REDE
//         await firstDeposit(F, 10_000, addr.X7);
//         await firstDeposit(Fd1, 10_000, Faddr);
//         const { period } = await periodMax();
//         const start = Number((await vipState(Faddr)).vip.startAt);
//         for (let i = 1; i <= 4; i++) {
//             await increaseTo(start + period * i + 1);
//             if(i == 4) {
//                 await redeDepositAllowed(F, 10_000/2);
//             }
//             await (await vip.connect(F).claim()).wait();
//         }
//         let s = await vipState(Faddr);
//         expect(s.rede.open).to.eq(false);
//
//         // introduce more unique rede directs for F (two uniques)
//         await redeDepositAllowed(Fd1, 10_000);
//         await firstDeposit(Fd2, 10_000, Faddr); // new direct (first deposit)
//         await redeDepositAllowed(Fd2, 10_000);
//
//         // Between rede claim 1..4, grow counts to lift level
//         const rstart = Number(s.rede.startAt);
//         // boundary 1
//         await increaseTo(rstart + period + 1);
//         await (await vip.connect(F).claim()).wait();
//
//         s = await vipState(Faddr);
//         expect(s.rede.open).to.eq(true);
//         // boundaries 2..4
//         for (let i = 2; i <= 4; i++) {
//             await increaseTo(rstart + period * i + 1);
//             await (await vip.connect(F).claim()).wait();
//         }
//
//         // After 4th rede claim, the level should be re-evaluated and window reset (closed or restarted)
//         s = await vipState(Faddr);
//         // Depending on your implementation you might close REDE and wait for next trigger,
//         // or reopen with baseLevel derived from last 1..4 rede window. We assert the re-assignment happened:
//         expect(Number(s.rede.claimsMade)).to.be.oneOf([0, 4]); // reset or rolled window
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 8) One-time exists in VIP only (not in REDE)
//     // ————————————————————————————————————————————————————————————————————————
//     it("one-time reward occurs in VIP only; REDE pays per-claim only", async () => {
//         const [G, Gd] = signers.slice(27, 29);
//         const Gaddr = await who(G);
//         const Gdaddr = await who(Gd);
//         await firstDeposit(G, 10_000, addr.X7);
//         await firstDeposit(Gd, 10_000, Gaddr); // open VIP
//         let s = await vipState(Gaddr);
//         const { period } = await periodMax();
//         const start = Number((await vipState(Gaddr)).vip.startAt);
//         await increaseTo(start + period + 1);
//         const rc1 = await (await vip.connect(G).claim()).wait();
//         const vipEvents = parseClaims(rc1);
//         expect(vipEvents.some(e => e.args.oneTime === true), "VIP one-time not found").to.eq(true);
//         // Finish VIP to open REDE
//         for (let i = 2; i <= 4; i++) {
//             await increaseTo(start + period * i + 1);
//             if(i == 4) {
//                 await redeDepositAllowed(G, 10_000/2);
//             }
//             await (await vip.connect(G).claim()).wait();
//         }
//         await redeDepositAllowed(Gd, 10_000);
//         s = await vipState(Gaddr);
//         expect(s.rede.open).to.eq(true);
//         const rstart = Number((await vipState(Gaddr)).rede.startAt);
//         await increaseTo(rstart + period + 1);
//         const rcR = await (await vip.connect(G).claim()).wait();
//         const redeEvents = parseClaims(rcR);
//         // Ensure no one-time flagged for REDE (i.e., no extra one-time credit beyond per-claim)
//         // This assertion assumes your one-time is emitted distinctly; if your code emits isRede=true for VIP one-time only,
//         // there should be exactly one credit in REDE at boundary 1.
//         const redeOneTimes = redeEvents.filter(e => Number(e.args.cents) > 0 && e.args.isRede === true && Number(e.args.slotIdx) === 1);
//         expect(redeOneTimes.length, "REDE should not award a one-time bonus").to.eq(1); // NOTE: If your REDE marks per-claim as isRede=true, change to .eq(1) per design
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 9) Activation gate: revert after lastDepositAt + (max * period)
//     // ————————————————————————————————————————————————————————————————————————
//     it("reverts with 'Please activate your account first' after the gate horizon", async () => {
//         const [H, Hd] = signers.slice(29, 31);
//         const Haddr = await who(H);
//         await firstDeposit(H, 10_000, addr.X7);
//         await firstDeposit(Hd, 10_000, Haddr);
//         const { period, max } = await periodMax();
//
//         const u = await core.getUser(Haddr); // tuple with lastDepositAt at index 10 in prev sketch
//         const lastDepositAt = Number(u[10]); // if index differs, adjust
//         await increaseTo(lastDepositAt + period * max + 5);
//         await expect(vip.connect(H).claim()).to.be.revertedWith("Please activate your account first");
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 10) VIP metrics count only first deposits of users (not redeposits)
//     // ————————————————————————————————————————————————————————————————————————
//     it("VIP upgrade ignores redeposits; requires fresh first-deposit business", async () => {
//         const [I, Id] = signers.slice(31, 33);
//         const Iaddr = await who(I);
//         await firstDeposit(I, 10_000, addr.X7);
//         await firstDeposit(Id, 10_000, Iaddr); // open VIP1
//
//         // Make Id redeposit allowed amounts (should not elevate I's VIP level to 2)
//         await redeDepositAllowed(Id, 20_000);
//         await redeDepositAllowed(Id, 40_000);
//
//         const s = await vipState(Iaddr);
//         expect(Number(s.currentLevel)).to.eq(1);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 11) Team counts any depth (grandchildren count)
//     // ————————————————————————————————————————————————————————————————————————
//     it("team depth: grandchildren contribute to teamMin", async () => {
//         const [J, Jd, Jgc1, Jgc2] = signers.slice(33, 37);
//         const Jaddr = await who(J), JdA = await who(Jd);
//         await firstDeposit(J, 10_000, addr.X7);
//         await firstDeposit(Jd, 10_000, Jaddr); // VIP1 opens for J
//
//         // grandchildren under Jd
//         await firstDeposit(Jgc1, 10_000, JdA);
//         await firstDeposit(Jgc2, 10_000, JdA);
//
//         // plus self bump to $200 to satisfy VIP2 self
//         await redeDepositAllowed(J, 20_000);
//
//         // make Jd reach VIP1 by giving it an extra direct
//         const [Jd2, Jd2d] = signers.slice(37, 39);
//         const Jd2A = await who(Jd2);
//         await firstDeposit(Jd2, 10_000, Jaddr);
//         await firstDeposit(Jd2d, 10_000, Jd2A);
//
//         const { period } = await periodMax();
//         const start = Number((await vipState(Jaddr)).vip.startAt);
//         await increaseTo(start + period + 2);
//         await (await vip.connect(J).claim()).wait();
//
//         const s = await vipState(Jaddr);
//         expect(Number(s.currentLevel)).to.be.greaterThanOrEqual(2);
//     });
//
//     // ————————————————————————————————————————————————————————————————————————
//     // 12) Uninterrupted schedule: once VIP/REDE starts, 4 claims progress; late claim still counts next boundary correctly
//     // ————————————————————————————————————————————————————————————————————————
//     it("schedule continuity: claiming late does not break the 4-claim cadence", async () => {
//         const [K, Kd] = signers.slice(39, 41);
//         const Kaddr = await who(K);
//         await firstDeposit(K, 10_000, addr.X7);
//         await firstDeposit(Kd, 10_000, Kaddr); // opens VIP1
//
//         const { period } = await periodMax();
//         const start = Number((await vipState(Kaddr)).vip.startAt);
//
//         // Skip boundary 1, claim at boundary 2 instead (late)
//         await increaseTo(start + period * 2 + 2);
//         await (await vip.connect(K).claim()).wait();
//
//         // claimsMade should be 1 now; next boundary should be boundary 3
//         let s = await vipState(Kaddr);
//         expect(Number(s.vip.claimsMade)).to.eq(2);
//
//         // Next claim at boundary 3
//         await increaseTo(start + period * 3 + 2);
//         await (await vip.connect(K).claim()).wait();
//         s = await vipState(Kaddr);
//         expect(Number(s.vip.claimsMade)).to.eq(3);
//     });
// });
//
// describe("VIP: VIP1 → upgrade at day 8 → VIP2", () => {
//     let usdt: Contract;
//     let core: Contract; // AMZToken
//     let vip: Contract;  // VIPModule
//     let U: Signer, D: Signer, T1: Signer, T2: Signer, TREAS: Signer;
//     let addr: Record<string, string>;
//
//     const who = async (s: Signer) => s.getAddress();
//
//     before(async () => {
//         [U, D, T1, T2, TREAS] = (await ethers.getSigners()).slice(0, 5);
//         addr = {
//             U: await who(U),
//             D: await who(D),
//             T1: await who(T1),
//             T2: await who(T2),
//             TREAS: await who(TREAS),
//         };
//
//         // Deploy mock USDT
//         const USDT = await ethers.getContractFactory("USDTMock");
//         usdt = await USDT.deploy("Tether USD", "USDT", 18);
//         await usdt.waitForDeployment();
//
//         // Deploy core (AMZToken) and VIPModule
//         const AMZ = await ethers.getContractFactory("AMZToken");
//         core = await AMZ.deploy(await usdt.getAddress(), addr.TREAS);
//         await core.waitForDeployment();
//
//         const VIP = await ethers.getContractFactory("VIPModule");
//         vip = await VIP.deploy(await core.getAddress());
//         await vip.waitForDeployment();
//
//         await (await core.setVipModule(await vip.getAddress())).wait();
//     });
//
//     async function firstDeposit(s: Signer, cents: number, ref: string) {
//         await (await usdt.connect(U).mint(await s.getAddress(), parseUnits("1000000", 18))).wait();
//         await (await usdt.connect(s).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
//         await (await core.connect(s).deposit(CENTS(cents), ref)).wait();
//     }
//     async function redeDepositAllowed(s: Signer, cents: number) {
//         // allowed rede ticket (100,200,400,...) to bump self plan
//         await (await core.connect(s).deposit(CENTS(cents), addr.TREAS)).wait();
//     }
//     function parseClaims(rc: any) {
//         const parsed = rc.logs
//             .map((l: any) => { try { return vip.interface.parseLog(l); } catch { return null; } })
//             .filter(Boolean) as any[];
//         return parsed.filter(e => e.name === "ClaimCredit");
//     }
//     async function tables() {
//         return vip.getAllLevelTables(); // { perClaimCents[], oneTimeCents[] }
//     }
//     async function viewState(a: string) {
//         return vip.getUserStateView(a); // { currentLevel, vip:{open, startAt, baseLevel, claimsMade}, rede:{...} }
//     }
//
//     it("gets one VIP1 claim at boundary 1, then VIP2 from boundary 2 onward", async () => {
//         // 1) Open VIP1 for U: U self $100, D first-deposit under U
//         await firstDeposit(U, 10_000, addr.TREAS); // $100
//         await firstDeposit(D, 10_000, addr.U);     // opens U's VIP window at L1
//
//         const { period } = {
//             period: Number(await core.rewardPeriod()),
//         };
//
//         const s0 = await viewState(addr.U);
//         expect(s0.vip.open).to.eq(true);
//         expect(Number(s0.vip.baseLevel)).to.eq(1);
//         let vipStart = Number(s0.vip.startAt);
//
//         // 2) After 8 days (80% of rewardPeriod), satisfy VIP2:
//         //    - Self to $200
//         //    - 1 direct who is VIP1 (make D → VIP1 by giving D a direct T1)
//         //    - Team >= 2 (add T2 under D)
//         const eightDaysOffset = Math.floor(period * 0.8);
//         await increaseTo(vipStart + eightDaysOffset);
//
//         await redeDepositAllowed(U, 20_000);      // self -> $200
//         await firstDeposit(T1, 10_000, addr.D);   // makes D → VIP1
//         await firstDeposit(T2, 10_000, addr.D);   // grows team to ≥2
//
//         // 3) Boundary 1 claim: must pay VIP1 (one-time + per-claim at L1)
//         await increaseTo(vipStart + period + 2);
//         const tbl = await tables();
//         const oneL1 = Number(tbl.oneTimeCents[1]);
//         const perL1 = Number(tbl.perClaimCents[1]);
//         const perL2 = Number(tbl.perClaimCents[2]);
//
//         const rc1 = await (await vip.connect(U).claim()).wait();
//         const evs1 = parseClaims(rc1);
//
//         // Expect a VIP1 one-time credit (many impls tag one-time as isRede=true/slotIdx=1)
//         const vip1One = evs1.find(e =>
//             Number(e.args.level) === 1 && Number(e.args.cents) === oneL1
//         );
//         const vip1Per = evs1.find(e =>
//             Number(e.args.level) === 1 && Number(e.args.cents) === perL1
//         );
//         console.log(evs1.map(e => ({ isRede: e.args.isRede, oneTime: e.args.oneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));
//         expect(vip1One, "missing VIP1 one-time at boundary 1").to.exist;
//         expect(vip1Per, "missing VIP1 per-claim at boundary 1").to.exist;
//
//         let s1 = await viewState(addr.U);
//         vipStart = Number(s1.vip.startAt);
//         // expect(Number(s1.vip.claimsMade)).to.eq(1);
//         // Level should now be considered L2 for future per-claims
//         expect(Number(s1.currentLevel)).to.be.greaterThanOrEqual(2);
//
//         // 4) Boundary 2 claim: should now pay VIP2 per-claim
//         await increaseTo(vipStart + period * 2 + 2);
//         const rc2 = await (await vip.connect(U).claim()).wait();
//         const evs2 = parseClaims(rc2);
//
//         const vip2Per = evs2.find(e =>
//             Number(e.args.level) === 2 && Number(e.args.cents) === perL2
//         );
//         expect(vip2Per, "missing VIP2 per-claim at boundary 2").to.exist;
//
//         const s2 = await viewState(addr.U);
//         expect(Number(s2.vip.claimsMade)).to.eq(2);
//         expect(Number(s2.currentLevel)).to.be.greaterThanOrEqual(2);
//     });
// });
//
//
// describe("VIP: VIP1 → upgrade at day 15 → VIP2", () => {
//     let usdt: Contract;
//     let core: Contract; // AMZToken
//     let vip: Contract;  // VIPModule
//     let U: Signer, D: Signer, T1: Signer, T2: Signer, TREAS: Signer;
//     let addr: Record<string, string>;
//
//     const who = async (s: Signer) => s.getAddress();
//
//     before(async () => {
//         [U, D, T1, T2, TREAS] = (await ethers.getSigners()).slice(0, 5);
//         addr = {
//             U: await who(U),
//             D: await who(D),
//             T1: await who(T1),
//             T2: await who(T2),
//             TREAS: await who(TREAS),
//         };
//
//         // Deploy mock USDT
//         const USDT = await ethers.getContractFactory("USDTMock");
//         usdt = await USDT.deploy("Tether USD", "USDT", 18);
//         await usdt.waitForDeployment();
//
//         // Deploy core (AMZToken) and VIPModule
//         const AMZ = await ethers.getContractFactory("AMZToken");
//         core = await AMZ.deploy(await usdt.getAddress(), addr.TREAS);
//         await core.waitForDeployment();
//
//         const VIP = await ethers.getContractFactory("VIPModule");
//         vip = await VIP.deploy(await core.getAddress());
//         await vip.waitForDeployment();
//
//         await (await core.setVipModule(await vip.getAddress())).wait();
//     });
//
//     async function firstDeposit(s: Signer, cents: number, ref: string) {
//         await (await usdt.connect(U).mint(await s.getAddress(), parseUnits("1000000", 18))).wait();
//         await (await usdt.connect(s).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
//         await (await core.connect(s).deposit(CENTS(cents), ref)).wait();
//     }
//     async function redeDepositAllowed(s: Signer, cents: number) {
//         // allowed rede ticket (100,200,400,...) to bump self plan
//         await (await core.connect(s).deposit(CENTS(cents), addr.TREAS)).wait();
//     }
//     function parseClaims(rc: any) {
//         const parsed = rc.logs
//             .map((l: any) => { try { return vip.interface.parseLog(l); } catch { return null; } })
//             .filter(Boolean) as any[];
//         return parsed.filter(e => e.name === "ClaimCredit");
//     }
//     async function tables() {
//         return vip.getAllLevelTables(); // { perClaimCents[], oneTimeCents[] }
//     }
//     async function viewState(a: string) {
//         return vip.getUserStateView(a); // { currentLevel, vip:{open, startAt, baseLevel, claimsMade}, rede:{...} }
//     }
//
//
//     it("VIP1 → claim at day 15 → upgrade → day 20 still VIP1, day 30 starts VIP2", async () => {
//         const { period, day } = { period: Number(await core.rewardPeriod()) , day: Number(await core.DAY())};
//
//         // Reset new user
//         const [U, D, T1, T2] = (await ethers.getSigners()).slice(10, 14);
//         const Uaddr = await U.getAddress();
//         const Daddr = await D.getAddress();
//
//         // Step 1: U opens VIP1
//         await firstDeposit(U, 10_000, addr.TREAS); // $100
//         await firstDeposit(D, 10_000, Uaddr);     // opens U's VIP window at L1
//
//         let s0 = await vip.getUserStateView(Uaddr);
//         // expect(s0.vip.).to.eq(true);
//         expect(s0.vip.open).to.eq(true);
//         const vipStart = Number(s0.vip.startAt);
//
//         // Step 2: First claim late (day 15)
//         await increaseTo(vipStart + 15 * day); // day 15
//         const tbl = await vip.getAllLevelTables();
//         const oneL1 = Number(tbl.oneTimeCents[1]);
//         const perL1 = Number(tbl.perClaimCents[1]);
//         const perL2 = Number(tbl.perClaimCents[2]);
//         const oneL2 = Number(tbl.oneTimeCents[2]);
//
//         // await redeDepositAllowed(U, 10_000/2)
//         let rc = await (await vip.connect(U).claim()).wait();
//         let evs = rc.logs.map(l => { try { return vip.interface.parseLog(l); } catch { return null; } }).filter(Boolean);
//         expect(evs.find(e => Number(e.args.cents) === oneL1)).to.exist;
//         expect(evs.find(e => Number(e.args.cents) === perL1)).to.exist;
//         console.log('WTF evs',evs.map(e => ({ isRede: e.args.isRede, oneTime: e.args.oneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));
//         expect(evs.length).to.be.eq(2);
//         let s = await vip.getUserStateView(Uaddr);
//         expect(s.vip.oneTimeClaimed).to.be.eq(true);
//         await increaseTo(vipStart + 16 * day);
//         // Step 3: On day 15 (same time), U becomes eligible for VIP2
//         await firstDeposit(U, CENTS(20_000), addr.TREAS);     // opens U's VIP window at L1
//         await firstDeposit(T1, CENTS(10_000), Daddr);     // opens U's VIP window at L1
//         await firstDeposit(T2, CENTS(10_000), Daddr);     // opens U's VIP window at L1
//
//         // Step 4: Day 20 → 2nd claim (still VIP1)
//         await increaseTo(vipStart + 20 * day);
//         // await redeDepositAllowed(U, CENTS(20_000/2))
//         rc = await (await vip.connect(U).claim()).wait();
//         evs = rc.logs.map(l => { try { return vip.interface.parseLog(l); } catch { return null; } }).filter(Boolean);
//         console.log('WTF evs',evs.map(e => ({ isRede: e.args.isRede, oneTime: e.args.oneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));
//         expect(evs.find(e => Number(e.args.cents) === perL1), "should still be VIP1 per-claim at day 20").to.exist;
//         expect(evs.length).to.be.eq(2);
//         // Step 5: Day 30 → switch to VIP2
//         await increaseTo(vipStart + 30 * day);
//         rc = await (await vip.connect(U).claim()).wait();
//         evs = rc.logs.map(l => { try { return vip.interface.parseLog(l); } catch { return null; } }).filter(Boolean);
//         console.log('WTF evs',evs.map(e => ({ isRede: e.args.isRede, oneTime: e.args.oneTime, level: Number(e.args.level), slot: Number(e.args.slotIdx), cents: Number(e.args.cents) })));
//
//         expect(evs.find(e => Number(e.args.cents) === oneL2), "missing VIP2 one-time at day 30").to.exist;
//         expect(evs.find(e => Number(e.args.cents) === perL2), "missing VIP2 per-claim at day 30").to.exist;
//     });
//
// });
//
//
//
// function totalRewardsCents(userTuple: any): number {
//     return Number(userTuple[0]); // totalRewardsUSDCents (per earlier tuple layout)
// }
//
// describe("Fast Track mode: 7 directs in 10 days unlock L2 & L3 referrals", () => {
//     let usdt: Contract;
//     let core: Contract; // AMZToken
//     let vip: Contract;  // VIPModule (not exercised here, but linked as in your system)
//     let acc: Signer[];
//     let TREAS: Signer;
//     let U: Signer;                 // the referrer we are testing
//     let D: Signer[];               // U's directs
//     let L2a: Signer, L2b: Signer;  // second-level referrals under a direct
//     let L3a: Signer;               // third-level referral
//     let DAY: number;
//     let addr: Record<string, string>;
//
//     before(async () => {
//         acc = await ethers.getSigners();
//         // Use a small set to stay within the default 20 signers
//         [TREAS, U, ...D] = acc.slice(0, 10); // TREAS, U, D0..D7 (8 directs available)
//         [L2a, L2b, L3a] = acc.slice(10, 13);
//
//         addr = {
//             TREAS: await TREAS.getAddress(),
//             U: await U.getAddress(),
//             D0: await D[0].getAddress(),
//             D1: await D[1].getAddress(),
//             D2: await D[2].getAddress(),
//             D3: await D[3].getAddress(),
//             D4: await D[4].getAddress(),
//             D5: await D[5].getAddress(),
//             D6: await D[6].getAddress(), // 7th direct index
//             D7: await D[7].getAddress(), // 8th direct (for out-of-window)
//             L2a: await L2a.getAddress(),
//             L2b: await L2b.getAddress(),
//             L3a: await L3a.getAddress(),
//         };
//
//         // Deploy USDT mock
//         const USDT = await ethers.getContractFactory("USDTMock");
//         usdt = await USDT.deploy("Tether USD", "USDT", 18);
//         await usdt.waitForDeployment();
//
//         // Deploy AMZToken and VIPModule (VIP linked but unused here)
//         const AMZ = await ethers.getContractFactory("AMZToken");
//         core = await AMZ.deploy(await usdt.getAddress(), addr.TREAS);
//         await core.waitForDeployment();
//
//         const VIP = await ethers.getContractFactory("VIPModule");
//         vip = await VIP.deploy(await core.getAddress());
//         await vip.waitForDeployment();
//         await (await core.setVipModule(await vip.getAddress())).wait();
//         DAY = Number(await core.DAY());
//     });
//
//     async function firstDeposit(core: Contract, s: Signer, cents: number, ref: string) {
//         await (await usdt.connect(TREAS).mint(await s.getAddress(), parseUnits("1000000", 18))).wait();
//         await (await usdt.connect(s).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
//         await (await core.connect(s).deposit(CENTS(cents), ref)).wait();
//     }
//
//     it("unlocks deep referral if 7 directs join within 10 days", async () => {
//         // U makes first deposit -> deepRef window starts at this timestamp
//         await firstDeposit(core, U, 10_000, addr.TREAS); // $100
//         const u0 = await core.getUser(addr.U);
//         const t0 = Number(u0[10]); // lastDepositAt used as first deposit timestamp in your code
//         const deepWin = Number(await core.DEEP_REF_WINDOW()); // 10 * DAY
//
//         // Add 7 directs within the window (spread across days 0..9)
//         for (let i = 0; i < 7; i++) {
//             await increaseTo(t0 + (i + 1) * DAY); // day 1..7
//             await firstDeposit(core, D[i], 10_000, addr.U); // each direct $100
//         }
//
//         const status = await core.getDeepReferralStatus(addr.U);
//         expect(status.unlocked).to.eq(true);
//         expect(Number(status.directsInWindow)).to.eq(7);
//         expect(Number(status.windowStart)).to.eq(t0);
//         expect(Number(status.windowEnd)).to.eq(t0 + deepWin);
//     });
//
//     it("does NOT unlock if 7th direct arrives after the 10-day window", async () => {
//         // Fresh user V to isolate
//         const V = acc[13];
//         const V0 = await V.getAddress();
//         const Vdirs = acc.slice(14, 21);
//         const Vaddr = await Promise.all(Vdirs.map(s => s.getAddress()));
//
//         await firstDeposit(core, V, 10_000, addr.TREAS);
//         const v0 = await core.getUser(V0);
//         const vStart = Number(v0[10]);
//         const deepWin = Number(await core.DEEP_REF_WINDOW()); // 10 * DAY
//
//         // 6 directs within window
//         for (let i = 0; i < 6; i++) {
//             await increaseTo(vStart + (i + 1) * DAY);
//             await firstDeposit(core, Vdirs[i], 10_000, V0);
//         }
//         // 7th direct just AFTER the window
//         await increaseTo(vStart + deepWin + 60);
//         await firstDeposit(core, Vdirs[6], 10_000, V0);
//
//         const status = await core.getDeepReferralStatus(V0);
//         expect(status.unlocked).to.eq(false);
//         expect(Number(status.directsInWindow)).to.be.lessThan(7);
//     });
//
//     it("L2/L3 referral rewards accrue only if unlocked; before unlock they do not", async () => {
//         // Fresh user W to prove the gating behavior
//         const W = acc[21];
//         const W0 = await W.getAddress();
//         const Wd = acc[22]; // one direct
//         const Wd0 = await Wd.getAddress();
//         console.log('USER FROM HERE', addr.U, await core.getAddress());
//         // W first deposit starts window (not unlocked yet)
//         await firstDeposit(core, W, 10_000, addr.TREAS);
//         // One direct only (insufficient for unlock)
//         await firstDeposit(core, Wd, 10_000, W0);
//
//         // Record W's rewards before any L2/L3
//         const wBefore = await core.getWithdrawInfo(W0);
//         const rewardsBefore = totalRewardsCents(wBefore);
//
//         // A second-level under Wd (should NOT credit W yet — not unlocked)
//         const Wd_d1 = acc[23];
//         await firstDeposit(core, Wd_d1, 10_000, Wd0);
//
//         const wAfterL2Locked = await core.getWithdrawInfo(W0);
//         expect(totalRewardsCents(wAfterL2Locked)).to.eq(rewardsBefore);
//
//         // Now, go back to our main user U who IS unlocked from test #1, and verify L2/L3 get credited
//
//         // L2 under U’s D0 and D1:
//         const status = await core.getDeepReferralStatus(addr.U);
//         expect(status.unlocked).to.eq(true);
//         const uBefore = await core.getWithdrawInfo(addr.U);
//         const rewardsU0 = totalRewardsCents(uBefore);
//
//         // L2a deposits under D0 (first deposit) -> U should get 3% of 100 USD = 3 USD = 300 cents
//         console.log('DEPOSIT FOR:', await L2a.getAddress(), addr.D0)
//         await firstDeposit(core, L2a, 10_000, addr.D0);
//         // L2b deposits under D1 (first deposit) -> U gets another 300 cents
//         console.log('DEPOSIT FOR:', await L2b.getAddress())
//         await firstDeposit(core, L2b, 10_000, addr.D1);
//
//         // L3a deposits under L2a (first deposit) -> U should get 2% of 100 USD = 2 USD = 200 cents
//         await firstDeposit(core, L3a, 10_000, await L2a.getAddress());
//
//         const uAfter = await core.getWithdrawInfo(addr.U);
//         const rewardsU1 = totalRewardsCents(uAfter);
//
//         // directRefPercent = 5 (not part of this check), l2=3, l3=2
//         const expectedDelta = 300 + 300 + 200; // cents
//         expect(rewardsU1 - rewardsU0).to.eq(expectedDelta);
//     });
// });
//
//
// describe("Redeposit start after 4 VIP claims: $50 topups should start", () => {
//     let usdt: Contract;
//     let core: Contract; // AMZToken
//     let vip: Contract;  // VIPModule
//
//     let U: Signer;   // user under test
//     let D: Signer;   // U's direct
//     let TREAS: Signer;
//
//     let Uaddr: string;
//     let Daddr: string;
//     let TREASaddr: string;
//
//     before(async () => {
//         [U, D, TREAS] = (await ethers.getSigners()).slice(0, 3);
//         Uaddr = await U.getAddress();
//         Daddr = await D.getAddress();
//         TREASaddr = await TREAS.getAddress();
//
//         // USDT mock
//         const USDT = await ethers.getContractFactory("USDTMock");
//         usdt = await USDT.deploy("Tether USD", "USDT", 18);
//         await usdt.waitForDeployment();
//
//         // Core + VIP
//         const AMZ = await ethers.getContractFactory("AMZToken");
//         core = await AMZ.deploy(await usdt.getAddress(), TREASaddr);
//         await core.waitForDeployment();
//
//         const VIP = await ethers.getContractFactory("VIPModule");
//         vip = await VIP.deploy(await core.getAddress());
//         await vip.waitForDeployment();
//
//         await (await core.setVipModule(await vip.getAddress())).wait();
//     });
//
//     async function firstDeposit(signer: Signer, cents: number, ref: string) {
//         await (await usdt.connect(U).mint(await signer.getAddress(), parseUnits("1000000", 18))).wait();
//         await (await usdt.connect(signer).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
//         await (await core.connect(signer).deposit(CENTS(cents), ref)).wait();
//     }
//     async function redeposit(signer: Signer, cents: number) {
//         // redeposit tickets should go with treasury as ref (existing user path)
//         await (await core.connect(signer).deposit(CENTS(cents), TREASaddr)).wait();
//     }
//     async function state(addr: string) {
//         return vip.getUserStateView(addr);
//     }
//
//     it("completes 4 VIP claims, then $50/$50 topups do start", async () => {
//         // 1) Open VIP1 for U
//         await firstDeposit(U, 10_000, TREASaddr); // U $100 (initial)
//         await firstDeposit(D, 10_000, Uaddr);     // D first deposit opens U's VIP1
//
//         const period: number = Number(await core.rewardPeriod());
//         let s = await state(Uaddr);
//         const vipStart = Number(s.vip.startAt);
//         expect(s.vip.open).to.eq(true);
//         expect(Number(s.currentLevel)).to.eq(1);
//
//         // 2) Run through 4 VIP claims (with one-time on first boundary)
//         for (let i = 1; i <= 4; i++) {
//             await increaseTo(vipStart + period * i + 2);
//             if(i === 3) {
//                 await redeposit(U, 5_000);
//                 await redeposit(D, 5_000);
//             }
//             await (await vip.connect(U).claim()).wait();
//         }
//
//         // After 4th claim, VIP closed; REDE should open automatically (base level may be minimal).
//         s = await state(Uaddr);
//
//         // Depending on your exact implementation, REDE may open immediately or only after a valid rede trigger.
//         // We will assert behavior around allowed vs disallowed tickets.
//
//         // 3) Client scenario: both do $50 topups AFTER 4th claim
//          // $50 - NOT an allowed ticket
//
//         // Allow a boundary to pass (if REDE was already open) or check that REDE didn't open because amounts invalid
//         s = await state(Uaddr);
//
//         // EXPECTATION (per your rules): $50 is invalid -> SHOULD NOT start or lift rede level.
//         // If your module opens REDE window regardless, its baseLevel should remain 0/1 minimal and no claims made yet.
//         // If your module requires a valid trigger to open, it should remain closed.
//         expect(Number(s.rede.baseLevel), "REDE baseLevel should not be lifted by $50").to.be.eq(1);
//         expect(Number(s.rede.claimsMade)).to.eq(0);
//         expect(Number(s.rede.redeDirectCount)).to.eq(0);
//         expect(Number(s.rede.redeTeamCount)).to.eq(0);
//         expect(s.rede.open, "REDE should start with $50/$50").to.eq(true);
//     });
// });

describe("VIPModule.getClaimableCents()", () => {
    let usdt: Contract;
    let core: Contract;   // AMZToken
    let vip: Contract;    // VIPModule

    let U: Signer, D: Signer, T1: Signer, T2: Signer, X1: Signer, X2: Signer, TREAS: Signer;
    let addr: Record<string,string>;
    let period: number;
    let accounts: Signer[];

    beforeEach(async () => {
        accounts = await ethers.getSigners();

        [U, D, T1, T2, X1, X2, TREAS] = (await ethers.getSigners()).slice(0, 7);
        addr = {
            U: await U.getAddress(),
            D: await D.getAddress(),
            T1: await T1.getAddress(),
            T2: await T2.getAddress(),
            X1: await X1.getAddress(),
            X2: await X2.getAddress(),
            TREAS: await TREAS.getAddress(),
        };

        // Deploy USDT mock
        const USDT = await ethers.getContractFactory("USDTMock");
        usdt = await USDT.deploy("Tether USD", "USDT", 18);
        await usdt.waitForDeployment();

        // Deploy core + VIP
        const AMZ = await ethers.getContractFactory("AMZToken");
        core = await AMZ.deploy(await usdt.getAddress(), addr.TREAS);
        await core.waitForDeployment();

        const VIP = await ethers.getContractFactory("VIPModule");
        vip = await VIP.deploy(await core.getAddress());
        await vip.waitForDeployment();

        await (await core.setVipModule(await vip.getAddress())).wait();

        period = Number(await core.rewardPeriod()); // 10 * DAY by default
    });

    async function firstDeposit(signer: Signer, cents: number, ref: string) {
        await (await usdt.connect(U).mint(await signer.getAddress(), parseUnits("1000000", 18))).wait();
        await (await usdt.connect(signer).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
        await (await core.connect(signer).deposit(CENTS(cents), ref)).wait();
    }
    async function redeTicket(s: Signer, cents: number) {
        // existing-user redeposit, counted only if in {100,200,400,...} USD
        await (await core.connect(s).deposit(CENTS(cents), addr.TREAS)).wait();
    }
    async function tables() {
        return vip.getAllLevelTables(); // { perClaimCents[], oneTimeCents[] }
    }
    async function claimable(user: string) {
        return vip.getClaimableCents(user); // [vipCents, redeCents]
    }
    async function state(user: string) {
        return vip.getUserStateView(user);
    }

    it("baseline: before boundary returns 0,0", async () => {
        const U = accounts[0], D = accounts[1];
        const Uaddr = await U.getAddress();

        await firstDeposit(U, 10_000, TREAS);
        await firstDeposit(D, 10_000, Uaddr);

        const [vipC, redeC] = await claimable(Uaddr);
        expect(vipC).to.eq(0n);
        expect(redeC).to.eq(0n);
    });

    it("first boundary: one-time+per-claim at VIP1", async () => {
        const U = accounts[0], D = accounts[1];
        const Uaddr = await U.getAddress();
        await firstDeposit(U, 10_000, TREAS);
        await firstDeposit(D, 10_000, Uaddr);

        const s = await vip.getUserStateView(Uaddr);
        const vipStart = Number(s.vip.startAt);

        await increaseTo(vipStart + period + 1);
        const [vipC] = await claimable(Uaddr);

        const tbl = await tables();
        const expected = BigInt(Number(tbl.oneTimeCents[1]) + Number(tbl.perClaimCents[1]));
        expect(vipC).to.eq(expected);
    });

    it("upgrade before boundary 1: claimable is one-time+per-claim at VIP2", async () => {
        const U = accounts[0], D = accounts[1], T1 = accounts[2], T2 = accounts[3];
        const Uaddr = await U.getAddress(), Daddr = await D.getAddress();

        await firstDeposit(U, 10_000, TREAS);
        await firstDeposit(D, 10_000, Uaddr);

        const s = await vip.getUserStateView(Uaddr);
        const vipStart = Number(s.vip.startAt);

        // upgrade to VIP2
        await redeTicket(U, 20_000);
        await firstDeposit(T1, 10_000, Daddr);
        await firstDeposit(T2, 10_000, Daddr);

        await increaseTo(vipStart + period + 2);
        let [vipC] = await claimable(Uaddr);

        const tbl = await tables();
        expect(vipC).to.eq(BigInt(Number(tbl.oneTimeCents[1]) + Number(tbl.perClaimCents[1])));
        await increaseTo(vipStart + period * 2 + 1);
        const [vipC2] = await claimable(Uaddr);
        const expected = BigInt(Number(tbl.oneTimeCents[2]) + Number(tbl.perClaimCents[2])) + BigInt(Number(tbl.oneTimeCents[1]) + Number(tbl.perClaimCents[1]));
        expect(vipC2).to.eq(expected);
    });

    it("after 4 VIP claims → REDE window claimable", async () => {
        const U = accounts[0], D = accounts[1];
        const Uaddr = await U.getAddress();
        await firstDeposit(U, 10_000, TREAS);
        await firstDeposit(D, 10_000, Uaddr);

        let s = await vip.getUserStateView(Uaddr);
        const vipStart = Number(s.vip.startAt);
        let s2 = await vip.getUserStateView(Uaddr);
        // progress through 4 VIP claims
        for (let i = 1; i <= 4; i++) {
            await increaseTo(vipStart + period * i + 1);
            if(i === 3) {
                await firstDeposit(U, 5_000, TREAS);
                await firstDeposit(D, 10_000, Uaddr);
                expect(s2.rede.open).to.be.eq(false)
                expect(s2.vip.open).to.be.eq(true)
                expect(s2.vip.baseLevel).to.be.eq(1n)
                expect(s2.rede.baseLevel).to.be.eq(0n)
            }
            await (await vip.connect(U).claim()).wait();
            if(i === 4) {
                s2 = await vip.getUserStateView(Uaddr);
                expect(s2.rede.open).to.be.eq(true)
                expect(s2.vip.open).to.be.eq(false)
                expect(s2.vip.baseLevel).to.be.eq(1n)
                expect(s2.rede.baseLevel).to.be.eq(1n)
            }
        }

        // now REDE preview
        s2 = await vip.getUserStateView(Uaddr);
        expect(s2.rede.open).to.be.eq(true)
        expect(s2.vip.open).to.be.eq(false)
        expect(s2.rede.baseLevel).to.be.eq(1n)
        const redeStart = Number(s2.rede.startAt);
        await increaseTo(redeStart + period + 2);

        const [, redeC] = await claimable(Uaddr);
        const tbl = await tables();

        const expected =  BigInt(Number(tbl.perClaimCents[1]));

        expect(redeC).to.be.eq(expected);
    });

    it("rede 4 claims → next rede window preview", async () => {
        const U = accounts[0], D = accounts[1];
        const Uaddr = await U.getAddress();
        await firstDeposit(U, 10_000, TREAS);
        await firstDeposit(D, 10_000, Uaddr);

        const s = await vip.getUserStateView(Uaddr);
        const vipStart = Number(s.vip.startAt);

        // finish VIP window
        for (let i = 1; i <= 4; i++) {
            await increaseTo(vipStart + period * i + 2);
            if(i === 3) {
                await firstDeposit(U, 5_000, TREAS);
                await firstDeposit(D, 10_000, Uaddr);
            }
            await (await vip.connect(U).claim()).wait();
        }

        let redeStart = Number((await vip.getUserStateView(Uaddr)).rede.startAt);
        // finish first rede window (4 claims)
        for (let i = 1; i <= 4; i++) {
            await increaseTo(redeStart + period * i + 2);
            if(i === 3) {
                await firstDeposit(U, 2_500, TREAS);
                await firstDeposit(D, 10_000, Uaddr);
            }
            await (await vip.connect(U).claim()).wait();
        }
        redeStart = Number((await vip.getUserStateView(Uaddr)).rede.startAt);
        // into next rede window
        await increaseTo(redeStart + period * 2 + 2); // 2 slots into next rede
        const [, redeC] = await claimable(Uaddr);
        const tbl = await tables();

        const expected =  BigInt(Number(tbl.perClaimCents[1]));

        expect(redeC).to.be.eq(expected * 2n);
    });
});

function parseClaimCredits(vip: Contract, receipt: any) {
    return receipt.logs
        .map((l: any) => { try { return vip.interface.parseLog(l); } catch { return null; } })
        .filter(Boolean)
        .filter((e: any) => e.name === "ClaimCredit") as any[];
}

describe("VIP restart after late upgrade (post 4x VIP1): VIP2 must start later", () => {
    let usdt: Contract;
    let core: Contract; // AMZToken
    let vip: Contract;  // VIPModule
    let period: number;

    let U: Signer, D: Signer, T1: Signer, T2: Signer, TREAS: Signer;
    let addr: Record<string, string>;

    beforeEach(async () => {
        [U, D, T1, T2, TREAS] = (await ethers.getSigners()).slice(0, 5);
        addr = {
            U: await U.getAddress(),
            D: await D.getAddress(),
            T1: await T1.getAddress(),
            T2: await T2.getAddress(),
            TREAS: await TREAS.getAddress(),
        };

        // Deploy fresh stack each test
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
        await (await usdt.connect(U).mint(await signer.getAddress(), parseUnits("1000000", 18))).wait();
        await (await usdt.connect(signer).approve(await core.getAddress(), 115792089237316195423570985008687907853269984665640564039457584007913129639935n)).wait();
        await (await core.connect(signer).deposit(CENTS(cents), ref)).wait();
    }
    async function redeTicket(s: Signer, cents: number) {
        // existing-user rede tickets (100,200,400,...) -> use TREAS as ref
        await (await core.connect(s).deposit(CENTS(cents), addr.TREAS)).wait();
    }
    async function state(a: string) {
        return vip.getUserStateView(a);
    }
    async function tables() {
        return vip.getAllLevelTables();
    }

    it("G) Repro with pre-seeded anchor: VIP2 unlocked 454s before REDE start → must switch to VIP2 at first REDE boundary", async () => {
        // ---- 0) Set anchor BEFORE first deposit ----
        const now = (await ethers.provider.getBlock("latest")).timestamp;
        const anchor = now + 10_000;              // any future time to keep blocks monotonic
        await increaseTo(anchor);                 // anchor the chain time BEFORE the first deposit

        // Helpers
        const tbl = await tables();
        const vip2One = Number(tbl.oneTimeCents[2]);
        const vip2Per = Number(tbl.perClaimCents[2]);
        const redePerL1 = Number(tbl.perClaimCents[1]);

        // ---- 1) Open VIP1 window ----
        await firstDeposit(U, 10_000, addr.TREAS);  // U base $100 (first deposit)
        await firstDeposit(D, 10_000, addr.U);      // direct first deposit → opens VIP1

        let s = await state(addr.U);
        const vipStart = Number(s.vip.startAt);
        expect(s.vip.open).to.eq(true);

        // ---- 2) Finish all 4 VIP1 claims to transition into REDE track ----
        for (let i = 1; i <= 4; i++) {
            await increaseTo(vipStart + period * i + 2);
            if(i === 3) {
                await firstDeposit(U, 5_000, addr.TREAS);
                await firstDeposit(D, 10_000, addr.U);
            }
            await (await vip.connect(U).claim()).wait();
        }
        s = await state(addr.U);
        expect(s.vip.open, "VIP should close after 4 claims").to.eq(false);
        expect(s.rede.open, "VIP should close after 4 claims").to.eq(true);

        // Derive REDE start from the contract (prefer real value; fall back to last VIP boundary if 0)
        let redeStart = Number(s.rede.startAt);
        if (redeStart === 0) redeStart = vipStart + period * 4;

        // ---- 3) Reproduce user's spacing: unlock VIP2 **454s before REDE start** ----
        // In user data: first rede claim at 1759058740, REDE started "10 min before" => 1759058140
        // VIP2 unlocked at 1759057686, so delta = 1759058140 - 1759057686 = 454s
        const DELTA_BEFORE_REDE_START = 454; // seconds

        await increaseTo(redeStart - DELTA_BEFORE_REDE_START);

        // Fresh activity to satisfy VIP2:
        // - self to $200 (allowed ticket)
        // - make the direct become VIP1 (give that direct a direct)
        // - ensure team depth >= 2
        await redeTicket(U, 20_000);             // U self top-up to $200
        await firstDeposit(T1, 10_000, addr.D);  // makes D => VIP1
        await firstDeposit(T2, 10_000, addr.D);  // add depth/team

        // (Optional) Sanity: preview right before boundary — VIP2 should be in the preview
        // const [vipPrev, redePrev] = await vip.getClaimableCents(addr.U);

        // ---- 4) First REDE boundary after REDE start ----
        const firstRedeBoundary = redeStart + period * 2;
        await increaseTo(firstRedeBoundary + 2);

        const receipt = await (await vip.connect(U).claim()).wait();
        const logs = parseClaimCredits(vip, receipt);
        console.log('logs', logs)
        // Depending on precedence, some implementations pay REDE per-claim first, then VIP2 one-time+per-claim in the SAME boundary.
        const maybeRedePer = logs.find(e => e.args.isRede === true && Number(e.args.cents) === redePerL1);
        const gotVip2One   = logs.find(e => Number(e.args.level) === 2 && Number(e.args.cents) === vip2One);
        const gotVip2Per   = logs.find(e => Number(e.args.level) === 2 && Number(e.args.cents) === vip2Per);

        // Critical: VIP2 must start at this boundary (user was VIP2 before REDE started)
        expect(gotVip2One, "VIP2 one-time should fire at first REDE boundary").to.exist;
        expect(gotVip2Per, "VIP2 per-claim should fire at first REDE boundary").to.exist;

        // Final state: switched to VIP (L2), REDE closed
        const after = await state(addr.U);
        expect(after.vip.open, "VIP track should be open after switch").to.eq(true);
        expect(Number(after.vip.baseLevel), "VIP base level should be 2 after switch").to.eq(2);
        expect(after.rede.open, "REDE should close after VIP switch").to.eq(false);

        // Optional: if you expect REDE-per to happen first at the same boundary, keep this:
        // expect(maybeRedePer, "REDE per-claim should run before VIP at the same boundary").to.exist;
    });


});
