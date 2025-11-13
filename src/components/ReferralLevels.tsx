import { useProtocol } from "@/contexts/ProtocolContext";
import { useMemo } from "react";

const ReferralLevals = () => {
   const { data, actions } = useProtocol();
  const numUSDCents = (c?: bigint) => Number(c ?? 0n) / 100;
  const VIP_LEVELS = useMemo(() => {
    return [
      {
        level: 1,
        self: 0,
        eligible: "Yes",
        oneTime: "free",
      },
      {
        level: 2,
        self: 0,
        eligible: "Yes",
        oneTime: "free",
      },
      {
        level: 3,
        self: 0,
        eligible: "Yes",
        oneTime: "free",
      },
      {
        level: 4,
        self: 0,
        eligible: "Yes",
        oneTime: "free",
      },
      {
        level: 5,
        self: 0,
        eligible: "Yes",
        oneTime: "free",
      },
      {
        level: 6,
        self: 0,
        eligible: "No",
        oneTime: "Unlock",
      },
      {
        level: 7,
        self: 0,
        eligible: "No",
        oneTime: "Unlock",
      },
      {
        level: 8,
        self: 0,
        eligible: "No",
        oneTime: "Unlock",
      },
      {
        level: 9,
        self: 0,
        eligible: "No",
        oneTime: "Unlock",
      },
      {
        level: 10,
        self: 0,
        eligible: "No",
        oneTime: "Unlock",
      },
    ];
  }, []);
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
          <InfoTile
            label="Referral Rewards Received"
            value={`${fmtUSDc(data.referral?.availableReferralUSDCents)}`}
          />
          {/*<InfoTile label="Available (USD est.)" value={fmtUSDc(data.referral?.availableReferralUSDCents)} />*/}
          <InfoTile
            label="Direct Referrals"
            value={String(data.referral?.directReferrals ?? "—")}
          />
          <InfoTile
            label="Your Team Members"
            value={String(data.referral?.teamMembers ?? "—")}
          />
          <InfoTile
            label="Team Deposits"
            value={fmtUSDc(data.referral?.teamDepositsCents)}
          />
          {/* <InfoTile label="Fast Track Achieved" value={`${data.referral?.unlocked ? 'Yes' : 'No'}`} /> */}
          {/* <InfoTile label="Fast Track Directs" value={`${data.referral?.directsInWindow || 0}`} /> */}
          {/*<InfoTile label="Fast Track Achieved" value={`${data.referral?.unlocked ? 'Yes' : 'No'}`} />*/}
          {/* <InfoTile label="Fast Track Started At" value={fmtTs(data.referral?.windowStart)} /> */}
          {/* <InfoTile label="Fast Track End/s At" value={fmtTs(data.referral?.windowEnd)} /> */}
        </div>
      </section>
      <section className="rounded-xl border p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Referral Levels</h3>
          {/* <div className="text-sm text-muted-foreground">
          Current: VIP {""}
        </div> */}
        </div>

        {/* ≥ md: real table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/30">
              <tr className="text-left">
                <th className="px-3 py-2">Level</th>
                <th className="px-3 py-2">Self Stake</th>

                <th className="px-3 py-2">Eligible</th>
                <th className="px-3 py-2">One-Time</th>
              </tr>
            </thead>
            <tbody>
              {VIP_LEVELS.map((req) => {
                return (
                  <tr key={req.level} className="border-b last:border-b-0">
                    <td className="px-3 py-2 font-medium">
                      Levels {req.level}
                    </td>
                    <td className="px-3 py-2">US${req.self} </td>

                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-xs`}
                      >
                        {req.eligible}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex capitalize bg-foreground text-white rounded px-2 py-0.5 text-xs `}
                      >
                        {req.oneTime}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* < md: card list */}
        {/* <div className="md:hidden space-y-3">
        {VIP_LEVELS.map((req) => {
          let p: WindowViewWire | undefined = progress;
          if (Number(progress?.level || 0n) != req.level) p = undefined;
          const monthsClaimed = p?.claimsMade ?? 0;
          const oneTimeClaimed = Boolean(
            data.vip?.oneTimeClaimed[req.level - 1]
          );
          const nextAt = p?.nextAt ?? 0n;

          const okSelf = selfStakeCents >= BigInt(req.self * 100);
          const okDirects = req.directs === 0 || directs >= req.directs;
          const okVip1 =
            req.directsVip1 === 0 || directsVip1 >= req.directsVip1;
          const okTeam = req.team === 0 || teamSize >= req.team;
          const eligible =
            okSelf &&
            okDirects &&
            okVip1 &&
            okTeam &&
            Number(vipLevel || 0n) == req.level;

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
                <LabelVal label="Self Stake" value={`${fmtUSD(req.self)}`} />
                {req.directs > 0 && (
                  <LabelVal
                    label="Directs"
                    value={`${directs}/${req.directs}`}
                  />
                )}
                {req.directsVip1 > 0 && (
                  <LabelVal
                    label="VIP1 Directs"
                    value={`${directsVip1}/${req.directsVip1}`}
                  />
                )}
                {req.team > 0 && (
                  <LabelVal label="Team" value={`${teamSize}/${req.team}`} />
                )}
                <LabelVal
                  label="One-Time"
                  value={
                    (oneTimeClaimed ? "Claimed" : "Unclaimed") +
                    `  (${req.oneTime})`
                  }
                />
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
      </div> */}
      </section>
    </>
  );
};
export default ReferralLevals;

function InfoTile({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="rounded-lg border p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className="text-sm font-medium mt-1">{value}</div>
        </div>
    );
}
function fmtUSDc(cents?: bigint | number) {
  if (cents === undefined) return "-";
  const c = typeof cents === "number" ? BigInt(cents) : cents;
  const s = (Number(c) / 100).toFixed(2);
  return `$${s}`;
}
