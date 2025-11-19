import { useProtocol } from "@/contexts/ProtocolContext";
import { useMemo } from "react";

const ReferralLevals = () => {
  const { data, actions } = useProtocol();
  const numUSDCents = (c?: bigint) => Number(c ?? 0n) / 100;
  const levels = useMemo(() => {
    return Array.from({ length: 10 }).map((_, i) => {
      const level = i + 1;
      const isFree = level <= 5;
      const eligible = isFree ? true : Boolean(data.levelEligibility[i]);

      return {
        level,
        self: 0,
        eligible: eligible ? "Yes" : "No",
        oneTime: isFree ? "free" : eligible ? "Unlocked" : "Unlock",
        isFree,
        isUnlocked: eligible,
      };
    });
  }, [data.levelEligibility]);
  // const VIP_LEVELS = useMemo(() => {
  //   return [
  //     {
  //       level: 1,
  //       self: 0,
  //       eligible: "Yes",
  //       oneTime: "free",
  //     },
  //     {
  //       level: 2,
  //       self: 0,
  //       eligible: "Yes",
  //       oneTime: "free",
  //     },
  //     {
  //       level: 3,
  //       self: 0,
  //       eligible: "Yes",
  //       oneTime: "free",
  //     },
  //     {
  //       level: 4,
  //       self: 0,
  //       eligible: "Yes",
  //       oneTime: "free",
  //     },
  //     {
  //       level: 5,
  //       self: 0,
  //       eligible: "Yes",
  //       oneTime: "free",
  //     },
  //     {
  //       level: 6,
  //       self: 0,
  //       eligible: "No",
  //       oneTime: "Unlock",
  //     },
  //     {
  //       level: 7,
  //       self: 0,
  //       eligible: "No",
  //       oneTime: "Unlock",
  //     },
  //     {
  //       level: 8,
  //       self: 0,
  //       eligible: "No",
  //       oneTime: "Unlock",
  //     },
  //     {
  //       level: 9,
  //       self: 0,
  //       eligible: "No",
  //       oneTime: "Unlock",
  //     },
  //     {
  //       level: 10,
  //       self: 0,
  //       eligible: "No",
  //       oneTime: "Unlock",
  //     },
  //   ];
  // }, []);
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
            value={data.referralBusiness}
          />
          <InfoTile label="Direct Referrals" value={data.directs} />
          <InfoTile label="Your Team Members" value={data.teamCount} />
          <InfoTile label="Team Deposits" value={data.businessTillLevel} />
        </div>
      </section>
      <section className="rounded-xl border p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Referral Levels</h3>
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
              {levels.map((req) => (
                <tr key={req.level} className="border-b last:border-b-0">
                  <td className="px-3 py-2 font-medium">Level {req.level}</td>
                  <td className="px-3 py-2">US${req.self}</td>

                  <td className="px-3 py-2">
                    <span className="inline-flex rounded px-2 py-0.5 text-xs">
                      {req.eligible}
                    </span>
                  </td>

                  <td className="px-3 py-2">
                    {req.isFree ? (
                      <span className="inline-flex bg-foreground text-white rounded px-2 py-0.5 text-xs">
                        free
                      </span>
                    ) : req.isUnlocked ? (
                      <span className="inline-flex bg-green-600 text-white rounded px-2 py-0.5 text-xs">
                        Unlocked
                      </span>
                    ) : (
                      <button
                        onClick={() => actions.buyLevelBoost()}
                        className="inline-flex bg-yellow-500 text-black rounded px-2 py-0.5 text-xs"
                      >
                        Unlock
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* mobile version */}
        <div className="md:hidden space-y-3">
          {levels.map((req) => (
            <div key={req.level} className="rounded-lg border p-3">
              <div className="flex items-center justify-between">
                <div className="font-medium">Level {req.level}</div>
                <span className="inline-flex rounded px-2 py-0.5 text-xs">
                  {req.eligible}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                {/* <InfoRow label="Self Stake" value={`US$${req.self}`} /> */}

                <div className="col-span-2">
                  {req.isFree ? (
                    <div className="inline-flex bg-foreground text-white rounded px-2 py-0.5 text-xs">
                      free
                    </div>
                  ) : req.isUnlocked ? (
                    <div className="inline-flex bg-green-600 text-white rounded px-2 py-0.5 text-xs">
                      Unlocked
                    </div>
                  ) : (
                    <button
                      onClick={() => actions.buyLevelBoost()}
                      className="inline-flex bg-yellow-500 text-black rounded px-2 py-0.5 text-xs"
                    >
                      Unlock
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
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
