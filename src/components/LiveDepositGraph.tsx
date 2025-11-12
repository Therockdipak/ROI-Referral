"use client";
import React from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
} from "recharts";

interface DepositData {
  time: string;
  amount: number;
}

interface LiveDepositsGraphProps {
  title?: string;
  totalDeposits: number;
  data: DepositData[];
}

export default function LiveDepositsGraph({
  title = "Live Deposits Graphs",
  totalDeposits,
  data,
}: LiveDepositsGraphProps) {
  return (
    <div className="rounded-xl w-full border border-[#cfc8da] bg-card/500 text-card-foreground all-deposits-graphs">
      {/* Header */}
      <div className="flex-col space-y-1.5 p-6 flex justify-between items-center">
        <div className="font-semibold tracking-tight text-lg md:text-2xl">
          {title}
        </div>
        <span className="text-sm text-black">
          Total Deposits: {totalDeposits}
        </span>
      </div>

      {/* Chart */}
      <div className="p-2 pt-4">
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="time" tick={{ fontSize: 10 }} />
            {/* <YAxis /> */}
            <Tooltip />
            <Bar
              dataKey="amount"
              fill="#31487A"
              barSize={2} // thin spikes like your screenshot
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
