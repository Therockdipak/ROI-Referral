"use client";
import React, { useMemo, RefObject } from "react";
import BuyWidget from "./BuyWidget";
import { useAccount } from "wagmi";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { shortAddress } from "@/blockchain/roundsNumber";

interface CoinSalesCardProps {
  barRef?: RefObject<HTMLDivElement>;
  isVisible?: boolean;
}

interface RoundData {
  cap: bigint;
  sold: bigint;
  price: bigint;
}

const CoinSalesCard: React.FC<CoinSalesCardProps> = ({ barRef, isVisible }) => {
  const { isConnected, address } = useAccount();
  const referralLink = useMemo(() => {
    if (typeof window === "undefined") return;
    const demo = window?.location?.pathname?.includes("/amazejworld");
    const test = window?.location?.pathname?.includes("/test");
    return `${window.location.origin}${test ? "/test" : demo ? "/amazejworld" : ""}/plans?ref_id=${address}`;
  }, [address]);
  const referralLinkDisplay = useMemo(() => {
    if (typeof window === "undefined") return;
    const demo = window?.location?.pathname?.includes("/amazejworld");
    const test = window?.location?.pathname?.includes("/test");
    return `${window.location.origin}${test ? "/test" : demo ? "/amazejworld" : ""}?ref_id=${shortAddress(address || "")}`;
  }, [address]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
      <div className="flex flex-col gap-3">
        <BuyWidget className="h-min" />
        <div className="flex flex-col gap-8 border rounded-lg p-4 mt-4">
          <ul className="mb-6 text-sm w-full text-black">
            <h1 className="text-xl font-semibold">Referral Levels</h1>
            <li className="font-medium text-lg flex justify-between">
              Level 1: <span>5% commission</span>
            </li>
            <li className="font-medium text-lg flex justify-between">
              Level 2: <span>5% commission</span>
            </li>
            <li className="font-medium text-lg flex justify-between">
              Level 3: <span>5% commission</span>
            </li>
            <li className="font-medium text-lg flex justify-between">
              Level 4: <span>5% commission</span>
            </li>
            <li className="font-medium text-lg flex justify-between">
              Level 5: <span>5% commission</span>
            </li>
            <li className="font-medium text-lg flex justify-between">
              Level 6 to 10:{" "}
              <span>5% commission each (one time payment $50)</span>
            </li>
          </ul>
        </div>
      </div>
      <div className="space-y-4">
        <div className="border text-card-foreground referral-link-generator bg-background shadow-sm rounded-lg">
          <div className="flex flex-col xl:flex-row justify-between space-y-1.5 p-6">
            <div className="tracking-tight text-2xl font-semibold text-black">
              Referral Mechanics 🍺
            </div>
            {isConnected ? (
              <>
                <div
                  onClick={() =>
                    navigator.clipboard.writeText(referralLink || "")
                  }
                  className="bg-[#F2FAFF] border border-gray-200 rounded-lg flex justify-between items-center px-4 py-3  cursor-pointer"
                >
                  <p className="text-[#0024D9] text-sm italic truncate pr-2 flex-1">
                    {referralLinkDisplay}
                  </p>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    fill="currentColor"
                    className="bi bi-copy"
                    viewBox="0 0 16 16"
                  >
                    <path
                      // fill-rule="evenodd"
                      d="M4 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1zM2 5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1h1v1a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1v1z"
                    />
                  </svg>
                </div>
              </>
            ) : (
              <ConnectButton />
            )}
          </div>

          <div className="p-4 pt-4 md:p-6 md:pt-0  gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold text-black">
                  <span className="font-medium">💎</span> Reward Distribution
                </h3>
                <p className="mb-2 ml-4 text-sm text-black">
                  <li>
                    Unlock levels through direct referrals and earn commissions
                    whenever your referrals make a deposit or top-up.
                  </li>{" "}
                  <li>
                    All commissions are calculated in USDT and credited in AMZ.
                  </li>
                  <li>Conversion rates apply at the time of withdrawal.</li>
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold text-black">
                  <span className="">💰</span>Withdrawal Rules
                </h3>
                <p className="mb-2 ml-4 text-sm text-black">
                  <li>
                    You can withdraw up to 2× your joining amount per day.
                  </li>
                  Example: Joined with $50 → can withdraw up to $100 per day.
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold text-black">
                  <span className="">⚡</span>Booster Rules
                </h3>
                <p className="ml-4">
                  Want to increase your withdrawal limit? Use a Booster!
                </p>
                <p className="text-sm ml-4">
                  <li>
                    Add extra funds ($100, $500, or $1000) as a Booster Fund.
                  </li>
                  <li>
                    The booster amount increases your daily withdrawal limit by
                    the same amount.
                  </li>
                  <li>
                    Note: Booster funds are non-withdrawable, but they boost
                    your withdrawal capacity.
                  </li>
                </p>
                <p className="ml-4">
                  {" "}
                  Example: Joined with $50 + Boosted with $500 → Daily
                  withdrawal limit = (2×50) + 500 = $600/day
                </p>
              </div>

              <p className="mb-2 text-xs ml-4 italic text-pastel-dark">
                🚀 Referral Levels Invite others, unlock levels, and earn
                commissions on every deposit or top-up made by your team. (See
                the full documentation for detailed level rewards.)
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CoinSalesCard;
