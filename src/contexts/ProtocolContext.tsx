"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";

import {
  useAccount,
  useChainId,
  useReconnect,
  usePublicClient,
  useWalletClient,
} from "wagmi";

import { parseUnits } from "viem";
import ROIReferralJSON from "../../abi/contracts/ROIReferral.sol/ROIReferral.json";
import { contracts, DEFAULT_REFERRER } from "@/blockchain/contracts";

// --------------------------------------------------------
// Types
// --------------------------------------------------------
type UserData = {
  joinUSDT: bigint;
  joinTimestamp: bigint;
  roiPaidUSDT: bigint;
  lastRoiCalc: bigint;
  referrer: `0x${string}`;
  usdtBalance: bigint;
  levelBoosted: boolean;
  boosterUSDT: bigint;
  dailyWithdrawn: bigint;
  lastWithdrawDay: bigint;
  pendingRoi: bigint;
  lastClaimAmount: bigint; // NEW
  lastClaimTime: bigint; // NEW
};

type ProtocolState = {
  user?: UserData;
  directs: `0x${string}`[];
  teamCount: number;
  referralBusiness: bigint[];

  pendingROI: bigint;
  nextClaim: bigint;
  withdrawable: bigint;
  dailyLimit: bigint;
  levelEligibility: boolean[];
  totalWithdrawn: bigint;
  businessTillLevel: bigint;

  loading: boolean;
  error?: string;
  history: {
    deposits: DepositInfo[];
    rewards: ReferralRewardInfo[];
    withdrawals: WithdrawalInfo[];
  };
};

type ProtocolActions = {
  approveUSDT: (amount: number) => Promise<void>;
  joinPlan: (amount: number, referrer?: `0x${string}`) => Promise<void>;
  claimROI: () => Promise<void>;
  withdrawUSDT: (amount: number) => Promise<void>;
  buyBooster: (amount: number) => Promise<void>;
  buyLevelBoost: () => Promise<void>;

  getBusinessTillLevel: (level: number) => Promise<bigint>;

  pause: () => Promise<void>;
  unpause: () => Promise<void>;
  ownerWithdrawFreeUSDT: (amount: number) => Promise<void>;

  refresh: () => Promise<void>;
};

type ProtocolContextType = {
  data: ProtocolState;
  actions: ProtocolActions;
};

type DepositInfo = {
  amount: bigint;
  timestamp: bigint;
};

type ReferralRewardInfo = {
  from: `0x${string}`;
  level: number;
  amount: bigint;
  timestamp: bigint;
};

type WithdrawalInfo = {
  amount: bigint;
  fee: bigint;
  netAmount: bigint;
  timestamp: bigint;
};

// --------------------------------------------------------
const ProtocolContext = createContext<ProtocolContextType | undefined>(
  undefined
);

