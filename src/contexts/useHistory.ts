"use client";
import { useAccount, usePublicClient } from "wagmi";
import { useCallback, useEffect, useState } from "react";
import { Address } from "viem";
import {amzTokenAbi as mainAbi} from "@/blockchain/generated";

/** On-chain tuples decoded by viem */
export type DepositRow = {
    /** USD cents (e.g. $100 → 10000) */
    depositAmount: bigint;
    /** $/token as 1e18 wad */
    tokenPrice: bigint;
    /** unix seconds */
    depositedAt: bigint;
};

export type ClaimRow = {
    /** tokens (1e18) paid to user (net or gross per your struct) */
    claimAmount: bigint;
    netTokens: bigint;
    feeTokens: bigint;
    /** number of staking periods included in this claim */
    periods: bigint;
    /** $/token as 1e18 wad */
    tokenPrice: bigint;
    /** unix seconds */
    claimedAt: bigint;

    /** OPTIONAL: include if you add usdAmount to the struct */
    usdAmount?: bigint;
};

export type ReferralAccrualRow = {
    /** USD cents accrued for referrer on downline first deposit */
    claimAmount: bigint;
    /** $/token as 1e18 wad */
    tokenPrice: bigint;
    /** unix seconds */
    claimedAt: bigint;
    level: bigint;
};

export type VipClaimRow = {
    /** USD cents credited (one-time or monthly×period) */
    claimAmount: bigint;
    /** monthly periods included for this entry (0 for one-time) */
    period: bigint;
    /** $/token as 1e18 wad */
    tokenPrice: bigint;
    /** unix seconds */
    claimedAt: bigint;
    /** true if one-time bonus entry */
    oneTime: boolean;
};

export type WithdrawRow = {
    /** USD cents withdrawn from referral/VIP bucket */
    claimAmount: bigint;
    /** tokens (1e18) received by user after fee */
    netTokens: bigint;
    /** tokens (1e18) fee taken */
    feeTokens: bigint;
    /** $/token as 1e18 wad at withdrawal time */
    tokenPrice: bigint;
    /** unix seconds */
    claimedAt: bigint;
};

export type SellRow = {
    /** USD cents withdrawn from referral/VIP bucket */
    sellAmount: bigint;
    /** tokens (1e18) received by user after fee */
    netTokens: bigint;
    /** tokens (1e18) fee taken */
    feeTokens: bigint;
    /** $/token as 1e18 wad at withdrawal time */
    tokenPrice: bigint;
    /** unix seconds */
    soldAt: bigint;
};

/** Hook return type */
export interface UseAllHistoryResult {
    /** readiness & status */
    enabled: boolean;
    loading: boolean;
    pageSize: number;

    /** totals */
    depTotal: number;
    clmTotal: number;
    refTotal: number;
    vipTotal: number;
    wdTotal: number;
    sellTotal: number;

    /** pagination state */
    depPage: number; setDepPage: (n: number) => void;
    clmPage: number; setClmPage: (n: number) => void;
    refPage: number; setRefPage: (n: number) => void;
    vipPage: number; setVipPage: (n: number) => void;
    wdPage:  number; setWdPage:  (n: number) => void;
    sellPage:  number; setSellPage:  (n: number) => void;

    /** rows (current page) */
    deposits:  DepositRow[];
    claims:    ClaimRow[];
    refAccr:   ReferralAccrualRow[];
    vipClms:   VipClaimRow[];
    withdraws: WithdrawRow[];
    sells: SellRow[];

    /** manual refresh */
    refetch: () => Promise<void>;
}

type RefAcc = ReferralAccrualRow;
type VipClm = VipClaimRow;
type Wd    = WithdrawRow;

