"use client";

import * as React from "react";
import { useMemo } from "react";

/** ================== static mock data ================== */

const staticTables = {
  selfCents: [0, 10000, 20000, 30000, 40000, 60000, 80000, 100000],
  directsMin: [0, 0, 0, 0, 0, 0, 0, 0],
  directsVip1Min: [0, 0, 0, 0, 0, 0, 0, 0],
  teamMin: [0, 2, 4, 6, 8, 10, 12, 14],
  oneTimeCents: [0, 5000, 15000, 30000, 60000, 120000, 200000, 300000],
  vipPerClaimCents: [0, 2000, 5000, 8000, 12000, 15000, 20000, 25000],
  redeAllowed: [0, 10000, 20000, 30000, 40000, 60000, 70000],
};

const staticRede = {
  level: 1n,
  claimsMade: 1,
  nextAt: BigInt(Math.floor(Date.now() / 1000) + 86400),
  redeTeamCount: 5n,
  redeDirectCount: 2n,
  oneTimeClaimed: false,
  open: true,
};

const staticVIP = {
  currentLevel: 1n,
};

const staticUser = {
  baseUSDCents: 40000n,
};

const staticReferral = {
  directReferrals: 10,
  teamMembers: 32,
};

const staticClaimVip = {
  amountUSDT: 0n,
};

/** ================== utils ================== */

/* formatters */
const numUSDCents = (c?: bigint) => Number(c ?? 0n) / 100;

const fmtUSD = (usd: number, min = 0) =>
  usd.toLocaleString(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: min,
  });

/** ================== component ================== */

