"use client";

import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface ChartDatum {
  label: string;
  value: number;
  sublabel?: string;
}

export function RevenueBarChart({ data }: { data: ChartDatum[] }) {
  if (!data.length) {
    return (
      <div className="flex h-60 items-center justify-center text-xs text-ink-secondary">
        No extracted revenue figures available yet.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EAE7E0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#77736C", fontSize: 11 }}
            axisLine={{ stroke: "#EAE7E0" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "#77736C", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) =>
              v >= 1_000_000
                ? `$${(v / 1_000_000).toFixed(1)}M`
                : v >= 1_000
                  ? `$${(v / 1_000).toFixed(0)}K`
                  : `$${v}`
            }
          />
          <Tooltip
            cursor={{ fill: "#F3F0E9" }}
            contentStyle={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #EAE7E0",
              borderRadius: "8px",
              fontSize: "12px",
              color: "#252525",
            }}
            formatter={(val: number) => [`$${val.toLocaleString("en-US")}`, "Extracted Value"]}
          />
          <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={48}>
            {data.map((_, idx) => (
              <Cell key={idx} fill={idx % 2 === 0 ? "#9B8265" : "#478568"} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function UserGrowthChart({ data }: { data: ChartDatum[] }) {
  if (!data.length) {
    return (
      <div className="flex h-60 items-center justify-center text-xs text-ink-secondary">
        No historical user metrics extracted yet.
      </div>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EAE7E0" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#77736C", fontSize: 11 }}
            axisLine={{ stroke: "#EAE7E0" }}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "#77736C", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) =>
              v >= 1_000_000
                ? `${(v / 1_000_000).toFixed(1)}M`
                : v >= 1_000
                  ? `${(v / 1_000).toFixed(0)}K`
                  : `${v}`
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #EAE7E0",
              borderRadius: "8px",
              fontSize: "12px",
              color: "#252525",
            }}
            formatter={(val: number) => [val.toLocaleString("en-US"), "Users"]}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke="#478568"
            strokeWidth={2.2}
            dot={{ r: 4, fill: "#478568", strokeWidth: 0 }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
