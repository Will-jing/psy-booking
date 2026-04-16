"use client";

import type { ReactNode } from "react";

interface StatsCardProps {
  title: string;
  value: string | number;
  icon?: ReactNode;
  trend?: string;
  color?: "primary" | "secondary" | "accent";
}

const colorStyles: Record<NonNullable<StatsCardProps["color"]>, string> = {
  primary: "bg-primary/10 border-primary/30 text-primary",
  secondary: "bg-secondary/10 border-secondary/30 text-secondary",
  accent: "bg-accent border-primary/20 text-gray-700",
};

export function StatsCard({
  title,
  value,
  icon,
  trend,
  color = "primary",
}: StatsCardProps) {
  return (
    <div className="rounded-2xl border border-primary/20 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-500">{title}</p>
          <p className="text-3xl font-semibold text-gray-800">{value}</p>
        </div>
        <div className={`rounded-xl border px-3 py-2 ${colorStyles[color]}`}>{icon ?? <span>📊</span>}</div>
      </div>
      {trend ? <p className="mt-4 text-sm text-gray-500">{trend}</p> : null}
    </div>
  );
}
