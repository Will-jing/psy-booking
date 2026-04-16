"use client";

interface StatusBadgeProps {
  status: string;
  type?: "appointment" | "bill" | "schedule";
}

interface BadgeStyle {
  label: string;
  className: string;
}

const defaultStyle: BadgeStyle = {
  label: "未知状态",
  className: "bg-gray-100 text-gray-600 border-gray-200",
};

const appointmentMap: Record<string, BadgeStyle> = {
  PENDING: { label: "待确认", className: "bg-amber-100 text-amber-700 border-amber-200" },
  CONFIRMED: { label: "已确认", className: "bg-sky-100 text-sky-700 border-sky-200" },
  IN_PROGRESS: { label: "进行中", className: "bg-secondary/20 text-secondary border-secondary/30" },
  COMPLETED: { label: "已完成", className: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  CANCELLED: { label: "已取消", className: "bg-rose-100 text-rose-700 border-rose-200" },
  NO_SHOW: { label: "未到场", className: "bg-gray-100 text-gray-600 border-gray-200" },
};

const billMap: Record<string, BadgeStyle> = {
  UNPAID: { label: "待支付", className: "bg-amber-100 text-amber-700 border-amber-200" },
  PAID: { label: "已支付", className: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  REFUNDED: { label: "已退款", className: "bg-gray-100 text-gray-600 border-gray-200" },
};

const scheduleMap: Record<string, BadgeStyle> = {
  AVAILABLE: { label: "可预约", className: "bg-emerald-100 text-emerald-700 border-emerald-200" },
  BOOKED: { label: "已占用", className: "bg-primary/15 text-primary border-primary/25" },
  BLOCKED: { label: "已封锁", className: "bg-rose-100 text-rose-700 border-rose-200" },
};

function getStyle(status: string, type: NonNullable<StatusBadgeProps["type"]>): BadgeStyle {
  const normalizedStatus = status.toUpperCase();
  if (type === "appointment") {
    return appointmentMap[normalizedStatus] ?? { ...defaultStyle, label: status };
  }

  if (type === "bill") {
    return billMap[normalizedStatus] ?? { ...defaultStyle, label: status };
  }

  return scheduleMap[normalizedStatus] ?? { ...defaultStyle, label: status };
}

export function StatusBadge({ status, type = "appointment" }: StatusBadgeProps) {
  const style = getStyle(status, type);
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${style.className}`}>
      {style.label}
    </span>
  );
}
