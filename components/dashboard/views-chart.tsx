"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatUtc } from "@/components/listing/dates";

export interface ViewsPoint {
  /** YYYY-MM-DD (UTC) */
  day: string;
  views: number;
}

const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Single-series daily views. Loaded lazily (recharts is heavy); one hue, recessive grid, tooltip on hover. */
export default function ViewsChart({ data }: { data: ViewsPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -16 }} barCategoryGap={2}>
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis
          dataKey="day"
          tickFormatter={(d: string) => formatUtc(toMs(d), "MMM d")}
          tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
          tickLine={false}
          axisLine={false}
          minTickGap={24}
        />
        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} width={44} />
        <Tooltip
          cursor={{ fill: "hsl(var(--muted))" }}
          contentStyle={{
            borderRadius: 12,
            border: "1px solid hsl(var(--border))",
            background: "hsl(var(--card))",
            fontSize: 13,
            boxShadow: "0 4px 16px -4px hsl(var(--primary) / 0.15)",
          }}
          labelStyle={{ color: "hsl(var(--muted-foreground))" }}
          itemStyle={{ color: "hsl(var(--foreground))" }}
          labelFormatter={(d: string) => formatUtc(toMs(d), "EEE, MMM d")}
          formatter={(v: number) => [v.toLocaleString(), "Views"]}
        />
        <Bar dataKey="views" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
