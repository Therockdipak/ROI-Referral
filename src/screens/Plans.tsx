"use client";

import React, { useMemo, useState } from "react";
import { Address, formatUnits } from "viem";
import {useProtocol, UserSnap} from "@/contexts/ProtocolContext";
import {roundWithFormat} from "@/blockchain/roundsNumber";
import Countdown, {ClaimCountdown} from "@/components/Countdown";
import VipRequirementsTable from "@/screens/VIP";
import HistoryPanel from "@/components/History";
import WithdrawStatsCard from "@/components/WithdrawStatsCard";
import CoinSalesCard from "@/components/CoinSaleCard";
import ReferralLevals from "@/components/ReferralLevels";

type Plan = {
  name: string;
  baseDeposit: number; // in USD
  stepReward: number;  // in USD per step
  topUps: { step: number; amount: string }[];
  popular?: boolean;
};

const plans: Plan[] = [
  {
    name: "Plan 1",
    baseDeposit: 100,
    stepReward: 12.5,
    topUps: [
      { step: 5, amount: "50" },
      { step: 9, amount: "25" },
      { step: 12, amount: "100" },
    ],
  },
  {
    name: "Plan 2",
    baseDeposit: 500,
    stepReward: 25,
    topUps: [
      { step: 5, amount: "100" },
      { step: 9, amount: "50" },
      { step: 12, amount: "200" },
    ],
    popular: true,
  },
  {
    name: "Plan 3",
    baseDeposit: 1000,
    stepReward: 50,
    topUps: [
      { step: 5, amount: "200" },
      { step: 9, amount: "100" },
      { step: 12, amount: "400" },
    ],
  },
  // {
  //   name: "Plan 4",
  //   baseDeposit: 800,
  //   stepReward: 100,
  //   topUps: [
  //     { step: 5, amount: "400" },
  //     { step: 9, amount: "200" },
  //     { step: 12, amount: "800" },
  //   ],
  // },
  // {
  //   name: "Plan 5",
  //   baseDeposit: 1600,
  //   stepReward: 200,
  //   topUps: [
  //     { step: 5, amount: "800" },
  //     { step: 9, amount: "400" },
  //     { step: 12, amount: "1600" },
  //   ],
  // },
  // {
  //   name: "Plan 6",
  //   baseDeposit: 3200,
  //   stepReward: 400,
  //   topUps: [
  //     { step: 5, amount: "1600" },
  //     { step: 9, amount: "800" },
  //     { step: 12, amount: "3200" },
  //   ],
  // },
  // {
  //   name: "Plan 7",
  //   baseDeposit: 6400,
  //   stepReward: 800,
  //   topUps: [
  //     { step: 5, amount: "3200" },
  //     { step: 9, amount: "1600" },
  //     { step: 12, amount: "6400" },
  //   ],
  // },
];

function fmtUSDc(cents?: bigint | number) {
  if (cents === undefined) return "-";
  const c = typeof cents === "number" ? BigInt(cents) : cents;
  const s = (Number(c) / 100).toFixed(2);
  return `$${s}`;
}
export function fmtTs(ts?: bigint) {
  if (!ts || ts === 0n) return "—";
  const d = new Date(Number(ts) * 1000);
  return d.toLocaleString();
}

