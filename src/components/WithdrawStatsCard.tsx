"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { useProtocol } from "@/contexts/ProtocolContext";

// ---------- small helpers ----------
const fmtUSDc = (c?: bigint) =>
    c === undefined ? "—" : (Number(c) / 100).toLocaleString(undefined, { style: "currency", currency: "USD" });

const fmtTok = (x?: bigint) =>
    x === undefined ? "—" : (Number(x) / 1e18).toLocaleString(undefined, { maximumFractionDigits: 6 });

const fmtDate = (s?: bigint) =>
    !s || s === 0n ? "—" : new Date(Number(s) * 1000).toLocaleString();

type Countdown = { due: boolean; d: number; h: number; m: number; s: number; target: number };

function useCountdown(targetSec?: bigint): Countdown {
    const targetMs = targetSec && targetSec > 0n ? Number(targetSec) * 1000 : 0;
    const [now, setNow] = useState<number>(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(id);
    }, []);
    const remaining = Math.max(0, (targetMs || 0) - now);
    const due = !targetMs || remaining === 0;
    const d = Math.floor(remaining / 86400000);
    const h = Math.floor((remaining % 86400000) / 3600000);
    const m = Math.floor((remaining % 3600000) / 60000);
    const s = Math.floor((remaining % 60000) / 1000);
    return { due, d, h, m, s, target: Math.floor((targetMs || 0) / 1000) };
}

// ---------- component ----------
export default function WithdrawStatsCard() {
    const { data, actions } = useProtocol();
    const { withdraw } = data;
    const loading = actions.loading.claimReferral;

    // Try to read on-chain next-claim-at; fallback to last+86400s if fn missing
    const nextRefAt = useMemo(() => {
        const last = data.withdraw?.lastReferralClaimAt ?? 0n;
        const period = data.claimPeriod ?? 86400n;

        return last === 0n ? 0n : last + period;
    }, [data.withdraw?.lastReferralClaimAt, data.claimPeriod])


    const cd = useCountdown(nextRefAt);

    const minCents = 10n; // mirrors current require(gross >= 10, "Min $10 claim")
    const canClaim =
        (withdraw?.availableWithdraw ?? 0n) >= minCents &&
        cd.due &&
        !actions.loading.claimReferral;

    const disableAll =
        actions.loading.deposit ||
        actions.loading.approveUsdt ||
        actions.loading.claimAll ||
        actions.loading.claimPhase ||
        actions.loading.claimVIP;

    const onClaim = async () => {
        try {
            await actions.claimReferral();
            toast.success("Withdraw Successfully claimed!");
            actions.refetch();
        } catch (e: any) {
            // toast handled in runTx already
        }
    };

    return (
        <section className="rounded-xl border p-4 space-y-4">
            <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">Withdrawals</h3>
                <div className="flex items-center justify-center gap-2">
                    <button
                        onClick={() => actions.refetch()}
                        className="px-4 py-2 text-sm rounded-md border disabled:opacity-60"
                        disabled={actions.loading.claimReferral || disableAll}
                    >
                        Refresh
                    </button>
                    <button
                        onClick={() => actions.refetch()}
                        className="px-4 py-2 text-sm rounded-md border disabled:opacity-60"
                        disabled={actions.loading.claimReferral || disableAll}
                    >
                        Boost
                    </button>
                    <button
                        disabled={!canClaim || disableAll || loading}
                        onClick={onClaim}
                        className="px-4 py-2 text-sm rounded-md border disabled:opacity-60"
                    >
                        {loading ? "Claiming…" : cd.due ? "Withdraw Tokens" : "Claim locked"}
                    </button>
                </div>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Tile label="Withdraw Available (USD)" value={fmtUSDc(withdraw?.availableWithdraw)} />
                <Tile label="Withdraw Available (ABC)" value={fmtTok(withdraw?.availableWithdrawTokens)} />
                <Tile label="Total Withdrawn (USD)" value={fmtUSDc(withdraw?.totalWithdrawn)} />
                <Tile label="Total Withdrawn (ABC)" value={fmtTok(withdraw?.totalTokensWithdrawn)} />
            </div>

            {/* Timing / countdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Tile label="Last Claimed" value={fmtDate(withdraw?.lastReferralClaimAt)} />
                <div className="rounded-lg border p-3">
                    <div className="text-xs text-muted-foreground">Next Claim</div>
                    {cd.due ? (
                        canClaim ? (<div className="mt-1 font-semibold">Ready now</div>) : (<div className="mt-1 font-semibold">Not Available</div>)
                    ) : (
                        <div className="mt-1 font-semibold tabular-nums">
                            {cd.d}d {cd.h}h {cd.m}m {cd.s}s
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}

function Tile({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="mt-1 font-semibold">{value}</div>
        </div>
    );
}
