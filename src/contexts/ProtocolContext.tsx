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
import { parseUnits, formatUnits } from "viem";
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
  usdtBalance: bigint; // WALLET BALANCE NOW ✔️
  levelBoosted: boolean;
  boosterUSDT: bigint;
  dailyWithdrawn: bigint;
  lastWithdrawDay: bigint;
  pendingRoi: bigint;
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
  loading: boolean;
  error?: string;
};
 
type ProtocolActions = {
  joinPlan: (amountUSDT: number, referrer?: `0x${string}`) => Promise<void>;
  claimROI: () => Promise<void>;
  withdrawUSDT: (amount: number) => Promise<void>;
  buyBooster: (amount: number) => Promise<void>;
  buyLevelBoost: () => Promise<void>;
  refresh: () => Promise<void>;
};
 
type ProtocolContextType = {
  data: ProtocolState;
  actions: ProtocolActions;
};
 
// --------------------------------------------------------
// Context
// --------------------------------------------------------
const ProtocolContext = createContext<ProtocolContextType | undefined>(
  undefined
);
 
// --------------------------------------------------------
// Provider Component
// --------------------------------------------------------
export const ProtocolProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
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
    loading: true,
  });
 
  const ROIReferralABI = (ROIReferralJSON as any).abi || ROIReferralJSON;
 
  const mainAddress =
    chainId && contracts[chainId] ? contracts[chainId].main : undefined;
  const usdtAddress =
    chainId && contracts[chainId] ? contracts[chainId].usdt : undefined;
 
  console.log("🔍 Using USDT Address:", usdtAddress);
  console.log("🔍 User Address:", address);
 
  // --------------------------------------------------------
  // fetchAll() — FULL VERSION WITH WALLET USDT BALANCE ✔️
  // --------------------------------------------------------
  const fetchAll = useCallback(async () => {
    if (!address || !publicClient) return;
 
    if (!mainAddress || !usdtAddress) {
      setState((s) => ({
        ...s,
        loading: false,
        error: "No contract address configured for this chain",
      }));
      return;
    }
 
    try {
      setState((s) => ({ ...s, loading: true }));
 
      const erc20ABI = [
        {
          constant: true,
          inputs: [{ name: "owner", type: "address" }],
          name: "balanceOf",
          outputs: [{ name: "", type: "uint256" }],
          type: "function",
        },
        {
          constant: true,
          inputs: [],
          name: "decimals",
          outputs: [{ name: "", type: "uint8" }],
          type: "function",
        },
      ];
 
      const [
        rawUser,
        rawDirects,
        rawTeamCount,
        rawReferralBusiness,
        rawPendingROI,
        rawNextClaim,
        rawWithdrawable,
        rawDailyLimit,
        rawLevelEligibility,
        walletUSDTBalance,
        usdtDecimals,
      ] = await Promise.all([
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "getUser",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "getDirects",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "getTeamCount",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "getReferralBusiness",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "pendingROI",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "nextClaimTime",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "withdrawableUSDT",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "dailyWithdrawLimit",
          args: [address],
        }),
        publicClient.readContract({
          address: mainAddress,
          abi: ROIReferralABI,
          functionName: "levelEligibility",
          args: [address],
        }),
 
        // ✔️ REAL USDT WALLET BALANCE
        publicClient.readContract({
          address: usdtAddress,
          abi: erc20ABI,
          functionName: "balanceOf",
          args: [address],
        }),
 
        publicClient.readContract({
          address: usdtAddress,
          abi: erc20ABI,
          functionName: "decimals",
          args: [],
        }),
      ]);
 
      const mappedUser: UserData = {
        joinUSDT: BigInt(rawUser[0] ?? 0n),
        joinTimestamp: BigInt(rawUser[1] ?? 0n),
        roiPaidUSDT: BigInt(rawUser[2] ?? 0n),
        lastRoiCalc: BigInt(rawUser[3] ?? 0n),
        referrer: rawUser[4],
        usdtBalance: BigInt(walletUSDTBalance), // 🔥 FIXED ✔️
        levelBoosted: Boolean(rawUser[6]),
        boosterUSDT: BigInt(rawUser[7] ?? 0n),
        dailyWithdrawn: BigInt(rawUser[8] ?? 0n),
        lastWithdrawDay: BigInt(rawUser[9] ?? 0n),
        pendingRoi: BigInt(rawUser[10] ?? 0n),
      };
 
      setState({
        user: mappedUser,
        directs: rawDirects ?? [],
        teamCount: Number(rawTeamCount ?? 0),
        referralBusiness: (rawReferralBusiness ?? []).map((x: any) =>
          BigInt(x)
        ),
        pendingROI: BigInt(rawPendingROI ?? 0n),
        nextClaim: BigInt(rawNextClaim ?? 0n),
        withdrawable: BigInt(rawWithdrawable ?? 0n),
        dailyLimit: BigInt(rawDailyLimit ?? 0n),
        levelEligibility: rawLevelEligibility ?? [],
        loading: false,
      });
    } catch (err: any) {
      setState((s) => ({
        ...s,
        loading: false,
        error: err?.message ?? "Fetch failed",
      }));
    }
  }, [address, publicClient, mainAddress, usdtAddress]);
 
  // console.log("🔍 Raw Wallet USDT Balance:", walletUSDTBalance);
  // console.log("🔍 USDT Decimals:", usdtDecimals);
 
  // --------------------------------------------------------
  // Write wrapper
  // --------------------------------------------------------
 const write = async (payload: any) => {
  // signer from wagmi
  const signer = walletClient;

  if (!signer) {
    throw new Error("Wallet not connected");
  }

  return signer.writeContract({
    ...payload,
    chain: signer.chain,
  });
};
console.log("walletClient:", walletClient);
console.log("address:", address);

 
  // --------------------------------------------------------
  // Contract Actions
  // --------------------------------------------------------
 const joinPlan = useCallback(
  async (amountUSDT: number, referrer?: `0x${string}`) => {

    if (!walletClient) {
      throw new Error("Wallet not connected");
    }

    if (!mainAddress) {
      throw new Error("No contract address found");
    }

    await write({
      address: mainAddress,
      abi: ROIReferralABI,
      functionName: "joinPlan",
      args: [
        referrer ?? DEFAULT_REFERRER,
        parseUnits(amountUSDT.toString(), 18),
      ],
    });

    await fetchAll();
  },
  [mainAddress, fetchAll, walletClient]
);

 
  const claimROI = useCallback(async () => {
    if (!mainAddress) throw new Error("No contract address found");
    await write({
      address: mainAddress,
      abi: ROIReferralABI,
      functionName: "claimROI",
      args: [],
    });
    await fetchAll();
  }, [mainAddress, fetchAll]);
 
  const withdrawUSDT = useCallback(
    async (amount: number) => {
      if (!mainAddress) throw new Error("No contract address found");
      await write({
        address: mainAddress,
        abi: ROIReferralABI,
        functionName: "withdrawUSDT",
        args: [parseUnits(amount.toString(), 18)],
      });
      await fetchAll();
    },
    [mainAddress, fetchAll]
  );
 
  const buyBooster = useCallback(
    async (amount: number) => {
      if (!mainAddress) throw new Error("No contract address found");
      await write({
        address: mainAddress,
        abi: ROIReferralABI,
        functionName: "addWithdrawalBooster",
        args: [parseUnits(amount.toString(), 18)],
      });
      await fetchAll();
    },
    [mainAddress, fetchAll]
  );
 
  const buyLevelBoost = useCallback(async () => {
    if (!mainAddress) throw new Error("No contract address found");
    await write({
      address: mainAddress,
      abi: ROIReferralABI,
      functionName: "purchaseLevelBoost",
      args: [],
    });
    await fetchAll();
  }, [mainAddress, fetchAll]);
 
  // --------------------------------------------------------
  // Exposed Actions
  // --------------------------------------------------------
  const actions: ProtocolActions = {
    joinPlan,
    claimROI,
    withdrawUSDT,
    buyBooster,
    buyLevelBoost,
    refresh: fetchAll,
  };
 
  // Log state changes (debug)
  useEffect(() => {
    console.log("🟦 Protocol State Updated:", state);
  }, [state]);
 
  useEffect(() => {
  reconnect();  // 🔥 Fixes signer missing issue
}, []);
  // Auto-refresh
  useEffect(() => {
    if (!address) return;
    fetchAll();
    const id = setInterval(fetchAll, 15000);
    return () => clearInterval(id);
  }, [address, fetchAll]);
 
  return (
    <ProtocolContext.Provider value={{ data: state, actions }}>
      {children}
    </ProtocolContext.Provider>
  );
};
 
// --------------------------------------------------------
// Hook
// --------------------------------------------------------
export const useProtocol = () => {
  const ctx = useContext(ProtocolContext);
  if (!ctx)
    throw new Error("useProtocol must be used inside <ProtocolProvider />");
  return ctx;
};