"use client";

import { dayLabel } from "./day-label";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface SeriesPoint {
  day: string; // YYYY-MM-DD (UTC)
  value: number;
}

/** Single-series daily bar chart. Zero-based integer y axis; ticks weekly. */
export default function TrendChart({ data, label }: { data: SeriesPoint[]; label: string }) {
  // Weekly ticks counted back from the latest day, so the newest day is always labelled.
  const last = data.length - 1;
  const ticks = data.filter((_, i) => (last - i) % 7 === 0).map((p) => p.day);
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -20 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis
          dataKey="day"
          ticks={ticks}
          tickFormatter={dayLabel}
          tickLine={false}
          axisLine={{ stroke: "hsl(var(--border))" }}
          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
          interval={0}
        />
        <YAxis
          allowDecimals={false}
          domain={[0, (max: number) => Math.max(1, max)]}
          tickLine={false}
          axisLine={false}
          width={44}
          tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
        />
        <Tooltip
          cursor={{ fill: "hsl(var(--muted))" }}
          isAnimationActive={false}
          labelFormatter={(d: string) => dayLabel(d)}
          formatter={(v: number) => [v.toLocaleString("en-US"), label]}
          contentStyle={{
            borderRadius: 12,
            border: "1px solid hsl(var(--border))",
            boxShadow: "0 1px 2px rgb(0 0 0 / 0.05)",
            fontSize: 12,
          }}
        />
        <Bar dataKey="value" name={label} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
