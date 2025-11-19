import React, { useState } from "react";
import { useProtocol } from "@/contexts/ProtocolContext";
import Button from "./ui/Button";

const BuyWidget = ({ className = "" }) => {
  const { actions, data } = useProtocol();

  const [amountIn, setAmountIn] = useState("");
  const [loading, setLoading] = useState(false);

  const minPurchase = 1;
  const maxPurchase = 50;

  const walletBalance = Number(data.user?.usdtBalance || 0n) / 1e18;

  const handleJoinNow = async () => {
    try {
      setLoading(true);
      await actions.approveUSDT(Number(amountIn));
      
      await actions.joinPlan(Number(amountIn));
      setAmountIn("");
    } catch (err) {
      console.error("JOIN FAILED:", err);
      alert(err instanceof Error ? err.message : "Join failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`${className} text-black rounded-lg border p-8`}>
      <div className="flex flex-col gap-4">
        <div className="flex justify-between items-center">
          <p className="text-xl">Join Now</p>
          <p>USDT</p>
        </div>

        <div className="p-3 text-2xl rounded-xl border border-[#777676]">
          <input
            type="number"
            value={amountIn}
            onChange={(e) => setAmountIn(e.target.value)}
            placeholder="0.00"
            className="w-full bg-transparent text-black focus:outline-none"
          />
          <p className="text-sm text-black">
            {walletBalance} USDT Available
          </p>
        </div>

        <div className="text-sm">
          <p>Minimum Purchase: ${minPurchase} USDT</p>
          <p>Maximum Purchase: ${maxPurchase} USDT</p>
        </div>
      </div>

      <Button
        handleClick={handleJoinNow}
        disabled={
          loading ||
          !amountIn ||
          Number(amountIn) < minPurchase ||
          Number(amountIn) > maxPurchase ||
          Number(amountIn) > walletBalance
        }
        extraClasses="w-full mt-4"
      >
        {loading ? "Processing..." : "Join Now"}
      </Button>
    </div>
  );
};

export default BuyWidget;
