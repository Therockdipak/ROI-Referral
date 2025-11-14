"use client";

import React, {createContext, useCallback, useContext, useEffect, useMemo, useState} from "react";
import {useAccount, useChainId, usePublicClient, useReadContracts, useWriteContract,} from "wagmi";
import {Address, erc20Abi, getAddress} from "viem";

import {contracts, DEFAULT_REFERRER} from "@/blockchain/contracts";

// import {
//     amzTokenAbi as mainAbi,
//     treasuryAbi,
//     useReadTreasuryGetBeneficiaries,
//     vipModuleAbi
// } from "@/blockchain/generated";
import {toast} from "react-hot-toast";
import {getQueryVar} from "@/blockchain/query";
import {roundWithFormat} from "@/blockchain/roundsNumber";
import {useAllHistory, UseAllHistoryResult} from "@/contexts/useHistory";


// ------------------------------
// Types
// ------------------------------
// VIP claimable (in USDT smallest units, per contract usdtDecimals)
type ClaimVipSnapshot = {
    /** USDT amount (smallest unit, e.g. 1e6 if USDT=6 decimals) */
    amountUSDT: bigint;
    reAmountUSDT: bigint;
};

// Withdraw snapshot from getWithdrawInfo
type WithdrawInfo = {
    /** USD cents available to withdraw (referral/VIP bucket) */
    availableWithdraw: bigint;
    /** Tokens (1e18) equivalent of availableWithdraw at current price */
    availableWithdrawTokens: bigint;
    /** USD cents already withdrawn */
    totalWithdrawn: bigint;
    /** Tokens (1e18) already withdrawn */
    totalTokensWithdrawn: bigint;
    /** unix seconds */
    lastReferralClaimAt: bigint;
};

type PendingAll = { total: bigint; p0: bigint; p1: bigint; p2: bigint };
type ReferralInfo = {
    availableReferralTokens: bigint;
    availableReferralUSDCents: bigint;
    lastReferralClaimAt: bigint;
    directReferrals: number;
    teamMembers: number;
    teamDepositsCents: bigint;

    directCount: number;     // == directReferrals
    teamSize: number;        // == teamMembers
    unlocked: boolean;        // == teamMembers
    directsInWindow: number;        // == teamMembers
    windowStart: bigint;        // == teamMembers
    windowEnd: bigint;        // == teamMembers
};

// vip.types.ts
export type Level = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; // 0 = none
export type Track = "vip" | "rede";

export type UnixSeconds = bigint; // ethers v6 returns bigint for uint64/uint256

/** ---- UI-friendly domain models ---- */

export interface WindowViewWire {
    open: boolean;
    oneTimeClaimed: boolean;
    level: bigint;       // uint8
    claimsMade: bigint;      // uint8 (0..4)
    startAt: bigint;         // uint64 unix seconds
    nextAt: bigint;          // uint64 unix seconds
    redeDirectCount: bigint; // uint16
    redeTeamCount: bigint;   // uint32
}

export interface UserStateViewWire {
    currentLevel: bigint;     // uint8
    selfBaseCents: bigint;    // uint256
    directsFirst: bigint;     // uint16
    directsVip1: bigint;      // uint16
    teamFirst: bigint;        // uint32
    lastDepositAt: bigint;    // uint64
    levelReachedAt: readonly [ // 7 entries for VIP1..VIP7 (0 if never)
        bigint, bigint, bigint, bigint, bigint, bigint, bigint
    ];
    oneTimeClaimed: readonly [ // 7 entries for VIP1..VIP7 (0 if never)
        boolean, boolean, boolean, boolean, boolean, boolean, boolean
    ];
    vip: WindowViewWire;
    rede: WindowViewWire;
}

