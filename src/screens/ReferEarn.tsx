"use client"
import SocialMediaAndContracts from "@/components/socialMedia";
import {Currency, Gift, Handshake, History, UsersRound} from "lucide-react";
import React, {useMemo} from "react";
import {useProtocol} from "@/contexts/ProtocolContext";
import {roundsNumber, roundWithFormat, shortAddress} from "@/blockchain/roundsNumber";
import {useAccount} from "wagmi";
import {ConnectButton} from "@rainbow-me/rainbowkit";
import VipRequirementsTable from "@/screens/VIP";
import {ClaimCountdown} from "@/components/Countdown";
import WithdrawStatsCard from "@/components/WithdrawStatsCard";

const ReferEarnComponent = () => {
  const StatCard = ({
    title,
    value,
    subtitle,
    icon: Icon,
  }: {
    title: string;
    value: string;
    subtitle?: string;
    icon: any;
  }) => (
    <div className="rounded-lg border bg-card text-card-foreground min-w-0">
      <div className="p-4 pt-4 md:p-6 flex flex-row items-center justify-between md:pb-2">
        <div className="tracking-tight text-sm font-semibold">{title}</div>
        <Icon color="#31487A" size={24} />
      </div>
      <div className="p-4 pt-0 md:p-6 md:pt-0 space-y-6">
        <div className="text-lg md:text-2xl font-bold">
          {value}
          {subtitle && (
            <p className="font-light text-xs text-muted-foreground">
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
  const {data} = useProtocol();
  const {isConnected, address} = useAccount();


  const referralLink = useMemo(() => {
    if(typeof window === 'undefined') return;
    const demo = window?.location?.pathname?.includes("/amazejworld");
    const test = window?.location?.pathname?.includes("/test");
    return `${window.location.origin}${test ? '/test' : demo ? '/amazejworld' : ''}/plans?ref_id=${address}`
  }, [address])
  const referralLinkDisplay = useMemo(() => {
    if(typeof window === 'undefined') return;
    const demo = window?.location?.pathname?.includes("/amazejworld");
    const test = window?.location?.pathname?.includes("/test");
    return `${window.location.origin}${test ? '/test' : demo ? '/amazejworld' : ''}?ref_id=${shortAddress(address || '')}`
  }, [address])

  const statsTop = useMemo(() => {
    return  [
      {
        title: "Available To Withdraw",
        value: `$${roundWithFormat(data.withdraw?.availableWithdraw)}`,
        subtitle: "USDT",
        icon: Gift,
      },
      {
        title: "Total Withdrawn",
        value: `$${roundWithFormat(data.withdraw?.totalWithdrawn)}`,
        subtitle: "USDT",
        icon: Handshake,
      },
      {
        title: "Direct Referrals",
        value: `${data.referral?.directReferrals}`,
        icon: UsersRound,
      },
      {
        title: "Team deposits",
        value: `${roundWithFormat(data.referral?.teamDepositsCents)}`,
        subtitle: "USDT",
        icon: Currency,
      },
      // {
      //   title: "Last Claimed At",
      //   value: `${data.referral?.lastReferralClaimAt}`,
      //   icon: History,
      // },
    ]
  }, [data])
  const statsBottom = useMemo(() => {
    return  [
      {
        title: "Your team members",
        value: `${data.referral?.teamMembers}`,
        icon: Handshake,
      },
      {
        title: "Team deposits",
        value: `${roundWithFormat(data.referral?.teamDepositsCents)}`,
        subtitle: "USDT",
        icon: Currency,
      },
    ]
  }, [data])
  return (
    <div>
      <div className="p-2 md:p-6">
        <div className="p-2 pt-4 md:p-6 w-full">
          <WithdrawStatsCard />
          <div className="grid gap-4 sm:grid-cols-12">
            {/* Top Stats */}

            {/* Bottom Stats */}
            {/*<div className="col-span-12 grid gap-4 grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4 mt-4">*/}
            {/*  {statsBottom.map((stat, i) => (*/}
            {/*    <StatCard key={i} {...stat} />*/}
            {/*  ))}*/}
            {/*</div>*/}

            {/* Referral Mechanics */}
            <div className="col-span-12 space-y-4 mt-4">
              <div className="border text-card-foreground referral-link-generator bg-background shadow-sm rounded-lg">
                <div className="flex flex-col space-y-1.5 p-6">
                  <div className="tracking-tight text-2xl font-semibold text-pastel-dark">
                    Referral Mechanics 🍺
                  </div>
                </div>

                <div className="p-4 pt-4 md:p-6 md:pt-0 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="flex flex-col gap-4">
                    <ul className="list-disc grid grid-cols-2 pl-6 mb-6 text-sm text-pastel-dark">
                      <li className="font-medium">Level 1: 10% commission</li>
                      <li>Level 2: 3% commission</li>
                      <li>Level 3: 2% commission</li>
                      <li>Level 4-7: 0.5% commission each</li>
                    </ul>
                    <div className="flex justify-center w-full">
                      {isConnected ? (
                          <>
                            <div
                                onClick={() => navigator.clipboard.writeText(referralLink || '')}
                                className="bg-[#F2FAFF] border border-gray-200 rounded-lg flex justify-between items-center px-4 py-3 mt-3 cursor-pointer">
                              <p className="text-[#0024D9] text-sm italic truncate pr-2 flex-1">
                                {referralLinkDisplay}
                              </p>
                              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor"
                                   className="bi bi-copy" viewBox="0 0 16 16">
                                <path 
                                // fill-rule="evenodd"
                                      d="M4 2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V2a1 1 0 0 0-1-1zM2 5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1h1v1a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h1v1z"/>
                              </svg>
                            </div>
                          </>
                      ) : <ConnectButton/>}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <div className="flex flex-col gap-1">
                      <h3 className="text-base font-semibold text-pastel-dark">
                        <span className="mr-2 font-medium">🔔</span>Reward Distribution
                      </h3>
                      <p className="mb-2 text-sm text-pastel-dark">
                        Levels unlock with direct referrals, and rewards are
                        distributed on each deposit/top-ups, commissions are
                        calculated in USDT and credited in AMZ. (conversion
                        rates are calculated at the time of withdrawal)
                      </p>
                    </div>

                    <div className="flex flex-col gap-1">
                      <h3 className="text-base font-semibold text-pastel-dark">
                        <span className="mr-2">🔔</span>Withdrawal Rules
                      </h3>
                      <p className="mb-2 text-sm text-pastel-dark">
                        Withdraw up to 50% of your referral rewards every 24
                        hours.
                      </p>
                    </div>

                    <p className="mb-2 text-xs italic text-pastel-dark">
                      *Unlock levels with direct referrals and earn commissions
                      on each deposit/top-up of your referrals. Check docs for
                      more info
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="flex flex-col mt-4 gap-2">
            <VipRequirementsTable />
          </div>
        </div>
      </div>
      {/*<SocialMediaAndContracts />*/}
    </div>
  );
};

export default ReferEarnComponent;
