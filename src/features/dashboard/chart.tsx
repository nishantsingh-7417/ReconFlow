"use client";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
export function MaterialChart({
  data,
  unit,
}: {
  data: { month: string; issued: number; received: number }[];
  unit: string;
}) {
  return (
    <div className="h-[248px] px-2 py-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 9, right: 12, left: 0, bottom: 0 }}
          barGap={4}
        >
          <CartesianGrid
            vertical={false}
            stroke="#e2e8f0"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="month"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#64748b" }}
          />
          <YAxis
            fontSize={11}
            tickLine={false}
            axisLine={false}
            tick={{ fill: "#64748b" }}
            width={53}
          />
          <Tooltip
            formatter={(value, name) => [
              Number(value).toLocaleString("en-IN") + " " + unit,
              name === "issued" ? "Issued" : "Received",
            ]}
            cursor={{ fill: "#f1f5f9" }}
          />
          <Bar
            dataKey="issued"
            fill="#2563eb"
            radius={[3, 3, 0, 0]}
            maxBarSize={28}
            isAnimationActive={false}
          />
          <Bar
            dataKey="received"
            fill="#93c5fd"
            radius={[3, 3, 0, 0]}
            maxBarSize={28}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