export function useAllHistory(main?: Address, pageSize = 10): UseAllHistoryResult {
    const { address } = useAccount();
    const pc = usePublicClient();
    const enabled = Boolean(pc && main && address);

    const [loading, setLoading] = useState(false);

    // counts
    const [depTotal, setDepTotal] = useState(0);
    const [clmTotal, setClmTotal] = useState(0);
    const [refTotal, setRefTotal] = useState(0);
    const [vipTotal, setVipTotal] = useState(0);
    const [wdTotal,  setWdTotal]  = useState(0);
    const [sellTotal,  setSellTotal]  = useState(0);

    // pages
    const [depPage, setDepPage] = useState(0);
    const [clmPage, setClmPage] = useState(0);
    const [refPage, setRefPage] = useState(0);
    const [vipPage, setVipPage] = useState(0);
    const [wdPage,  setWdPage]  = useState(0);
    const [sellPage,  setSellPage]  = useState(0);

    // rows
    const [deposits, setDeposits] = useState<DepositRow[]>([]);
    const [claims,   setClaims]   = useState<ClaimRow[]>([]);
    const [refAccr,  setRefAccr]  = useState<RefAcc[]>([]);
    const [vipClms,  setVipClms]  = useState<VipClm[]>([]);
    const [withdraws,setWithdraws]= useState<Wd[]>([]);
    const [sells,setSells]= useState<SellRow[]>([]);

    const read = (fn: string, args: any[] = []) =>
        pc!.readContract({ address: main!, abi: mainAbi as any, functionName: fn as any, args }) as Promise<any>;

    const loadCounts = useCallback(async () => {
        if (!enabled) return;
        const [d, c, r, v, w, s] = await Promise.all([
            read("depositHistoryLength", [address!]),
            read("claimHistoryLength",   [address!]),
            read("referralClaimHistoryLength", [address!]),
            read("vipClaimHistoryLength",      [address!]),
            read("withdrawHistoryLength",      [address!]),
            read("sellHistoryLength",      [address!]),
        ]);
        setDepTotal(Number(d)); setClmTotal(Number(c));
        setRefTotal(Number(r)); setVipTotal(Number(v)); setWdTotal(Number(w)); setSellTotal(Number(s));
    }, [enabled, main, address]);

    const loadPage = useCallback(async () => {
        if (!enabled) return;
        const depStart = depPage * pageSize;
        const clmStart = clmPage * pageSize;
        const refStart = refPage * pageSize;
        const vipStart = vipPage * pageSize;
        const wdStart  = wdPage  * pageSize;
        const sellStart  = sellPage  * pageSize;

        const [DepositRow, ClaimRow, rf, vp, wd, sell] = await Promise.all([
            read("getDepositHistory", [address!, BigInt(depStart), BigInt(pageSize)]),
            read("getClaimHistory",   [address!, BigInt(clmStart), BigInt(pageSize)]),
            read("getReferralClaimHistory", [address!, BigInt(refStart), BigInt(pageSize)]),
            read("getVIPClaimHistory",      [address!, BigInt(vipStart), BigInt(pageSize)]),
            read("getWithdrawHistory",      [address!, BigInt(wdStart),  BigInt(pageSize)]),
            read("getSellHistory",      [address!, BigInt(sellStart),  BigInt(pageSize)]),
        ]);
        setDeposits(DepositRow as DepositRow[]); setClaims(ClaimRow as ClaimRow[]);
        setRefAccr(rf as RefAcc[]); setVipClms(vp as VipClm[]);
        setWithdraws(wd as Wd[]);
        setSells(sell as SellRow[]);
    }, [enabled, main, address, depPage, clmPage, refPage, vipPage, wdPage, pageSize]);

    const refetch = useCallback(async () => {
        if (!enabled) return;
        setLoading(true);
        try { await loadCounts(); await loadPage(); }
        finally { setLoading(false); }
    }, [enabled, loadCounts, loadPage]);

    useEffect(() => { void refetch(); }, [refetch]);

    return {
        enabled, loading, pageSize,
        depTotal, clmTotal, refTotal, vipTotal, wdTotal, sellTotal,
        depPage, setDepPage, clmPage, setClmPage, refPage, setRefPage, vipPage, setVipPage, wdPage, setWdPage,
        sellPage, setSellPage,
        deposits, claims, refAccr, vipClms, withdraws, sells,
        refetch,
    };
}