export type UserSnap = {
    hasPlan: boolean;
    baseUSDCents: bigint;
    nextPhase: number;
    baseTranche?: {
        amountUSDCents: bigint;
        active: boolean;
        needsReactivate: boolean;
        wasActiveBeforeGate: boolean;
        payoutsMade: number;
        nextClaimAt: bigint;
        claimCounts: bigint;
        currentCycle: bigint;
        availableCycles: bigint;
    };
    halfTranche?: {
        amountUSDCents: bigint;
        active: boolean;
        needsReactivate: boolean;
        payoutsMade: number;
        nextClaimAt: bigint;
        claimCounts: bigint;
        currentCycle: bigint;
        availableCycles: bigint;
    };
    quarterTranche?: {
        amountUSDCents: bigint;
        active: boolean;
        needsReactivate: boolean;
        payoutsMade: number;
        nextClaimAt: bigint;
        claimCounts: bigint;
        currentCycle: bigint;
        availableCycles: bigint;
    };
    totalDepositedUSDCents: bigint;
    totalRewardsUSDCents: bigint;
    depositAllowedAt: bigint;
    nextClaimAt?: bigint;
    referrer: string;
};

type DepositWindow = {
    cycleEnd: bigint;          // lastDepositAt + rewardPeriod*4
    earlyOpenAt: bigint;       // cycleEnd - 2 days
    now: bigint;
    allowed: boolean;          // can click deposit now (inside early window or after end)
    early: boolean;            // true if inside the 2-day early window
    startsAt: bigint;          // when the new cycle's nextClaimAt will begin
};

