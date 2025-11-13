import React, { useState, useEffect } from "react";

import arrow from "../assets/icons/arrow.png";
import Button from "./ui/Button";

interface BuyWidgetProps {
  className?: string;
}

const BuyWidget: React.FC<BuyWidgetProps> = ({ className = "" }) => {
  const [amountIn, setAmountIn] = useState("");
  const [amountOut, setAmountOut] = useState("0");

  const currentPrice = 0.1; // static
  const minPurchase = 1;
  const maxPurchase = 50;
  const walletBalance = 1000; // mock static balance

  useEffect(() => {
    if (amountIn) {
      const tokens = parseFloat(amountIn) / currentPrice;
      setAmountOut(tokens.toFixed(2));
    } else {
      setAmountOut("0");
    }
  }, [amountIn]);

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value === "" || /^\d*\.?\d*$/.test(value)) {
      setAmountIn(value);
    }
  };

  const handleBuy = () => {
    alert(`Purchased ${amountOut} TRADEBNB for $${amountIn} USDT`);
    setAmountIn("");
    setAmountOut("0");
  };

  const isBuyDisabled =
    !amountIn ||
    parseFloat(amountIn) < minPurchase ||
    parseFloat(amountIn) > maxPurchase ||
    parseFloat(amountIn) > walletBalance;

  return (
    <div
      className={`${className} text-white rounded-3xl justify-around border p-8 relative overflow-hidden rounded-lg text-white`}
    >
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[400px] h-[250px] pointer-events-none" />

      <div className="flex flex-col gap-4">
        <div className="flex justify-between text-black items-center">
          <p className="text-xl">Join Now</p>
          <p className="">USDT</p>
        </div>

        <div className="p-3 text-2xl rounded-xl border border-[#777676]">
          <input
            type="number"
            step="any"
            min="0"
            value={amountIn}
            onChange={handleAmountChange}
            placeholder="0.00"
            className="w-full border-none bg-transparent text-black focus:ring-0 focus:outline-none"
          />
          <p className="text-sm text-black">${walletBalance} USDT</p>
        </div>

        <div className="text-sm text-black">
          <p>Minimum Purchase: ${minPurchase} USDT</p>
          <p>Maximum Purchase: ${maxPurchase} USDT</p>
        </div>
      </div>

      {/* Arrow */}
      {/* <div className="my-4 flex justify-center">
        <img src={"/arrow.png"} alt="arrow" />
      </div> */}

      {/* Output Section */}    
      {/* <div className="flex flex-col gap-3">
        <p className="text-xl text-black">You receive</p>
        <div className="p-3 text-2xl text-black rounded-xl border border-[#777676]  mt-2">
          {amountOut} TRADEBNB
          <p className="text-sm text-black mt-1">@ ${currentPrice} per token</p>
        </div>
      </div> */}

      {/* Action Button */}
      <Button
        handleClick={handleBuy}
        disabled={isBuyDisabled}
        extraClasses={`w-full mt-4 ${
          isBuyDisabled ? "opacity-50 cursor-not-allowed" : ""
        }`}
      >
        Buy Now
      </Button>
    </div>
  );
};

export default BuyWidget;