export default function VipRequirementsTable() {
  const vipLevel = Number(staticVIP.currentLevel ?? 0);
  const redeposit = staticRede;
  const tables = staticTables;

  const VIP_LEVELS = useMemo(() => {
    return [
      {
        level: 1,
        self: numUSDCents(tables?.selfCents[1]),
        directs: tables.directsMin[1],
        directsVip1: tables.directsVip1Min[1],
        team: tables.teamMin[1],
        oneTime: numUSDCents(tables.oneTimeCents[1]),
      },
      {
        level: 2,
        self: numUSDCents(tables.selfCents[2]),
        directs: tables.directsMin[2],
        directsVip1: tables.directsVip1Min[2],
        team: tables.teamMin[2],
        oneTime: numUSDCents(tables.oneTimeCents[2]),
      },
      {
        level: 3,
        self: numUSDCents(tables.selfCents[3]),
        directs: tables.directsMin[3],
        directsVip1: tables.directsVip1Min[3],
        team: tables.teamMin[3],
        oneTime: numUSDCents(tables.oneTimeCents[3]),
      },
      {
        level: 4,
        self: numUSDCents(tables.selfCents[4]),
        directs: tables.directsMin[4],
        directsVip1: tables.directsVip1Min[4],
        team: tables.teamMin[4],
        oneTime: numUSDCents(tables.oneTimeCents[4]),
      },
      {
        level: 5,
        self: numUSDCents(tables.selfCents[5]),
        directs: tables.directsMin[5],
        directsVip1: tables.directsVip1Min[5],
        team: tables.teamMin[5],
        oneTime: numUSDCents(tables.oneTimeCents[5]),
      },
      {
        level: 6,
        self: numUSDCents(tables.selfCents[6]),
        directs: tables.directsMin[6],
        directsVip1: tables.directsVip1Min[6],
        team: tables.teamMin[6],
        oneTime: numUSDCents(tables.oneTimeCents[6]),
      },
      {
        level: 7,
        self: numUSDCents(tables.selfCents[7]),
        directs: tables.directsMin[7],
        directsVip1: tables.directsVip1Min[7],
        team: tables.teamMin[7],
        oneTime: numUSDCents(tables.oneTimeCents[7]),
      },
    ];
  }, [tables]);

  const VIP_MONTHLY_USD = useMemo(() => {
    return [
      0,
      numUSDCents(tables.vipPerClaimCents[1]),
      numUSDCents(tables.vipPerClaimCents[2]),
      numUSDCents(tables.vipPerClaimCents[3]),
      numUSDCents(tables.vipPerClaimCents[4]),
      numUSDCents(tables.vipPerClaimCents[5]),
      numUSDCents(tables.vipPerClaimCents[6]),
      numUSDCents(tables.vipPerClaimCents[7]),
    ];
  }, [tables]);

  const REDEP_SELF = useMemo(() => {
    return [
      numUSDCents(tables.redeAllowed[0]),
      numUSDCents(tables.redeAllowed[1]),
      numUSDCents(tables.redeAllowed[2]),
      numUSDCents(tables.redeAllowed[3]),
      numUSDCents(tables.redeAllowed[4]),
      numUSDCents(tables.redeAllowed[5]),
      numUSDCents(tables.redeAllowed[6]),
    ];
  }, [tables]);

  const selfStakeCents = staticUser.baseUSDCents;
  const teamSize = staticReferral.teamMembers;

  const canClaimVIP = staticClaimVip.amountUSDT > 0n;
  const pendingVipTokens = staticClaimVip.amountUSDT;

  /** ================== render ================== */

  return (
    <>
      <section className="rounded-xl border p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Referral Rewards</h3>
          <div className="text-sm text-muted-foreground">
            Current Team Count: {redeposit.redeTeamCount ?? 0}
          </div>
        </div>

        {/* large screens */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/30">
              <tr className="text-left">
                <th className="px-3 py-2">Level</th>
                <th className="px-3 py-2">Self Stake</th>
                <th className="px-3 py-2 hidden lg:table-cell">Team Size</th>
                <th className="px-3 py-2">Eligible</th>
                <th className="px-3 py-2">Salary</th>
                <th className="px-3 py-2 hidden xl:table-cell">
                  Next Salary At
                </th>
              </tr>
            </thead>
            <tbody>
              {VIP_LEVELS.map((req) => {
                let p = redeposit;
                if (Number(redeposit.level || 0n) !== req.level) p = undefined;

                const monthsClaimed = p?.claimsMade ?? 0;
                const nextAt = p?.nextAt ?? 0n;

                const okSelf = selfStakeCents >= BigInt(req.self * 100);
                const okTeam =
                  req.team === 0 ||
                  (p?.redeTeamCount || 0n) >= BigInt(req.team);

                const eligible =
                  okSelf && okTeam && p?.open && Number(p?.level) === req.level;

                return (
                  <tr key={req.level} className="border-b last:border-b-0">
                    <td className="px-3 py-2 font-medium">Level {req.level}</td>
                    <td className="px-3 py-2">
                      {fmtUSD(REDEP_SELF[req.level - 1])}
                    </td>
                    <td className="px-3 py-2 hidden lg:table-cell">
                      {req.team > 0
                        ? `${Number(redeposit.redeTeamCount)}/${req.team}`
                        : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-xs ${
                          eligible
                            ? "bg-emerald-500/15 text-emerald-700"
                            : "bg-amber-500/15 text-amber-700"
                        }`}
                      >
                        {eligible ? "Eligible" : "Not yet"}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      {monthsClaimed}/4 ({fmtUSD(VIP_MONTHLY_USD[req.level])}
                      /claim)
                    </td>
                    <td className="px-3 py-2 hidden xl:table-cell">
                      {nextAt > 0n
                        ? new Date(Number(nextAt) * 1000).toLocaleString()
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* mobile */}
        <div className="md:hidden space-y-3">
          {VIP_LEVELS.map((req) => {
            let p = redeposit;
            if (Number(redeposit.level || 0n) !== req.level) p = undefined;

            const monthsClaimed = p?.claimsMade ?? 0;
            const nextAt = p?.nextAt ?? 0n;

            const okSelf = selfStakeCents >= BigInt(req.self * 100);
            const okTeam =
              req.team === 0 ||
              (p?.redeTeamCount || 0n) >= BigInt(req.team);

            const eligible =
              okSelf && okTeam && p?.open && Number(p?.level) === req.level;

            return (
              <div key={req.level} className="rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <div className="font-medium">VIP {req.level}</div>
                  <span
                    className={`inline-flex rounded px-2 py-0.5 text-xs ${
                      eligible
                        ? "bg-emerald-500/15 text-emerald-700"
                        : "bg-amber-500/15 text-amber-700"
                    }`}
                  >
                    {eligible ? "Eligible" : "Not yet"}
                  </span>
                </div>

                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                  <LabelVal
                    label="Self Stake"
                    value={`${fmtUSD(REDEP_SELF[req.level - 1])}`}
                  />
                  {req.team > 0 && (
                    <LabelVal
                      label="Team"
                      value={`${Number(redeposit.redeTeamCount)}/${req.team}`}
                    />
                  )}
                  <LabelVal
                    label="Salary"
                    value={`${monthsClaimed}/4 (${fmtUSD(VIP_MONTHLY_USD[req.level])}/claim)`}
                  />
                  {nextAt > 0n && (
                    <LabelVal
                      label="Next Salary"
                      value={new Date(Number(nextAt) * 1000).toLocaleString()}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

     
    </>
  );
}

/** ================== small UI helpers ================== */

function LabelVal({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="tabular-nums">{value}</div>
    </div>
  );
}
