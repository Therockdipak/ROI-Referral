"use client";

import { LineChart, Line, ResponsiveContainer, XAxis, Tooltip } from "recharts";

const generateData = (points: number = 30) => {
  const data = [];
  let value = Math.random() * 100 + 50; // smaller scale for zigzag
  const now = new Date();

  for (let i = 0; i < points; i++) {
    value += (Math.random() - 0.5) * 20; // random up/down to create zigzag
    value = Math.max(10, Math.min(200, value));

    const date = new Date(now.getTime() - (points - i) * 60 * 60 * 1000); // hourly

    data.push({
      date: date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
      }), // format like 19/08
      value: Math.round(value * 100) / 100,
    });
  }

  return data;
};

interface ChartProps {
  className?: string;
  color?: string;
}

export default function Chart({
  className = "h-20",
  color = "#31487A",
}: ChartProps) {
  const data = generateData();

  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <XAxis
            dataKey="date"
            tick={{ fontSize: 10, fill: "#555" }}
            axisLine={true}
            tickLine={false}
          />
          <Tooltip />
          <Line
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