export default function PlansAndActions() {
  const { data, actions } = useProtocol();
  const { loading } = actions;

  const canClaimAll = gt0(data.pending?.total);
  const canClaimBase = gt0(data.pending?.p0);
  const canClaimHalf = gt0(data.pending?.p1);
  const canClaimQuarter = gt0(data.pending?.p2);

  const canClaimReferral = gt0(data.referral?.availableReferralTokens);
// NOTE: precise VIP-due requires per-level progress; as a simple gate, disable when no VIP level yet:

  // ----------------- Derived helpers -----------------
  const baseCents = data.user?.baseUSDCents ?? 0n;
  const nextPhase = data.user?.nextPhase ?? 0;

  // Determine EXACT required next deposit (in cents) from contract rules
  const nextRequiredDepositCents = useMemo<bigint>(() => {
    if (!data?.user?.hasPlan) return 0n; // will come from plan picker
    const u = data.user!;
    if (nextPhase === 0) {
      // base re-activation; can be upgraded (>= base)
      return baseCents + 1000n;
    }
    if (nextPhase === 1) {
      return baseCents / 2n;
    }
    if (nextPhase === 2) {
      return baseCents / 4n;
    }
    return 0n;
  }, [data.user, baseCents, nextPhase]);

  const nextPhaseLabel = ["Base", "Half", "Quarter"][nextPhase] ?? "Base";

  // ----------------- Local state for base upgrade input -----------------
  const [baseInput, setBaseInput] = useState<string>(""); // USD as string
  const parsedBaseInputCents = useMemo<bigint>(() => {
    return data.user?.baseUSDCents || 0n;
  }, [data.user?.baseUSDCents]);

  const disableAll =
      loading.deposit ||
      loading.approveUsdt ||
      loading.claimAll ||
      loading.claimPhase ||
      loading.claimReferral ||
      loading.claimVIP;

  // ----------------- Actions -----------------
  async function handleSelectPlan(usd: number) {
    const cents = BigInt(usd) * 100n;
    await actions.approveUsdtIfNeeded(cents);
    await actions.deposit(cents);
    actions.refetch();
  }

  async function handleTopUpExact(cents: bigint) {
    if (cents <= 0n) return;
    await actions.approveUsdtIfNeeded(cents);
    await actions.deposit(cents);
    actions.refetch();
  }

  async function handleBaseUpgrade() {
    if (parsedBaseInputCents <= 0n) return;
    // Contract requires: if next phase is base, amount must be >= current base and an allowed plan.
    await actions.approveUsdtIfNeeded(parsedBaseInputCents);
    await actions.deposit(parsedBaseInputCents);
    setBaseInput("");
    actions.refetch();
  }

  // ----------------- UI -----------------
  return (
      <div className="grid gap-8 md:p-6 p-4">
        {/* Headline & balances */}
        <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="rounded-xl border p-4">
            <div className="text-sm text-muted-foreground">Token Balance</div>
            <div className="text-2xl font-semibold">{data.tokenBalanceFmt ? `${data.tokenBalanceFmt} ($${(Number(data.tokenBalanceFmt) * Number(data.priceUSD)).toFixed(4)})` : "—"}</div>
          </div>
          <div className="rounded-xl border p-4">
            <div className="text-sm text-muted-foreground">USDT Balance</div>
            <div className="text-2xl font-semibold">{data.usdtBalanceFmt ?? "—"}</div>
          </div>
          <div className="rounded-xl border p-4">
            <div className="text-sm text-muted-foreground">Current ROI</div>
            <div className="text-2xl font-semibold">{data.priceUSD ?? "—"}</div>
            <div className="text-sm font-semibold">${data.contractUsdtBalanceFmt} | {data.contractTokenBalanceFmt} AMZ</div>
          </div>
          <div className="rounded-xl border p-4">
            <div className="text-sm text-muted-foreground">Next Claim In</div>
            <div className="text-2xl font-semibold">
              {/*{data.rewardPeriod ? `${Number(data.rewardPeriod) / (60 * 60 * 24)} days` : "—"}*/}
              {/*{data.rewardPeriod ? `${Number(data.rewardPeriod) / (60)} minutes` : "—"}*/}
              {data?.user?.nextClaimAt ? <ClaimCountdown nextClaimAtSec={(data?.user?.nextClaimAt)} /> : "—"}
            </div>
          </div>
        </section>

        {/* Next Required Top-Up (when user has a plan) */}
        {data.user?.hasPlan && (
            (() => {
              // NEW: use depositWindow instead of trancheCompleted40d gating
              const win = data.depositWindow;

              // Phase controls which exact amount is required; keep your existing nextPhase logic
              const phase = nextPhase; // 0=Base, 1=Half, 2=Quarter
              const prevTranche =
                  phase === 1 ? data.user?.baseTranche
                      : phase === 2 ? data.user?.halfTranche
                          : data.user?.quarterTranche;

              // show block only if previous tranche existed at least once OR for base upgrades
              const trancheEverStarted =
                  !!prevTranche && !!prevTranche.amountUSDCents && prevTranche.amountUSDCents > 0n;

              // NEW: eligibility = inside early window or after cycle end
              const eligible = Boolean(win?.allowed);

              // Lock / hint text
              const fmt = (n?: bigint) =>
                  !n ? "—" : new Date(Number(n) * 1000).toLocaleString();

              // eta to an instant (in seconds)
              const eta = (at?: bigint) => {
                if (!at) return "";
                const now = Math.floor(Date.now() / 1000);
                const target = Number(at);
                const s = Math.max(0, target - now);
                const m = Math.floor(s / 60) % 60;
                const h = Math.floor(s / 3600) % 24;
                const d = Math.floor(s / 86400);
                return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
              };

              const lockHint = !eligible
                  ? `Locked until early window opens: ${fmt(win?.earlyOpenAt)} (${eta(win?.earlyOpenAt)} left)`
                  : win?.early
                      ? `Early deposit allowed now. First claim will start from due date: ${fmt(win?.cycleEnd)} → first step at ${fmt(win?.startsAt)}`
                      : `Deposit allowed. First step at ${fmt(win?.startsAt)}`;

              // keep your “hide block for first time” rule (and your special-case ‘nextPhase !== 1’ if you need it)
              return (trancheEverStarted) || phase === 0 ? (
                  <section className="rounded-xl border p-4">
                    <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                      <div>
                        <h3 className="text-lg font-semibold">Next Required Top-Up</h3>
                        <p className="mt-1">
                          Exact amount: <span className="font-semibold">{fmtUSDc(nextRequiredDepositCents)}</span>
                        </p>

                        <div className={`mt-2 text-xs ${eligible ? "text-muted-foreground" : "text-amber-700"}`}>
                          {lockHint}
                        </div>

                        {eligible && phase === 0 && (
                            <div className="text-xs text-muted-foreground mt-1">
                              Tip: You can upgrade base here by selecting a higher allowed plan.
                            </div>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row gap-3">
                        {phase === 0 ? (
                            <button
                                disabled={disableAll || parsedBaseInputCents <= 0n || !eligible}
                                onClick={handleBaseUpgrade}
                                className="bg-foreground text-white rounded-md px-4 py-2 disabled:opacity-60"
                            >
                              {loading.deposit || loading.approveUsdt
                                  ? "Processing…"
                                  : eligible
                                      ? "Deposit / Upgrade"
                                      : "Locked"}
                            </button>
                        ) : (
                            <button
                                disabled={disableAll || nextRequiredDepositCents <= 0n || !eligible}
                                onClick={() => handleTopUpExact(nextRequiredDepositCents)}
                                className="bg-foreground text-white rounded-md px-4 py-2 disabled:opacity-60"
                            >
                              {loading.deposit || loading.approveUsdt
                                  ? "Processing…"
                                  : eligible
                                      ? `Deposit ${fmtUSDc(nextRequiredDepositCents)}`
                                      : "Locked"}
                            </button>
                        )}
                      </div>
                    </div>
                  </section>
              ) : null;
            })()
        )}
        {(
            <section>
              <h2 className="text-lg font-semibold mb-3">Stake or Upgrade</h2>
              <div className="grid md:grid-cols-3 gap-4">
                {plans.map((plan, idx) => (
                    <div
                        key={idx}
                        className={`rounded-xl border border-[#cfc8da] bordecolr ${
                            plan.popular ? "bg-card/500 border-foreground" : "bg-card/5"
                        }`}
                    >
                      <div className="p-6 flex justify-center items-center">
                        <div className="px-5 py-1 rounded-3xl">
                          <h3 className="text-lg whitespace-nowrap text-center font-semibold">
                            {plan.name}
                          </h3>
                        </div>
                        {plan.popular && (
                            <span className="inline-block border rounded-lg px-2 py-0.5 text-xs whitespace-nowrap font-semibold">
              Most Popular
            </span>
                        )}
                      </div>

                      <div className="p-4">
                        {/* Shows 1.5x for base (your contract takes +50% USDT on base) */}
                        <p className="text-4xl font-bold">
                          {/*${plan.baseDeposit + plan.baseDeposit / 2}*/}
                          ${plan.baseDeposit}
                        </p>
                        <p className="text-sm">Base Deposit</p>

                        <button
                            disabled={
                                disableAll ||
                                // must be base phase
                                // (data.user?.hasPlan && data.user?.nextPhase !== 0) ||
                                // cannot downgrade plan
                                (plan.baseDeposit * 100) < (data?.user?.baseUSDCents || 0n)
                                // NEW: require early window open
                                // !data.depositWindow?.allowed
                            }
                            onClick={() => handleSelectPlan(plan.baseDeposit)}
                            className="mt-4 bg-foreground hover:bg-hover hover:text-black hover:border hover:border-border-sec text-white w-full rounded-md py-2 disabled:opacity-60"
                        >
                          Select Plan
                        </button>

                        {/* <div className="border my-4" />
                        <p className="text-sm">Each Step Reward</p>
                        <h4 className="text-2xl font-semibold">${plan.stepReward}</h4>
                        <p className="mt-4 text-sm">Top-Up Requirements</p>

                        <div className="grid grid-cols-3 gap-2 mt-2">
                          {plan.topUps.map((top, i) => (
                              <div key={i} className="border rounded-lg py-2 text-center">
                                <p className="text-xs">Step {top.step}</p>
                                <h4 className="text-lg font-semibold">{top.amount}</h4>
                              </div>
                          ))}
                        </div> */}
                      </div>
                    </div>
                ))}
              </div>
            </section>
        )}
        {/* Staking Rewards */}
        {/* <section className="rounded-xl border p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">LP Claim</h3>
            <button
                // disabled={loading.claimAll || disableAll || !canClaimAll}
                onClick={() => actions.claimAll()}
                className="px-4 py-2 rounded-md border"
            >
              {loading.claimAll ? "Claiming…" : canClaimAll ? "Claim All" : "Nothing to claim"}
            </button>
          </div>

          <div className="grid md:grid-cols-3 gap-4 mt-4">
            <TrancheCard
                title="Base"
                tranche={data.user?.baseTranche}
                pending={data.pending?.p0}
                priceCents={data.priceCents}
                claimable={canClaimBase}
                onClaim={() => actions.claimPhase(0)}
                loading={loading.claimPhase}
            />
            <TrancheCard
                title="Half"
                tranche={data.user?.halfTranche}
                pending={data.pending?.p1}
                priceCents={data.priceCents}
                claimable={canClaimHalf}
                onClaim={() => actions.claimPhase(1)}
                loading={loading.claimPhase}
            />
            <TrancheCard
                title="Quarter"
                tranche={data.user?.quarterTranche}
                pending={data.pending?.p2}
                priceCents={data.priceCents}
                claimable={canClaimQuarter}
                onClaim={() => actions.claimPhase(2)}
                loading={loading.claimPhase}
            />
          </div>

          <div className="mt-4 text-sm">
            <span className="font-medium">Total Pending:</span>{" "}
            {data.pending?.total !== undefined ? `$${roundWithFormat(data.pending.total * (data.priceCents || 0n) / BigInt(10**18))}` : "—"}
          </div>
        </section> */}
        <CoinSalesCard/>
        <WithdrawStatsCard />
        <HistoryPanel />
        
        <ReferralLevals/>
        <VipRequirementsTable />

      </div>
  );
}

// ----------------- Small subcomponents -----------------
function TrancheCard({
                       title,
                       tranche,
                       pending,
                       priceCents,
                       claimable,
                       onClaim,
                       loading,
                     }: {
  title: string;
  tranche:
      | UserSnap['baseTranche']
      | undefined;
  pending?: bigint;
  priceCents?: bigint;
  claimable: boolean;
  onClaim: () => Promise<string>;
  loading: boolean;
}) {
  const disabled = loading || !claimable;
  const pendingFmt = pending !== undefined ? `$${roundWithFormat(pending * (priceCents || 0n) / BigInt(10**18))}` : "—";
  const pendingTokensFmt = pending !== undefined ? `~${roundWithFormat(pending * (80n) / 100n)}` : "—";
  const MAX_PAYOUTS = 4;
  const TOTAL = 12; // always
  // const unlocked = (tranche?.allowedCycles ?? 0) * MAX_PAYOUTS; // 4, 8, 12
  const made = Number(tranche?.currentCycle ?? 0) * MAX_PAYOUTS + (tranche?.payoutsMade ?? 0);

  return (
      <div className="rounded-xl border p-4">
        <div className="flex items-center justify-between">
          <div className="text-lg font-semibold">{title}</div>
          <span className={`text-xs px-2 py-0.5 rounded ${tranche?.active ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-800"}`}>
          {tranche?.active ? "Active" : "Inactive"}
        </span>
        </div>

        <div className="mt-2 text-sm">
          <div>Amount: <span className="font-medium">{fmtUSDc(tranche?.amountUSDCents)}</span></div>
          {/*<div>Payouts: <span className="font-medium">{tranche?.payoutsMade ?? 0}/4</span></div>*/}
          {/*<div>Payouts: <span className="font-medium">{tranche?.claimCounts ?? 0}/{(tranche?.availableCycles ?? 0)}</span></div>*/}
          <div>Payouts: <span className="font-medium">{tranche?.claimCounts ?? 0}/12</span></div>
          {/*<div>Payouts: <span className="font-medium">{made ?? 0}/12</span></div>*/}
          <div>Next Claim At: <span className="font-medium">{fmtTs(tranche?.nextClaimAt)}</span></div>
          <div>Pending: <span className="font-medium">{pendingFmt}</span></div>
          {/*<div>Pending Tokens: <span className="font-medium">{pendingTokensFmt}</span></div>*/}
          {tranche?.needsReactivate && (
              <div className="mt-2 text-xs text-amber-700">
                This tranche finished its cycle. Re-deposit the exact amount to unlock other claims.
              </div>
          )}
        </div>

        {/*<button*/}
        {/*    disabled={disabled}*/}
        {/*    onClick={onClaim}*/}
        {/*    className="mt-4 w-full rounded-md border py-2 disabled:opacity-60"*/}
        {/*>*/}
        {/*  {loading ? "Claiming…" : claimable ? `Claim ${title}` : "Nothing to claim"}*/}
        {/*</button>*/}
      </div>
  );
}


// --- helpers (put near the top of the file, below fmtUSDc/fmtTs) ---
function secsUntil(ts: number) {
  const now = Math.floor(Date.now() / 1000);
  return Math.max(0, ts - now);
}

function humanizeEta(seconds: number) {
  if (seconds <= 0) return "now";
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** True if this tranche has completed its first 40-day cycle (4 steps).
 *  Works whether user has actively claimed or just waited out the time windows.
 */
function trancheCompleted40d(
    tranche:
        | { amountUSDCents: bigint; active: boolean; needsReactivate: boolean; payoutsMade: number; nextClaimAt: bigint }
        | undefined,
    rewardPeriodSec?: bigint
): { done: boolean; unlockAt?: number; etaSec?: number } {
  if (!tranche || !rewardPeriodSec) return { done: false };
  // If the contract already marked completion, we're done.
  if (tranche.needsReactivate || (tranche.payoutsMade ?? 0) >= 4) return { done: true };

  // Time-based check: when would the 4th payout become due?
  const rp = Number(rewardPeriodSec);
  if (!rp || tranche.nextClaimAt === 0n) return { done: false };

  const made = tranche.payoutsMade ?? 0;
  const remaining = Math.max(0, 4 - made);
  if (remaining === 0) return { done: true };

  // nextClaimAt is when the NEXT payout becomes due; the last (4th) due time is:
  // lastDueAt = nextClaimAt + (remaining - 1) * rewardPeriod
  const nextDue = Number(tranche.nextClaimAt);
  const lastDueAt = nextDue + (remaining - 1) * rp;

  const now = Math.floor(Date.now() / 1000);
  if (now >= lastDueAt) return { done: true, unlockAt: lastDueAt, etaSec: 0 };

  return { done: false, unlockAt: lastDueAt, etaSec: lastDueAt - now };
}

const gt0 = (x?: bigint) => (x ?? 0n) > 0n;