// --------------------------------------------------------
// Provider
// --------------------------------------------------------
export const ProtocolProvider = ({ children }: any) => {
  const { address } = useAccount();
  const chainId = useChainId();
  const publicClient = usePublicClient();
  const { reconnect } = useReconnect();
  const { data: walletClient } = useWalletClient();

  const [state, setState] = useState<ProtocolState>({
    directs: [],
    teamCount: 0,
    referralBusiness: [],
    pendingROI: 0n,
    nextClaim: 0n,
    withdrawable: 0n,
    dailyLimit: 0n,
    levelEligibility: [],
    totalWithdrawn: 0n,
    businessTillLevel: 0n,
    loading: true,
    history: {
      deposits: [],
      rewards: [],
      withdrawals: [],
    },
  });

  const ABI = ROIReferralJSON.abi;
  const mainAddress =
    chainId && contracts[chainId] ? contracts[chainId].main : undefined;

  const usdtAddress =
    chainId && contracts[chainId] ? contracts[chainId].usdt : undefined;

  const erc20ABI = [
    {
      name: "balanceOf",
      type: "function",
      stateMutability: "view",
      inputs: [{ name: "owner", type: "address" }],
      outputs: [{ name: "", type: "uint256" }],
    },
    {
      name: "approve",
      type: "function",
      stateMutability: "nonpayable",
      inputs: [
        { name: "spender", type: "address" },
        { name: "amount", type: "uint256" },
      ],
      outputs: [{ name: "", type: "bool" }],
    },
  ];

  // --------------------------------------------------------
  // Fetch All Contract Data
  // --------------------------------------------------------
  const fetchAll = useCallback(async () => {
    if (!address || !publicClient) return;
    if (!mainAddress || !usdtAddress) return;

    try {
      setState((s) => ({ ...s, loading: true }));

      const [
        rawUser,
        directs,
        teamCount,
        referralBusiness,
        pendingROI,
        nextClaim,
        withdrawable,
        dailyLimit,
        levelEligibility,
        walletBalance,
        totalWithdrawn,
        lastClaimAmount,
        lastClaimTime,
      ] = await Promise.all([
        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "getUser",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "getDirects",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "getTeamCount",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "getReferralBusiness",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "pendingROI",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "nextClaimTime",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "withdrawableUSDT",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "dailyWithdrawLimit",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "levelEligibility",
          args: [address],
        }),

        publicClient.readContract({
          address: usdtAddress,
          abi: erc20ABI,
          functionName: "balanceOf",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "totalWithdrawn",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "lastClaimAmount",
          args: [address],
        }),

        publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "lastClaimTime",
          args: [address],
        }),
      ]);

      const mappedUser: UserData = {
        joinUSDT: BigInt(rawUser[0] ?? 0n),
        joinTimestamp: BigInt(rawUser[1] ?? 0n),
        roiPaidUSDT: BigInt(rawUser[2] ?? 0n),
        lastRoiCalc: BigInt(rawUser[3] ?? 0n),
        referrer: rawUser[4],
        usdtBalance: BigInt(walletBalance),
        levelBoosted: Boolean(rawUser[6]),
        boosterUSDT: BigInt(rawUser[7] ?? 0n),
        dailyWithdrawn: BigInt(rawUser[8] ?? 0n),
        lastWithdrawDay: BigInt(rawUser[9] ?? 0n),
        pendingRoi: BigInt(rawUser[10] ?? 0n),
        lastClaimAmount: BigInt(lastClaimAmount ?? 0n), // NEW
        lastClaimTime: BigInt(lastClaimTime ?? 0n), // NEW
      };

      setState({
        user: mappedUser,
        directs,
        teamCount: Number(teamCount),
        referralBusiness: referralBusiness.map((x: any) => BigInt(x)),
        pendingROI: BigInt(pendingROI),
        nextClaim: BigInt(nextClaim),
        withdrawable: BigInt(withdrawable),
        dailyLimit: BigInt(dailyLimit),
        levelEligibility,
        totalWithdrawn: BigInt(totalWithdrawn),
        businessTillLevel: 0n, // updated later
        loading: false,
        lastClaimAmount: BigInt(lastClaimAmount),
        lastClaimTime: BigInt(lastClaimTime),
      });

      await fetchHistory();
    } catch (e: any) {
      setState((s) => ({
        ...s,
        loading: false,
        error: e?.message ?? "Failed to fetch",
      }));
    }
  }, [address, publicClient, mainAddress, usdtAddress]);

  // --------------------------------------------------------
  // Approve USDT
  // --------------------------------------------------------
  const approveUSDT = useCallback(
    async (amount: number) => {
      if (!walletClient) throw new Error("Wallet not connected");
      if (!usdtAddress || !mainAddress) throw new Error("Missing addresses");

      const amountWei = parseUnits(amount.toString(), 18);

      return walletClient.writeContract({
        address: usdtAddress,
        abi: erc20ABI,
        functionName: "approve",
        args: [mainAddress, amountWei],
      });
    },
    [walletClient, usdtAddress, mainAddress]
  );

  // --------------------------------------------------------
  // Join Plan
  // --------------------------------------------------------
  const joinPlan = useCallback(
    async (amount: number, referrer?: `0x${string}`) => {
      if (!walletClient) throw new Error("Wallet not connected");
      if (!mainAddress) throw new Error("Missing contract");

      const amountWei = parseUnits(amount.toString(), 18);

      await walletClient.writeContract({
        address: mainAddress,
        abi: ABI,
        functionName: "joinPlan",
        args: [referrer ?? DEFAULT_REFERRER, amountWei],
      });

      await fetchAll();
    },
    [walletClient, mainAddress, fetchAll]
  );

  // --------------------------------------------------------
  const claimROI = useCallback(async () => {
    if (!walletClient || !mainAddress) throw new Error("Missing contract");

    await walletClient.writeContract({
      address: mainAddress,
      abi: ABI,
      functionName: "claimROI",
      args: [],
    });

    await fetchAll();
  }, [walletClient, mainAddress, fetchAll]);

  // --------------------------------------------------------
  const withdrawUSDT = useCallback(
    async (amount: number) => {
      if (!walletClient || !mainAddress) throw new Error("Missing contract");

      await walletClient.writeContract({
        address: mainAddress,
        abi: ABI,
        functionName: "withdrawUSDT",
        args: [parseUnits(amount.toString(), 18)],
      });

      await fetchAll();
    },
    [walletClient, mainAddress, fetchAll]
  );

  // --------------------------------------------------------
  const buyBooster = useCallback(
    async (amount: number) => {
      if (!walletClient || !mainAddress || !usdtAddress)
        throw new Error("Missing addresses");

      const amountWei = parseUnits(amount.toString(), 18);

      // approve USDT first
      await walletClient.writeContract({
        address: usdtAddress,
        abi: erc20ABI,
        functionName: "approve",
        args: [mainAddress, amountWei],
      });

      await walletClient.writeContract({
        address: mainAddress,
        abi: ABI,
        functionName: "addWithdrawalBooster",
        args: [amountWei],
      });

      await fetchAll();
    },
    [walletClient, mainAddress, usdtAddress, fetchAll]
  );

  // --------------------------------------------------------
  const buyLevelBoost = useCallback(async () => {
    if (!walletClient || !mainAddress || !usdtAddress)
      throw new Error("Missing addresses");

    const cost = parseUnits("50", 18);

    await walletClient.writeContract({
      address: usdtAddress,
      abi: erc20ABI,
      functionName: "approve",
      args: [mainAddress, cost],
    });

    await walletClient.writeContract({
      address: mainAddress,
      abi: ABI,
      functionName: "purchaseLevelBoost",
      args: [],
    });

    await fetchAll();
  }, [walletClient, mainAddress, usdtAddress, fetchAll]);

  // --------------------------------------------------------
  const getBusinessTillLevel = useCallback(
    async (lvl: number) => {
      if (!mainAddress || !publicClient) return 0n;

      const total = await publicClient.readContract({
        address: mainAddress,
        abi: ABI,
        functionName: "getBusinessTillCurrentLevel",
        args: [address, lvl],
      });

      setState((s) => ({ ...s, businessTillLevel: BigInt(total) }));
      return BigInt(total);
    },
    [address, mainAddress, publicClient]
  );

  // --------------------------------------------------------
  // Owner Actions
  // --------------------------------------------------------
  const pause = useCallback(async () => {
    if (!walletClient || !mainAddress) return;
    await walletClient.writeContract({
      address: mainAddress,
      abi: ABI,
      functionName: "pause",
      args: [],
    });
  }, [walletClient, mainAddress]);

  const unpause = useCallback(async () => {
    if (!walletClient || !mainAddress) return;
    await walletClient.writeContract({
      address: mainAddress,
      abi: ABI,
      functionName: "unpause",
      args: [],
    });
  }, [walletClient, mainAddress]);

  const ownerWithdrawFreeUSDT = useCallback(
    async (amount: number) => {
      if (!walletClient || !mainAddress) return;

      await walletClient.writeContract({
        address: mainAddress,
        abi: ABI,
        functionName: "ownerWithdrawFreeUSDT",
        args: [address, parseUnits(amount.toString(), 18)],
      });

      await fetchAll();
    },
    [walletClient, mainAddress, address, fetchAll]
  );

  const fetchHistory = useCallback(async () => {
    if (!address || !publicClient || !mainAddress) return;

    try {
      const [depositsRaw, rewardsRaw, withdrawalsRaw] =
        await publicClient.readContract({
          address: mainAddress,
          abi: ABI,
          functionName: "getUserHistory",
          args: [address],
        });

      const deposits: DepositInfo[] = depositsRaw.map((d: any) => ({
        amount: BigInt(d.amount),
        timestamp: BigInt(d.timestamp),
      }));

      const rewards: ReferralRewardInfo[] = rewardsRaw.map((r: any) => ({
        from: r.from,
        level: Number(r.level),
        amount: BigInt(r.amount),
        timestamp: BigInt(r.timestamp),
      }));

      const withdrawals: WithdrawalInfo[] = withdrawalsRaw.map((w: any) => ({
        amount: BigInt(w.amount),
        fee: BigInt(w.fee),
        netAmount: BigInt(w.netAmount),
        timestamp: BigInt(w.timestamp),
      }));

      setState((s) => ({
        ...s,
        history: { deposits, rewards, withdrawals },
      }));
    } catch (err) {
      console.error("History fetch failed:", err);
    }
  }, [address, publicClient, mainAddress]);
  // --------------------------------------------------------
  // Refresh
  // --------------------------------------------------------
  useEffect(() => {
    reconnect();
  }, []);

  useEffect(() => {
    if (!address) return;
    fetchAll();
  }, [address, fetchAll]);

  // --------------------------------------------------------
  return (
    <ProtocolContext.Provider
      value={{
        data: state,
        actions: {
          approveUSDT,
          joinPlan,
          claimROI,
          withdrawUSDT,
          buyBooster,
          buyLevelBoost,

          getBusinessTillLevel,
          getUserHistory: fetchHistory,
          pause,
          unpause,
          ownerWithdrawFreeUSDT,

          refresh: fetchAll,
        },
      }}
    >
      {children}
    </ProtocolContext.Provider>
  );
};

// --------------------------------------------------------
export const useProtocol = () => {
  const ctx = useContext(ProtocolContext);
  if (!ctx) throw new Error("useProtocol must be inside ProtocolProvider");
  return ctx;
};
