"use client";

import React, { useMemo, useState } from "react";
import { Address, formatUnits } from "viem";
import { useProtocol } from "@/contexts/ProtocolContext";
import { roundWithFormat } from "@/blockchain/roundsNumber";
import Countdown, { ClaimCountdown } from "@/components/Countdown";
import VipRequirementsTable from "@/screens/VIP";
import HistoryPanel from "@/components/History";
import WithdrawStatsCard from "@/components/WithdrawStatsCard";
import CoinSalesCard from "@/components/CoinSaleCard";
import ReferralLevals from "@/components/ReferralLevels";
import TestBalance from "@/components/BalanceCheck";
type Plan = {
  name: string;
  baseDeposit: number; // in USD
  stepReward: number; // in USD per step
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
  const fmtDate = (ts: number) =>
    ts
      ? new Date(ts * 1000).toLocaleString(undefined, {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true, // <--- THIS MAKES IT 12-HOUR FORMAT
        })
      : "—";
  const { data, actions } = useProtocol();
  console.log("data", data);

  const usdtReadable = data?.user?.usdtBalance
    ? formatUnits(data.user.usdtBalance, 18)
    : "0";
    
  function safeFormatUnits(value?: bigint | string, decimals = 18) {
    if (value === undefined || value === null) return "0";

    let big: bigint;

    try {
      big = typeof value === "string" ? BigInt(value) : value;
    } catch (err) {
      console.error("Invalid bigint input:", value);
      return "0";
    }

    try {
      return formatUnits(big, decimals);
    } catch (err) {
      console.error("formatUnits error:", err);
      return "0";
    }
  }

  return (
    <div className="grid gap-2 md:p-6 p-4">
      <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-xl border p-4">
          <div className="text-sm text-muted-foreground">
            Total Deposited Amount
          </div>
          <div className="text-xl font-semibold">
            {safeFormatUnits(data?.history?.deposits?.[0]?.amount, 18)}
          </div>
        </div>
        <div className="rounded-xl border p-4">
          <div className="text-sm text-muted-foreground">
            Available To Withdraw
          </div>
          <div className="text-xl font-semibold">{data?.withdrawable}</div>
        </div>
        <div className="rounded-xl border p-4">
          <div className="text-sm text-muted-foreground">USDT Balance</div>
          <div className="text-xl font-semibold">{usdtReadable}</div>
        </div>
        <div className="rounded-xl border p-4">
          <div className="text-sm text-muted-foreground">Current ROI</div>
          <div className="text-2xl font-semibold">{data?.pendingROI}</div>
        </div>
        <div className="rounded-xl border p-4">
          <div className="text-sm text-muted-foreground">Next Claim In</div>
          <div className="text-xxl font-semibold">
            {fmtDate(data.nextClaim ? Number(data?.nextClaim) : 0)}
          </div>
        </div>
      </section>
      <CoinSalesCard />
      <WithdrawStatsCard />
      {
        <section>
          <h2 className="text-lg font-semibold mb-3">Booster Plans</h2>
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
                  <p className="text-4xl font-bold">{plan.baseDeposit}</p>
                  <p className="text-sm">Base Deposit</p>

                  <button
                    onClick={() => actions.buyBooster(plan.baseDeposit)}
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
      }

      <HistoryPanel />
      <TestBalance />
      <ReferralLevals />
      {/* <VipRequirementsTable /> */}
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
    | {
        amountUSDCents: bigint;
        active: boolean;
        needsReactivate: boolean;
        payoutsMade: number;
        nextClaimAt: bigint;
      }
    | undefined,
  rewardPeriodSec?: bigint
): { done: boolean; unlockAt?: number; etaSec?: number } {
  if (!tranche || !rewardPeriodSec) return { done: false };
  // If the contract already marked completion, we're done.
  if (tranche.needsReactivate || (tranche.payoutsMade ?? 0) >= 4)
    return { done: true };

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
