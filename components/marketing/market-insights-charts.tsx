"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatPrice } from "@/lib/utils";

export interface CityPrice {
  city: string;
  state: string;
  avgPrice: number;
  count: number;
}

function PriceTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: CityPrice }> }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-border bg-popover p-3 text-sm shadow-lg">
      <p className="font-semibold text-foreground">
        {d.city}, {d.state}
      </p>
      <p className="mt-1 text-muted-foreground">
        Average <span className="font-medium text-foreground">{formatPrice(d.avgPrice)}/mo</span>
      </p>
      <p className="text-muted-foreground">
        {d.count} {d.count === 1 ? "listing" : "listings"}
      </p>
    </div>
  );
}

/** Horizontal bar chart of average monthly price by city. Loaded with next/dynamic (recharts stays out of the main bundle). */
export default function CityPriceChart({ data }: { data: CityPrice[] }) {
  const rows = data.map((d) => ({ ...d, label: `${d.city}, ${d.state}` }));
  return (
    <div className="h-full" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
          <XAxis
            type="number"
            tickFormatter={(v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${v}`)}
            tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={130}
            tick={{ fontSize: 12, fill: "hsl(var(--foreground))" }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<PriceTooltip />} cursor={{ fill: "hsl(var(--muted))" }} />
          <Bar dataKey="avgPrice" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
