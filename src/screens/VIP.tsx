"use client";

import * as React from "react";
import {useProtocol, WindowViewWire} from "@/contexts/ProtocolContext";
import {formatUnits} from "viem";
import {fmtTs} from "@/screens/Plans";
import {useMemo} from "react";


/** ================== constants ================== */
// VIP requirements (USD)

// VIP monthly reward (USD) × 4 months
// VIP one-time reward (USD)
const VIP_ONETIME_USD  = [0, 50, 150, 800, 1400, 3000, 7000, 14000] as const;

// fixed monthly total per your spec
const VIP_MONTHLY_TOTAL = 4;

/** ================== utils ================== */
const clampPct = (num: number, den: number) =>
    den <= 0 ? 0 : Math.max(0, Math.min(100, Math.floor((num / den) * 100)));

const fmtUSD = (usd: number, min = 0) =>
    usd.toLocaleString(undefined, { style: "currency", currency: "USD", minimumFractionDigits: min });

const fmtUSDCents = (c?: bigint) =>
    (Number(c ?? 0n) / 100).toLocaleString(undefined, { style: "currency", currency: "USD" });

const numUSDCents = (c?: bigint) => (Number(c ?? 0n) / 100);

function fmtToken18(x?: bigint, digits = 4) {
    if (x === undefined) return "—";
    return (Number(x) / 1e18).toLocaleString(undefined, { maximumFractionDigits: digits });
}

function usdCentsToTokens(cents: bigint, priceCents?: bigint): bigint {
    if (!priceCents || priceCents === 0n) return 0n;
    // cents -> USD wad (1 cent = 1e16 wad), then tokens = (usdWad * 1e18) / priceCents
    return (cents * 10n ** 16n * 10n ** 18n) / priceCents;
}

function usdFromTokens(tokens18: bigint, priceCents?: bigint): number | null {
    if (!priceCents || priceCents === 0n) return null;
    // usdWad = tokens * priceCents / 1e18
    const usdWad = (tokens18 * priceCents) / 10n ** 18n;
    return Number(usdWad) / 1e18;
}