type ProtocolData = {
    history: UseAllHistoryResult;
    chainId?: number;
    main?: Address;
    usdt?: Address;

    tokenBalance?: bigint;
    usdtBalance?: bigint;
    usdtAllowance?: bigint;

    priceCents?: bigint;
    rewardPeriod?: bigint;
    claimPeriod?: bigint;
    claimFeeBps?: number;
    directRefPercent?: bigint;

    pending?: PendingAll;
    referral?: ReferralInfo;
    vip?: UserStateViewWire;
    user?: UserSnap;
    treasuryBeneficiary: boolean;
    tokenBalanceFmt?: string;
    usdtBalanceFmt?: string;
    contractTokenBalanceFmt?: string;
    contractUsdtBalanceFmt?: string;
    priceUSD?: string;

    /** VIP claimable amount (USDT smallest units) */
    claimVip?: ClaimVipSnapshot;

    /** Withdraw info snapshot */
    withdraw?: WithdrawInfo;

    depositWindow?: DepositWindow;

    vipTables?: {
        selfCents: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        directsMin: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        directsVip1Min: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        teamMin: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        perClaimCents: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        oneTimeCents: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        vipPerClaimCents: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        vipOneTimeCents: [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        redeAllowed: [bigint, bigint, bigint, bigint, bigint, bigint, bigint];
        periodSeconds: bigint;
    }
};

type LoadingState = {
    approveUsdt: boolean;
    deposit: boolean;
    claimAll: boolean;
    distributeTokens: boolean;
    sell: boolean;
    claimPhase: boolean;
    claimReferral: boolean;
    claimVIP: boolean;
    setReferrer: boolean;
};

type ProtocolActions = {
    refetch: () => void;

    loading: LoadingState;

    approveUsdtIfNeeded: (cents: bigint, usdtDecimals?: number) => Promise<`0x${string}`>; // txHash or "0x" when not needed
    deposit: (depositUSDCents: bigint) => Promise<`0x${string}` | undefined>;
    sell: (depositUSDCents: bigint) => Promise<`0x${string}` | undefined>;
    claimAll: () => Promise<`0x${string}` | undefined>;
    distributeTokens: () => Promise<`0x${string}` | undefined>;
    claimPhase: (phase: 0 | 1 | 2) => Promise<`0x${string}` | undefined>;
    claimReferral: () => Promise<`0x${string}` | undefined>;
    claimVIP: () => Promise<`0x${string}` | undefined>;
    setReferrer: (ref: Address) => Promise<`0x${string}` | undefined>;
};

type ProtocolContextType = { data: ProtocolData; actions: ProtocolActions };

const ProtocolContext = createContext<ProtocolContextType | null>(null);

export function useProtocol() {
    const ctx = useContext(ProtocolContext);
    if (!ctx) throw new Error("useProtocol must be used within <ProtocolProvider>");
    return ctx;
}

function nowSec(): bigint {
    return BigInt(Math.floor(Date.now() / 1000));
}

// ------------------------------
// Provider
// ------------------------------
export function ProtocolProvider({children}: { children: React.ReactNode }) {
    const {address} = useAccount();
    const chainId = useChainId();
    const publicClient = usePublicClient();
    const {writeContractAsync} = useWriteContract();
    const addrs = contracts[chainId] || undefined;
    const main = addrs?.main as Address | undefined;
    const treasury = addrs?.treasury as Address | undefined;
    const vipC = addrs?.vip as Address | undefined;
    const usdt = addrs?.usdt as Address | undefined;
    const enabled = Boolean(address && main && usdt);

    // ---------- multicall
    const CALLS = useMemo(() => {
        if (!enabled) return [];
        const acct = address as Address;
        const m = main as Address;
        const u = usdt as Address;
        return [
            {address: m, abi: mainAbi as any, functionName: "priceInCentsPerToken"},
            {address: m, abi: mainAbi as any, functionName: "rewardPeriod"},
            {address: m, abi: mainAbi as any, functionName: "claimFeeBps"},
            {address: m, abi: mainAbi as any, functionName: "directRefPercent"},

            {address: m, abi: mainAbi as any, functionName: "pendingAllRewardsTokens", args: [acct]},
            {address: m, abi: mainAbi as any, functionName: "getReferralInfo", args: [acct]},
            {address: m, abi: mainAbi as any, functionName: "getUser", args: [acct]},

            {address: m, abi: erc20Abi, functionName: "balanceOf", args: [acct]},
            {address: u, abi: erc20Abi, functionName: "balanceOf", args: [acct]},
            {address: u, abi: erc20Abi, functionName: "allowance", args: [acct, m]},
            {address: u, abi: erc20Abi, functionName: "decimals"},
            {address: m, abi: mainAbi as any, functionName: "getWithdrawInfo", args: [acct]},
            {address: m, abi: mainAbi as any, functionName: "DAY", args: []},

            {address: m, abi: erc20Abi, functionName: "totalSupply", args: []},
            {address: u, abi: erc20Abi, functionName: "balanceOf", args: [m]},
            {address: m, abi: mainAbi, functionName: "getDeepReferralStatus", args: [acct]},
            {address: m, abi: mainAbi, functionName: "claimsBlocked", args: [acct, 0]},
        ] as const;
    }, [enabled, address, main, usdt]);

    const {data: mcData, refetch} = useReadContracts({
        contracts: CALLS as any,
        query: {
            enabled,
            refetchInterval: 10_000,
            refetchIntervalInBackground: true,
        },
        allowFailure: true,
    });

    const VIP_CALLS = useMemo(() => {
        if (!enabled) return [];
        const acct = address as Address;
        return [
            {address: vipC, abi: vipModuleAbi as any, functionName: "getUserStateView", args: [acct]},
            {address: vipC, abi: vipModuleAbi as any, functionName: "getClaimableCents", args: [acct]},
            {address: vipC, abi: vipModuleAbi as any, functionName: "getVipProgress", args: [acct]},
            {address: vipC, abi: vipModuleAbi as any, functionName: "getRedeProgress", args: [acct]},
            {address: vipC, abi: vipModuleAbi as any, functionName: "currentTrack", args: [acct]},
            {address: vipC, abi: vipModuleAbi as any, functionName: "getAllLevelTables", args: []},
        ] as const;
    }, [enabled, address, vipC]);

    const {data: vipData, refetch: vipRefetch} = useReadContracts({
        contracts: VIP_CALLS as any,
        query: {
            enabled,
            refetchInterval: 10_000,
            refetchIntervalInBackground: true,
        },
        allowFailure: true,
    });
    const {data: treasuryBeneficiaries} = useReadTreasuryGetBeneficiaries({
        address: treasury, args: []
    })
    console.log('mcData', mcData)
    const R = (i: number) => (mcData && mcData[i] && "result" in mcData[i] ? (mcData[i].result as any) : undefined);
    const V = (i: number) => (vipData && vipData[i] && "result" in vipData[i] ? (vipData[i].result as any) : undefined);

    const priceCents = R(0) as bigint | undefined;
    const rewardPeriod = R(1) as bigint | undefined;
    const claimFeeBps = R(2) as bigint | undefined;
    const directRefPercent = R(3) as bigint | undefined;

    const pendingTuple = R(4) as readonly [bigint, bigint, bigint, bigint] | undefined;
    console.log('pendingTuple', pendingTuple)
    const referralTuple = R(5) as readonly [bigint, bigint, bigint, bigint, number, number, bigint] | undefined;
    console.log('referralTuple', referralTuple)
    // const vipTuple = R(7) as readonly [number, any, number, number, number, bigint] | undefined;
    const userTuple = R(6) as any | undefined;

    const tokenBalance = R(7) as bigint | undefined;
    const usdtBalance = R(8) as bigint | undefined;
    const usdtAllowance = R(9) as bigint | undefined;
    const usdtDecimals = (R(10) as number | undefined) ?? 18;
    const withdrawTuple = R(11) as readonly [bigint, bigint, bigint, bigint, bigint] | undefined;
    const claimPeriod = R(12) as bigint | undefined;
    const contractTokenBalance = R(13) as bigint | undefined;
    const contractUsdtBalance = R(14) as bigint | undefined;
    const deepReferralStatus = R(15) as readonly [boolean, bigint, bigint, bigint] | undefined;
    const claimsBlocked = R(16) as boolean | undefined;

    const vipTuple = V(0);
    const claimVipUSDT = V(1) as bigint[] | undefined;
    const tablesTuple = V(5) as bigint[] | undefined;
    console.log('vipTuple', V(0))
    console.log('tables', tablesTuple)
    // ---------- parse results
    const user: UserSnap | undefined = useMemo(() => {
        console.log('userTuple', userTuple)
        if (!userTuple) return undefined;
        try {
            const [
                hasPlan,
                baseUSDCents,
                nextPhase,
                a,
                b,
                c,
                totalDepositedCents,
                totalRewardsCents,
                referrer
            ] = userTuple as [
                boolean,
                bigint,
                number,
                UserSnap['baseTranche'],
                UserSnap['halfTranche'],
                UserSnap['quarterTranche'],
                bigint,
                bigint,
                string
            ];

            const tv = (t?: readonly [bigint, boolean, boolean, number, bigint]) =>
                t
                    ? {
                        amountUSDCents: t[0],
                        active: t[1],
                        needsReactivate: t[2],
                        payoutsMade: Number(t[3] ?? 0),
                        nextClaimAt: t[4],
                    }
                    : undefined;
            console.log('baseTranche', a, b, c)
            // const _lastDepositAt = BigInt(userTuple[10] ?? 0n);
            // const now = BigInt(Math.floor(Date.now() / 1000)); // seconds
            // const expiry = _lastDepositAt + (4n * (rewardPeriod || 0n));
            return {
                hasPlan,
                baseUSDCents,
                nextPhase: Number(nextPhase ?? 0),
                baseTranche: {...a, active: !claimsBlocked},
                halfTranche: {...b, active: !claimsBlocked},
                quarterTranche: {...c, active: !claimsBlocked},
                // baseTranche: {...a, active: a.active && a.amountUSDCents > 0n && expiry >= now},
                // halfTranche: {...b, active: b.active && b.amountUSDCents > 0n && expiry >= now},
                // quarterTranche: {...c, active: c.active && c.amountUSDCents > 0n && expiry >= now},
                totalDepositedUSDCents: totalDepositedCents,
                totalRewardsUSDCents: totalRewardsCents,
                referrer,
                nextClaimAt: !claimsBlocked ? userTuple[9] : undefined,
                depositAllowedAt: userTuple[11]
            };
        } catch {
            return undefined;
        }
    }, [userTuple, claimsBlocked]);
    console.log('USERSNAP', user)
    const claimVip: ClaimVipSnapshot | undefined = useMemo(() => {
        if (claimVipUSDT === undefined) return undefined;
        return {amountUSDT: claimVipUSDT[0] + claimVipUSDT[1], reAmountUSDT: claimVipUSDT[1]};
    }, [claimVipUSDT]);

    const withdraw: WithdrawInfo | undefined = useMemo(() => {
        if (!withdrawTuple) return undefined;
        const [
            availableWithdraw,
            availableWithdrawTokens,
            totalWithdrawn,
            totalTokensWithdrawn,
            lastReferralClaimAt,
        ] = withdrawTuple;
        return {
            availableWithdraw,
            availableWithdrawTokens,
            totalWithdrawn,
            totalTokensWithdrawn,
            lastReferralClaimAt,
        };
    }, [withdrawTuple]);

    const pending: PendingAll | undefined = useMemo(() => {
        if (!pendingTuple) return undefined;
        const [total, p0, p1, p2] = pendingTuple;
        return {total, p0, p1, p2};
    }, [pendingTuple]);

    const referral: ReferralInfo | undefined = useMemo(() => {
        if (!referralTuple) return undefined;
        if (!deepReferralStatus) return undefined;
        const [
            availableReferralTokens,
            availableReferralUSDCents,
            lastReferralClaimAt,
            directReferrals,
            teamMembers,
            teamDepositsCents,
        ] = referralTuple;
        const [
            unlocked, directsInWindow, windowStart, windowEnd
        ] = deepReferralStatus;
        return {
            availableReferralTokens,
            availableReferralUSDCents,
            lastReferralClaimAt,
            directReferrals: Number(directReferrals),
            teamMembers,
            teamDepositsCents: BigInt(teamDepositsCents),
            directCount: Number(directReferrals),
            teamSize: Number(teamMembers),
            unlocked, directsInWindow: Number(directsInWindow), windowStart: windowStart, windowEnd: windowEnd
        };
    }, [referralTuple, deepReferralStatus]);
    console.log('deepReferralStatus', deepReferralStatus)
    const vip: ProtocolData['vip'] | undefined = useMemo(() => {
        if (!vipTuple) return undefined;

        return vipTuple;
    }, [vipTuple]);
    const vipTables: ProtocolData['vipTables'] | undefined = useMemo(() => {
        if (!tablesTuple) return undefined;
        const [selfCents,
            directsMin,
            directsVip1Min,
            teamMin,
            perClaimCents,
            oneTimeCents,
            // vipPerClaimCents,
            // vipOneTimeCents,
            redeAllowed,
            periodSeconds] = tablesTuple;
        return {
            selfCents,
            directsMin,
            directsVip1Min,
            teamMin,
            perClaimCents,
            oneTimeCents,
            vipPerClaimCents: perClaimCents,
            vipOneTimeCents: oneTimeCents,
            redeAllowed,
            periodSeconds
        };
    }, [tablesTuple]);
    console.log('vipTuple', vipTuple, vip)
    const tokenBalanceFmt = tokenBalance !== undefined ? roundWithFormat(tokenBalance,) : undefined;
    const usdtBalanceFmt = usdtBalance !== undefined ? roundWithFormat(usdtBalance, 2) : undefined;
    const contractTokenBalanceFmt = contractTokenBalance !== undefined ? roundWithFormat(contractTokenBalance,) : undefined;
    const contractUsdtBalanceFmt = contractUsdtBalance !== undefined ? roundWithFormat(contractUsdtBalance) : undefined;
    const priceUSD = priceCents !== undefined ? (Number(priceCents) / 10 ** 18).toFixed(6) : undefined;
    console.log('priceUSD', priceUSD, priceCents)
    // ------------------------------
    // loading + toast wrapper
    // ------------------------------
    const [loading, setLoading] = useState<LoadingState>({
        approveUsdt: false,
        deposit: false,
        sell: false,
        claimAll: false,
        distributeTokens: false,
        claimPhase: false,
        claimReferral: false,
        claimVIP: false,
        setReferrer: false,
    });

    const runTx = useCallback(
        async <K extends keyof LoadingState>(
            key: K,
            label: string,
            txFn: () => Promise<`0x${string}`>
        ): Promise<`0x${string}`> => {
            setLoading((s) => ({...s, [key]: true}));
            let txHash: `0x${string}` | undefined;
            try {
                const waitPromise = (async () => {
                    const h = await txFn();
                    txHash = h;
                    if (!publicClient) return {blockNumber: BigInt(0)};
                    const receipt = await publicClient.waitForTransactionReceipt({hash: h});
                    return receipt;
                })();

                await toast.promise(waitPromise, {
                    loading: `${label}…`,
                    success: (r: any) => `${label} confirmed (block ${Number(r.blockNumber)})`,
                    error: (e: any) =>
                        e?.shortMessage || e?.message || `Failed to ${label.toLowerCase()}`,
                });

                // Refresh reads after success
                void refetch();
                return (txHash as `0x${string}`);
            } catch (e: any) {
                toast.error(e?.shortMessage || e?.message || "Transaction failed");
                throw e;
            } finally {
                setLoading((s) => ({...s, [key]: false}));
            }
        },
        [publicClient, refetch]
    );

    // ------------------------------
    // write actions (wrapped)
    // ------------------------------
    const approveUsdtIfNeeded = useCallback(
        async (cents: bigint, decs = usdtDecimals): Promise<`0x${string}`> => {
            if (!address || !usdt || !main) throw new Error("Missing address/contracts");
            const required = (cents * BigInt(10 ** decs)) / 100n;
            const allowance = usdtAllowance ?? 0n;

            if (allowance >= required) {
                // toast.success("USDT already approved");
                return "0x0000000000000000000000000000000000000000000000000000000000000000";
            }
            return runTx("approveUsdt", "Approve USDT", async () =>
                writeContractAsync({
                    address: usdt,
                    abi: erc20Abi,
                    functionName: "approve",
                    args: [main, 115792089237316195423570985008687907853269984665640564039457584007913129639935n],
                })
            );
        },
        [address, usdt, main, usdtAllowance, usdtDecimals, writeContractAsync, runTx]
    );

    const deposit = useCallback(
        async (depositUSDCents: bigint) => {
            if (!main) throw new Error("No main contract");
            if ((pending?.total || 0n) > 0n) {
                const confirmed = confirm(`You have some pending claims available, with deposit we will claim the tokens for you. Click confirm to continue!`)
                if (!confirmed) return;
            }
            const addr = () => {
                if (typeof window === 'undefined') return DEFAULT_REFERRER;
                console.log('(user?.referrer && user?.referrer !== \'0x0000000000000000000000000000000000000000\')', (user?.referrer && user?.referrer !== '0x0000000000000000000000000000000000000000'))
                if ((user?.referrer && user?.referrer !== '0x0000000000000000000000000000000000000000') || (address == DEFAULT_REFERRER)) return user?.referrer as `0x${string}`;
                try {
                    return getAddress(getQueryVar('ref_id') || DEFAULT_REFERRER) as `0x${string}`;
                } catch (e) {
                    toast.error(`Could not get referral address, using admin address`);
                    return DEFAULT_REFERRER as `0x${string}`;
                }
            }
            console.log('addr', addr(), user)
            const {request} = await publicClient.simulateContract({
                address: main,
                abi: mainAbi as any,
                functionName: "deposit",
                args: [depositUSDCents, addr()],
                account: address
            });
            return runTx("deposit", "Deposit", async () =>
                writeContractAsync({
                    address: main,
                    abi: mainAbi as any,
                    functionName: "deposit",
                    args: [depositUSDCents, addr()],
                })
            );
        },
        [main, writeContractAsync, runTx, user]
    );


    const sell = useCallback(
        async (depositUSDCents: bigint) => {
            if (!main) throw new Error("No main contract");
            return runTx("sell", "Sell", async () =>
                writeContractAsync({
                    address: main,
                    abi: mainAbi as any,
                    functionName: "sell",
                    args: [depositUSDCents],
                })
            );
        },
        [writeContractAsync, runTx]
    );

    const claimAll = useCallback(async () => {
        if (!main) throw new Error("No main contract");
        // const {request} = await publicClient.simulateContract({
        //     address: main,
        //     abi: mainAbi as any,
        //     functionName: "claimAll",
        //     args: [],
        //     account: address
        // });
        return runTx("claimAll", "Claim all rewards", async () => {
                return await writeContractAsync({
                    address: main,
                    abi: mainAbi as any,
                    functionName: "claimAll",
                    args: [],
                })
            }
        );
    }, [main, writeContractAsync, pending, runTx]);

    const distributeTokens = useCallback(async () => {
        if (!treasury || !main) throw new Error("No main contract");
        // const {request} = await publicClient.simulateContract({
        //     address: main,
        //     abi: mainAbi as any,
        //     functionName: "claimAll",
        //     args: [],
        //     account: address
        // });
        return runTx("distributeTokens", "Claim fees", async () => {
                return await writeContractAsync({
                    address: treasury,
                    abi: treasuryAbi as any,
                    functionName: "distribute",
                    args: [main],
                })
            }
        );
    }, [treasury, writeContractAsync, pending, runTx]);

    const claimPhase = useCallback(
        async (phase: 0 | 1 | 2) => {
            if (!main) throw new Error("No main contract");
            return runTx("claimPhase", `Claim phase ${phase}`, async () =>
                writeContractAsync({
                    address: main,
                    abi: mainAbi as any,
                    functionName: "claimPhase",
                    args: [phase],
                })
            );
        },
        [main, writeContractAsync, runTx]
    );

    const claimReferral = useCallback(async () => {
        if (!main) throw new Error("No main contract");
        return runTx("claimReferral", "Claim referral", async () =>
            writeContractAsync({
                address: main,
                abi: mainAbi as any,
                functionName: "claimReferral",
                args: [],
            })
        );
    }, [main, writeContractAsync, runTx]);

    const claimVIP = useCallback(async () => {
        if (!vipC) throw new Error("No main contract");
        // const _lastDepositAt = BigInt(userTuple[10] ?? 0n);
        // const now = BigInt(Math.floor(Date.now() / 1000)); // seconds
        // const expiry = _lastDepositAt + (4n * (rewardPeriod || 0n));
        if (claimsBlocked) {
            alert("Please activate your account first")
            return undefined;
        }
        return runTx("claimVIP", "Claim VIP", async () =>
            writeContractAsync({
                address: vipC,
                abi: vipModuleAbi as any,
                functionName: "claim",
                args: [],
            })
        );
    }, [writeContractAsync, claimsBlocked, runTx, userTuple, rewardPeriod]);

    const setReferrer = useCallback(
        async (ref: Address) => {
            if (!main) throw new Error("No main contract");
            return runTx("setReferrer", "Set referrer", async () =>
                writeContractAsync({
                    address: main,
                    abi: mainAbi as any,
                    functionName: "setReferrer",
                    args: [ref],
                })
            );
        },
        [main, writeContractAsync, runTx]
    );

    const history = useAllHistory(main, 10);
    const depositWindow: DepositWindow | undefined = useMemo(() => {
        if (!userTuple || !rewardPeriod) return undefined;

        const _lastDepositAt = BigInt(userTuple[10] ?? 0n);     // lastDepositAt
        const _rewardPeriod = BigInt(rewardPeriod ?? 0n);
        const _now = nowSec();
        console.log('_lastDepositAt', _lastDepositAt, _rewardPeriod)
        if (_lastDepositAt === 0n || _rewardPeriod === 0n) {
            // first deposit ever -> allowed immediately, starts now
            return {
                cycleEnd: 0n,
                earlyOpenAt: 0n,
                now: _now,
                allowed: true,
                early: false,
                startsAt: _now + _rewardPeriod, // first claim in 1 period
            };
        }
        const nextPhase: UserSnap['baseTranche'] | undefined = userTuple[(user?.nextPhase) + 3]
        // TODO: MAKE THIS BASED ON CLAIM CYCLE TIME, THIS IS WRONG
        const cycleEnd = userTuple[11];     // end of 40-day window
        const EARLY_DEPOSIT_WINDOW = _rewardPeriod; // 2 days
        // const earlyOpen = cycleEnd > EARLY_DEPOSIT_WINDOW ? (cycleEnd - EARLY_DEPOSIT_WINDOW) : 0n;
        const earlyOpen = userTuple[11];
        const allowed = _now >= earlyOpen;                       // inside early window or after end
        const early = allowed && _now < cycleEnd;              // early if before true end
        const startsAt = early ? cycleEnd + _rewardPeriod : _now;                 // contract anchors to cycleEnd if early
        console.log('_lastDepositAt early', early, cycleEnd, _now)
        return {
            cycleEnd,
            earlyOpenAt: earlyOpen,
            now: _now,
            allowed: allowed && nextPhase ? !nextPhase?.wasActiveBeforeGate : false,
            early,
            startsAt: startsAt + _rewardPeriod, // first claim after 1 period from anchor
        };
    }, [userTuple, rewardPeriod, user]);

    useEffect(() => {
        history.refetch();
    }, [mcData])

    // ------------------------------
    // pack context
    // ------------------------------
    const data: ProtocolData = useMemo(
        () => ({
            chainId,
            main,
            usdt,
            tokenBalance,
            usdtBalance,
            usdtAllowance,
            priceCents,
            rewardPeriod,
            claimPeriod,
            claimFeeBps: claimFeeBps ? Number(claimFeeBps) : undefined,
            directRefPercent,
            pending,
            referral,
            vip,
            user,
            treasuryBeneficiary: (treasuryBeneficiaries || []).find(a => a.wallet === address),
            tokenBalanceFmt,
            usdtBalanceFmt,
            contractTokenBalanceFmt,
            contractUsdtBalanceFmt,
            priceUSD,
            history,
            claimVip,
            withdraw,
            depositWindow,
            vipTables
        }),
        [history, chainId, pending, referral, vip, user, claimVip, withdraw, vipTables]
    );

    const actions: ProtocolActions = useMemo(
        () => ({
            refetch: () => {
                void refetch();
                void vipRefetch();
                void history.refetch();
            },
            loading,
            approveUsdtIfNeeded,
            deposit,
            sell,
            claimAll,
            distributeTokens,
            claimPhase,
            claimReferral,
            claimVIP,
            setReferrer,
        }),
        [refetch, loading, approveUsdtIfNeeded, deposit, claimAll, distributeTokens, claimPhase, claimReferral, claimVIP, setReferrer, history, sell]
    );

    return <ProtocolContext.Provider value={{data, actions}}>{children}</ProtocolContext.Provider>;
}