function Check({ ok }: { ok: boolean }) {
    return (
        <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                ok ? "bg-emerald-500 text-white" : "bg-gray-200 text-gray-500"
            }`}
        >
      {ok ? "✓" : "•"}
    </span>
    );
}

function Progress({ value }: { value: number }) {
    return (
        <div className="h-2 w-full rounded bg-gray-200">
            <div className="h-2 rounded bg-foreground" style={{ width: `${value}%` }} />
        </div>
    );
}

// map by level robustly (supports 0-based [0..7] or 1-based [1..7])

/** ================== component ================== */
export default function VipRequirementsTable() {
    const { data, actions } = useProtocol();

    const vipLevel = Number(data.vip?.currentLevel ?? 0);
    const progress = (data.vip?.vip as WindowViewWire) ?? undefined;
    const redeposit = (data.vip?.rede as WindowViewWire) ?? undefined;
    const tables = (data.vipTables) ?? undefined;
    console.log('vipTables', tables)
    const VIP_LEVELS =  useMemo(() => {
        return [
            { level: 1, self: numUSDCents(tables?.selfCents[1]),  directs: Number(tables?.directsMin[1] || 0), directsVip1: Number(tables?.directsVip1Min[1] || 0), team: Number(tables?.teamMin[1] || 0), oneTime: numUSDCents(tables?.oneTimeCents[1]) },
            { level: 2, self: numUSDCents(tables?.selfCents[2]),  directs: Number(tables?.directsMin[2] || 0), directsVip1: Number(tables?.directsVip1Min[2] || 0), team: Number(tables?.teamMin[2] || 0), oneTime: numUSDCents(tables?.oneTimeCents[2]) },
            { level: 3, self: numUSDCents(tables?.selfCents[3]),  directs: Number(tables?.directsMin[3] || 0), directsVip1: Number(tables?.directsVip1Min[3] || 0), team: Number(tables?.teamMin[3] || 0), oneTime: numUSDCents(tables?.oneTimeCents[3]) },
            { level: 4, self: numUSDCents(tables?.selfCents[4]),  directs: Number(tables?.directsMin[4] || 0), directsVip1: Number(tables?.directsVip1Min[4] || 0), team: Number(tables?.teamMin[4] || 0), oneTime: numUSDCents(tables?.oneTimeCents[4]) },
            { level: 5, self: numUSDCents(tables?.selfCents[5]), directs: Number(tables?.directsMin[5] || 0), directsVip1: Number(tables?.directsVip1Min[5] || 0), team: Number(tables?.teamMin[5] || 0), oneTime: numUSDCents(tables?.oneTimeCents[5]) },
            { level: 6, self: numUSDCents(tables?.selfCents[6]), directs: Number(tables?.directsMin[6] || 0), directsVip1: Number(tables?.directsVip1Min[6] || 0), team: Number(tables?.teamMin[6] || 0), oneTime: numUSDCents(tables?.oneTimeCents[6]) },
            { level: 7, self: numUSDCents(tables?.selfCents[7]), directs: Number(tables?.directsMin[7] || 0), directsVip1: Number(tables?.directsVip1Min[7] || 0), team: Number(tables?.teamMin[7] || 0), oneTime: numUSDCents(tables?.oneTimeCents[7]) },
        ]
    }, [tables]);

    const VIP_MONTHLY_USD = useMemo(() => {
        return [
            0,
            numUSDCents(tables?.vipPerClaimCents[1]),
            numUSDCents(tables?.vipPerClaimCents[2]),
            numUSDCents(tables?.vipPerClaimCents[3]),
            numUSDCents(tables?.vipPerClaimCents[4]),
            numUSDCents(tables?.vipPerClaimCents[5]),
            numUSDCents(tables?.vipPerClaimCents[6]),
            numUSDCents(tables?.vipPerClaimCents[7]),
        ]
    }, [tables]);

    const REDEP_SLEF = useMemo(() => {
        return [
            numUSDCents(tables?.redeAllowed[0]),
            numUSDCents(tables?.redeAllowed[1]),
            numUSDCents(tables?.redeAllowed[2]),
            numUSDCents(tables?.redeAllowed[3]),
            numUSDCents(tables?.redeAllowed[4]),
            numUSDCents(tables?.redeAllowed[5]),
            numUSDCents(tables?.redeAllowed[6]),
        ]
    }, [tables]);

    function getNextVipReq(currentLevel: number) {
        if (currentLevel >= 7) return null;
        return VIP_LEVELS.find(v => v.level === currentLevel + 1) ?? null;
    }

    console.log('progress redeposit',{tables, redeposit, progress, vip: data.vip})
    // metrics with fallbacks
    const selfStakeCents = (data.user?.baseUSDCents ?? 0n) as bigint;
    const directs        = Number(data.referral?.directReferrals ?? 0);
    const directsVip1    = Number(data.vip?.directsVip1 ?? 0);
    const teamSize       = Number(data.referral?.teamMembers ?? 0);

    // compute smart-claim + pending using the struct you provided
    const { canClaimVIP, pendingVipTokens } = React.useMemo(() => {
        return {
            canClaimVIP: (data.claimVip?.amountUSDT || 0n) > 0n,
            pendingVipTokens: (data.claimVip?.amountUSDT || 0n),
        };
    }, [data.claimVip?.amountUSDT]);
    console.log('data.claimVip', data.claimVip)
    const { loading } = actions;
    const disableAll =
        loading.deposit ||
        loading.approveUsdt ||
        loading.claimAll ||
        loading.claimPhase ||
        loading.claimReferral ||
        loading.claimVIP;

    return (
        <>
            {/* Referral */}
            <section className="rounded-xl border p-4">
                <div className="flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Referral</h3>
                    {/*<button*/}
                    {/*    disabled={loading.claimReferral || disableAll || !canClaimReferral}*/}
                    {/*    onClick={() => {*/}
                    {/*      const confirmed = confirm(`You will receive ${Number(formatOrDash(data.referral?.availableReferralTokens)) / Number(data.priceUSD)} AMZ, do you wish to continue?`)*/}
                    {/*      if(confirmed) {*/}
                    {/*        actions.claimReferral()*/}
                    {/*      }*/}
                    {/*    }}*/}
                    {/*    className="px-4 py-2 rounded-md border"*/}
                    {/*>*/}
                    {/*  {loading.claimReferral ? "Claiming…" : canClaimReferral ? "Claim Referral" : "Nothing to claim"}*/}
                    {/*</button>*/}
                </div>
                <div className="grid md:grid-cols-4 gap-4 mt-4">
                    <InfoTile label="Referral Rewards Received" value={`${fmtUSDc(data.referral?.availableReferralUSDCents)}`} />
                    {/*<InfoTile label="Available (USD est.)" value={fmtUSDc(data.referral?.availableReferralUSDCents)} />*/}
                    <InfoTile label="Direct Referrals" value={String(data.referral?.directReferrals ?? "—")} />
                    <InfoTile label="Your Team Members" value={String(data.referral?.teamMembers ?? "—")} />
                    <InfoTile label="Team Deposits" value={fmtUSDc(data.referral?.teamDepositsCents)} />
                    <InfoTile label="Fast Track Achieved" value={`${data.referral?.unlocked ? 'Yes' : 'No'}`} />
                    <InfoTile label="Fast Track Directs" value={`${data.referral?.directsInWindow || 0}`} />
                    {/*<InfoTile label="Fast Track Achieved" value={`${data.referral?.unlocked ? 'Yes' : 'No'}`} />*/}
                    <InfoTile label="Fast Track Started At" value={fmtTs(data.referral?.windowStart)} />
                    <InfoTile label="Fast Track End/s At" value={fmtTs(data.referral?.windowEnd)} />
                </div>
            </section>
            {/* VIP header + smart claim + pending summary */}
            <section className="rounded-xl border p-4">
                <div className="flex items-center justify-between gap-3">
                    <h3 className="text-lg font-semibold">VIP</h3>

                    <div className="flex items-center gap-3">
                        {/* Pending VIP Rewards */}
                        <div className="text-sm tabular-nums">
                            <span className="text-muted-foreground mr-1">Pending:</span>
                            <span className="font-medium">{fmtUSDCents(pendingVipTokens)}</span>
                        </div>

                        <button
                            disabled={loading.claimVIP || disableAll || !canClaimVIP}
                            onClick={() => actions.claimVIP()}
                            className="px-4 py-2 rounded-md border disabled:opacity-60"
                            title={
                                canClaimVIP
                                    ? "Claim VIP rewards"
                                        : "No VIP rewards available"
                            }
                        >
                            {loading.claimVIP ? "Claiming…" : canClaimVIP ? "Claim VIP Rewards" : "No VIP rewards"}
                        </button>
                    </div>
                </div>

                {/*<div className="mt-3 grid gap-2">*/}
                {/*    <div className="flex items-center gap-2">*/}
                {/*        <span className="text-sm text-muted-foreground">VIP Level</span>*/}
                {/*        <span className="font-semibold">VIP {vipLevel}</span>*/}
                {/*    </div>*/}
                {/*</div>*/}

                {/* Progress to next VIP */}
                {(() => {
                    const currentLevel = vipLevel;
                    const nextReq = getNextVipReq(currentLevel);
                    if (!nextReq) {
                        return (
                            <div className="mt-4 rounded-lg border p-4 bg-card/50">
                                <div className="font-semibold">Max VIP reached 🎉</div>
                                <p className="text-sm text-muted-foreground">You’re already VIP 7.</p>
                            </div>
                        );
                    }

                    const pctSelf = clampPct(Number(selfStakeCents), nextReq.self * 100);
                    const pctDirects = nextReq.directs > 0 ? clampPct(directs, nextReq.directs) : 100;
                    const pctDirVip1 = nextReq.directsVip1 > 0 ? clampPct(directsVip1, nextReq.directsVip1) : 100;
                    const pctTeam = nextReq.team > 0 ? clampPct(teamSize, nextReq.team) : 100;

                    const okSelf = selfStakeCents >= BigInt(nextReq.self * 100);
                    const okDirects = nextReq.directs === 0 || directs >= nextReq.directs;
                    const okDirVip1 = nextReq.directsVip1 === 0 || directsVip1 >= nextReq.directsVip1;
                    const okTeam = nextReq.team === 0 || teamSize >= nextReq.team;

                    return (
                        <div className="mt-4 rounded-lg border p-4 bg-card/50">
                            <div className="mb-2 flex items-center justify-between">
                                <div className="font-semibold">Progress to VIP {nextReq.level}</div>
                                <div className="text-xs text-muted-foreground">Current: VIP {vipLevel}</div>
                            </div>

                            {/* Self Stake */}
                            <div className="mt-3">
                                <div className="flex items-center justify-between text-sm mb-2">
                                    <div className="flex items-center gap-2 mb-2">
                                        <Check ok={okSelf} />
                                        <span>Self Stake</span>
                                    </div>
                                    <div className="tabular-nums">
                                        {fmtUSDCents(selfStakeCents)} / {fmtUSD(nextReq.self)}
                                    </div>
                                </div>
                                <Progress value={pctSelf} />
                            </div>

                            {/* Directs */}
                            {nextReq.directs > 0 && (
                                <div className="mt-3">
                                    <div className="flex items-center justify-between text-sm mb-2">
                                        <div className="flex items-center gap-2 mb-2">
                                            <Check ok={okDirects} />
                                            <span>Direct Referrals</span>
                                        </div>
                                        <div className="tabular-nums">
                                            {directs} / {nextReq.directs}
                                        </div>
                                    </div>
                                    <Progress value={pctDirects} />
                                </div>
                            )}

                            {/* Directs with VIP1 */}
                            {nextReq.directsVip1 > 0 && (
                                <div className="mt-3">
                                    <div className="flex items-center justify-between text-sm mb-2">
                                        <div className="flex items-center gap-2">
                                            <Check ok={okDirVip1} />
                                            <span>Directs with VIP1</span>
                                        </div>
                                        <div className="tabular-nums">
                                            {directsVip1} / {nextReq.directsVip1}
                                        </div>
                                    </div>
                                    <Progress value={pctDirVip1} />
                                </div>
                            )}

                            {/* Team size */}
                            {nextReq.team > 0 && (
                                <div className="mt-3">
                                    <div className="flex items-center justify-between text-sm mb-2">
                                        <div className="flex items-center gap-2">
                                            <Check ok={okTeam} />
                                            <span>Your Team Members</span>
                                        </div>
                                        <div className="tabular-nums">
                                            {teamSize} / {nextReq.team}
                                        </div>
                                    </div>
                                    <Progress value={pctTeam} />
                                </div>
                            )}

                            <div className="mt-4 text-xs text-muted-foreground">
                                Hit all checks above to unlock VIP {nextReq.level}. Self stake shown is your current base plan amount.
                            </div>
                        </div>
                    );
                })()}
            </section>

            {/* Full table */}
            {/* VIP Levels (responsive) */}
            <section className="rounded-xl border p-4">
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-lg font-semibold">VIP Levels</h3>
                    <div className="text-sm text-muted-foreground">Current: VIP {vipLevel}</div>
                </div>

                {/* ≥ md: real table */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="border-b bg-muted/30">
                        <tr className="text-left">
                            <th className="px-3 py-2">Level</th>
                            <th className="px-3 py-2">Self Stake</th>
                            <th className="px-3 py-2">Directs</th>
                            <th className="px-3 py-2 hidden lg:table-cell">Directs w/ VIP1</th>
                            <th className="px-3 py-2 hidden lg:table-cell">Team Size</th>
                            <th className="px-3 py-2">Eligible</th>
                            <th className="px-3 py-2">One-Time</th>
                            <th className="px-3 py-2">Salary</th>
                            <th className="px-3 py-2 hidden xl:table-cell">Next Salary At</th>
                        </tr>
                        </thead>
                        <tbody>
                        {VIP_LEVELS.map((req) => {
                            let p: WindowViewWire | undefined = progress;
                            if(Number(progress?.level || 0n) != req.level) p = undefined;
                            const monthsClaimed = p?.claimsMade ?? 0;
                            const oneTimeClaimed = Boolean(data.vip?.oneTimeClaimed[req.level - 1]);
                            const nextAt = p?.nextAt ?? 0n;

                            const okSelf    = selfStakeCents >= BigInt(req.self * 100);
                            const okDirects = req.directs === 0 || directs >= req.directs;
                            const okVip1    = req.directsVip1 === 0 || directsVip1 >= req.directsVip1;
                            const okTeam    = req.team === 0 || teamSize >= req.team;
                            const eligible  = okSelf && okDirects && okVip1 && okTeam && Number(vipLevel || 0n) == req.level;

                            return (
                                <tr key={req.level} className="border-b last:border-b-0">
                                    <td className="px-3 py-2 font-medium">VIP {req.level}</td>
                                    <td className="px-3 py-2">
                                        {fmtUSD(req.self)}{" "}
                                        {/*<span className="text-xs text-muted-foreground">({fmtUSDCents(selfStakeCents)})</span>*/}
                                    </td>
                                    <td className="px-3 py-2">
                                        {req.directs > 0 ? `${directs} / ${req.directs}` : "—"}
                                    </td>
                                    <td className="px-3 py-2 hidden lg:table-cell">
                                        {req.directsVip1 > 0 ? `${directsVip1} / ${req.directsVip1}` : "—"}
                                    </td>
                                    <td className="px-3 py-2 hidden lg:table-cell">
                                        {req.team > 0 ? `${teamSize} / ${req.team}` : "—"}
                                    </td>
                                    <td className="px-3 py-2">
                <span className={`inline-flex rounded px-2 py-0.5 text-xs ${
                    eligible ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"
                }`}>
                  {eligible ? "Eligible" : "Not yet"}
                </span>
                                    </td>
                                    <td className="px-3 py-2">
                <span className={`inline-flex rounded px-2 py-0.5 text-xs ${
                    oneTimeClaimed ? "bg-emerald-500/15 text-emerald-700" : "bg-gray-200 text-gray-700"
                }`}>
                  {oneTimeClaimed ? "Claimed" : "Unclaimed"} (${req.oneTime})
                </span>
                                    </td>
                                    <td className="px-3 py-2 tabular-nums">
                                        {monthsClaimed}/{4} ({fmtUSD(VIP_MONTHLY_USD[req.level])}/claim)
                                    </td>
                                    <td className="px-3 py-2 hidden xl:table-cell">
                                        {nextAt > 0n ? new Date(Number(nextAt) * 1000).toLocaleString() : "—"}
                                    </td>
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>

                {/* < md: card list */}
                <div className="md:hidden space-y-3">
                    {VIP_LEVELS.map((req) => {
                        let p: WindowViewWire | undefined = progress;
                        if(Number(progress?.level || 0n) != req.level) p = undefined;
                        const monthsClaimed = p?.claimsMade ?? 0;
                        const oneTimeClaimed = Boolean(data.vip?.oneTimeClaimed[req.level - 1]);
                        const nextAt = p?.nextAt ?? 0n;

                        const okSelf    = selfStakeCents >= BigInt(req.self * 100);
                        const okDirects = req.directs === 0 || directs >= req.directs;
                        const okVip1    = req.directsVip1 === 0 || directsVip1 >= req.directsVip1;
                        const okTeam    = req.team === 0 || teamSize >= req.team;
                        const eligible  = okSelf && okDirects && okVip1 && okTeam && Number(vipLevel || 0n) == req.level;

                        return (
                            <div key={req.level} className="rounded-lg border p-3">
                                <div className="flex items-center justify-between">
                                    <div className="font-medium">VIP {req.level}</div>
                                    <span className={`inline-flex rounded px-2 py-0.5 text-xs ${
                                        eligible ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"
                                    }`}>
              {eligible ? "Eligible" : "Not yet"}
            </span>
                                </div>

                                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                                    <LabelVal label="Self Stake" value={`${fmtUSD(req.self)}`} />
                                    {req.directs > 0 && <LabelVal label="Directs" value={`${directs}/${req.directs}`} />}
                                    {req.directsVip1 > 0 && <LabelVal label="VIP1 Directs" value={`${directsVip1}/${req.directsVip1}`} />}
                                    {req.team > 0 && <LabelVal label="Team" value={`${teamSize}/${req.team}`} />}
                                    <LabelVal
                                        label="One-Time"
                                        value={(oneTimeClaimed ? "Claimed" : "Unclaimed") + `  (${req.oneTime})`}
                                    />
                                    <LabelVal
                                        label="Salary"
                                        value={`${monthsClaimed}/4 (${fmtUSD(VIP_MONTHLY_USD[req.level])}/claim)`}
                                    />
                                    {nextAt > 0n && (
                                        <LabelVal label="Next Salary" value={new Date(Number(nextAt) * 1000).toLocaleString()} />
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>
            <section className="rounded-xl border p-4">
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-lg font-semibold">Redeposit Rewards</h3>
                    <div className="text-sm text-muted-foreground">Current Team Count: {redeposit?.redeTeamCount ?? 0}</div>
                </div>

                {/* ≥ md: real table */}
                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="border-b bg-muted/30">
                        <tr className="text-left">
                            <th className="px-3 py-2">Level</th>
                            <th className="px-3 py-2">Self Stake</th>
                            <th className="px-3 py-2">Directs</th>
                            {/*<th className="px-3 py-2 hidden lg:table-cell">Directs w/ VIP1</th>*/}
                            <th className="px-3 py-2 hidden lg:table-cell">Team Size</th>
                            <th className="px-3 py-2">Eligible</th>
                            <th className="px-3 py-2">Salary</th>
                            <th className="px-3 py-2 hidden xl:table-cell">Next Salary At</th>
                        </tr>
                        </thead>
                        <tbody>
                        {VIP_LEVELS.map((req) => {
                            let p: WindowViewWire | undefined = redeposit;
                            if(Number(redeposit?.level || 0n) != req.level) p = undefined;
                            const monthsClaimed = p?.claimsMade ?? 0;
                            const oneTimeClaimed = Boolean(p?.oneTimeClaimed);
                            const nextAt = p?.nextAt ?? 0n;

                            const okSelf    = selfStakeCents >= BigInt(req.self * 100);
                            const okDirects = req.directs === 0 || (p?.redeDirectCount || 0n) >= req.directs;
                            // const okVip1    = req.directsVip1 === 0 || 0 >= req.directsVip1;
                            const okTeam    = req.team === 0 || (p?.redeTeamCount || 0n) >= req.team;
                            const eligible  = okSelf && okTeam && p?.open && Number(p?.level || 0n) == req.level;

                            return (
                                <tr key={req.level} className="border-b last:border-b-0">
                                    <td className="px-3 py-2 font-medium">VIP {req.level}</td>
                                    <td className="px-3 py-2">
                                        {fmtUSD(REDEP_SLEF[req.level-1])}{" "}
                                        {/*<span className="text-xs text-muted-foreground">({fmtUSDCents(selfStakeCents)})</span>*/}
                                    </td>
                                    {/*<td className="px-3 py-2">*/}
                                    {/*    {req.directs > 0 ? `${Number(p?.redeDirectCount || 0n)} / ${req.directs}` : "—"}*/}
                                    {/*</td>*/}
                                    <td className="px-3 py-2 hidden lg:table-cell">
                                        {req.team > 0 ? `${Number(p?.redeTeamCount || 0n)} / ${req.team}` : "—"}
                                    </td>
                                    <td className="px-3 py-2">
                <span className={`inline-flex rounded px-2 py-0.5 text-xs ${
                    eligible ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"
                }`}>
                  {eligible ? "Eligible" : "Not yet"}
                </span>
                                    </td>
                                    <td className="px-3 py-2 tabular-nums">
                                        {monthsClaimed}/{4} ({fmtUSD(VIP_MONTHLY_USD[req.level])}/claim)
                                    </td>
                                    <td className="px-3 py-2 hidden xl:table-cell">
                                        {nextAt > 0n ? new Date(Number(nextAt) * 1000).toLocaleString() : "—"}
                                    </td>
                                </tr>
                            );
                        })}
                        </tbody>
                    </table>
                </div>

                {/* < md: card list */}
                <div className="md:hidden space-y-3">
                    {VIP_LEVELS.map((req) => {
                        let p: WindowViewWire | undefined = redeposit;
                        if(Number(redeposit?.level || 0n) != req.level) p = undefined;
                        const monthsClaimed = p?.claimsMade ?? 0;
                        const oneTimeClaimed = Boolean(p?.oneTimeClaimed);
                        const nextAt = p?.nextAt ?? 0n;

                        const okSelf    = selfStakeCents >= BigInt(req.self * 100);
                        // const okDirects = req.directs === 0 || (p?.redeDirectCount || 0n) >= req.directs;
                        // const okVip1    = req.directsVip1 === 0 || 0 >= req.directsVip1;
                        const okTeam    = req.team === 0 || (p?.redeTeamCount || 0n) >= req.team;
                        const eligible  = okSelf && okTeam && p?.open && Number(p?.level || 0n) == req.level;

                        return (
                            <div key={req.level} className="rounded-lg border p-3">
                                <div className="flex items-center justify-between">
                                    <div className="font-medium">VIP {req.level}</div>
                                    <span className={`inline-flex rounded px-2 py-0.5 text-xs ${
                                        eligible ? "bg-emerald-500/15 text-emerald-700" : "bg-amber-500/15 text-amber-700"
                                    }`}>
              {eligible ? "Eligible" : "Not yet"}
            </span>
                                </div>

                                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                                    <LabelVal label="Self Stake" value={`${fmtUSD(REDEP_SLEF[req.level-1])}`} />
                                    {/*{req.directs > 0 && <LabelVal label="Directs" value={`${Number(p?.redeDirectCount || 0n)}/${req.directs}`} />}*/}
                                    {req.team > 0 && <LabelVal label="Team" value={`${Number(p?.redeTeamCount || 0n)}/${req.team}`} />}
                                    <LabelVal
                                        label="Salary"
                                        value={`${monthsClaimed}/4 (${fmtUSD(VIP_MONTHLY_USD[req.level])}/claim)`}
                                    />
                                    {nextAt > 0n && (
                                        <LabelVal label="Next Salary" value={new Date(Number(nextAt) * 1000).toLocaleString()} />
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>
            <section>
                {data.treasuryBeneficiary && <>
                    <button
                        className="px-4 py-2 rounded-md border disabled:opacity-60 mt-4"
                        onClick={actions.distributeTokens} disabled={actions.loading.distributeTokens}>
                        Claim Fees
                    </button>
                </>}
            </section>
        </>
    );
}
function LabelVal({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div>
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="tabular-nums">{value}</div>
        </div>
    );
}


function InfoTile({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-sm font-medium mt-1">{value}</div>
        </div>
    );
}
function formatOrDash(v?: bigint) {
    if (v !== undefined) {
        const fmt = formatUnits(v, 18);
        return Number(fmt) > 0.00000005 ? fmt : "-";
    } else {
        return "—";
    }
}
function fmtUSDc(cents?: bigint | number) {
    if (cents === undefined) return "-";
    const c = typeof cents === "number" ? BigInt(cents) : cents;
    const s = (Number(c) / 100).toFixed(2);
    return `$${s}`;
}
