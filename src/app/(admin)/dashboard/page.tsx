"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { StatsCard } from "@/components/ui/StatsCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiClientError, get } from "@/lib/api-client";
import { useCurrentUser } from "../layout";

interface RecentAppointment {
  id: string;
  appointmentTime: string;
  status: string;
  visitor: {
    name: string;
  };
  counselor: {
    user: {
      name: string;
    };
  };
  room: {
    name: string;
  } | null;
}

interface BillStatsResponse {
  totalRevenue: number;
}

interface DashboardStats {
  todayAppointments: number;
  pendingAppointments: number;
  monthlyRevenue: number;
  activeCounselors: number;
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }

  return parsed.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCurrencyInYuan(cents: number): string {
  return `¥ ${(cents / 100).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function DashboardPage() {
  const currentUser = useCurrentUser();
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [stats, setStats] = useState<DashboardStats>({
    todayAppointments: 0,
    pendingAppointments: 0,
    monthlyRevenue: 0,
    activeCounselors: 0,
  });
  const [recentAppointments, setRecentAppointments] = useState<RecentAppointment[]>([]);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    try {
      const date = new Date();
      const dateText = date.toISOString().slice(0, 10);

      const [todayRes, pendingRes, billStatsRes, counselorRes, latestRes] = await Promise.all([
        get<RecentAppointment[]>(`/api/appointments?startDate=${dateText}&endDate=${dateText}&page=1&pageSize=1`),
        get<RecentAppointment[]>("/api/appointments?status=PENDING&page=1&pageSize=1"),
        get<BillStatsResponse>("/api/bills/stats"),
        get<unknown[]>("/api/counselors?status=ACTIVE&page=1&pageSize=1"),
        get<RecentAppointment[]>("/api/appointments?page=1&pageSize=5"),
      ]);

      setStats({
        todayAppointments: todayRes.pagination?.total ?? todayRes.data.length,
        pendingAppointments: pendingRes.pagination?.total ?? pendingRes.data.length,
        monthlyRevenue: billStatsRes.data.totalRevenue ?? 0,
        activeCounselors: counselorRes.pagination?.total ?? counselorRes.data.length,
      });
      setRecentAppointments(latestRes.data);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载仪表盘数据失败，请稍后重试");
        console.error("Load dashboard failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  const columns = useMemo<DataTableColumn<RecentAppointment>[]>(
    () => [
      {
        key: "appointmentTime",
        title: "预约时间",
        render: (item) => formatDateTime(item.appointmentTime),
      },
      {
        key: "visitor",
        title: "来访者",
        render: (item) => item.visitor?.name || "-",
      },
      {
        key: "counselor",
        title: "咨询师",
        render: (item) => item.counselor?.user?.name || "-",
      },
      {
        key: "room",
        title: "咨询室",
        render: (item) => item.room?.name || "未分配",
      },
      {
        key: "status",
        title: "状态",
        render: (item) => <StatusBadge status={item.status} type="appointment" />,
      },
    ],
    [],
  );

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-gray-800">欢迎回来，{currentUser?.name ?? "管理员"}</h2>
        <p className="text-sm text-gray-500">以下是今天的核心经营数据概览</p>
      </div>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
          {errorMessage}
        </div>
      ) : null}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatsCard
          title="今日预约数"
          value={stats.todayAppointments}
          icon={<span className="text-lg">📅</span>}
          trend="实时统计"
          color="primary"
        />
        <StatsCard
          title="待确认预约"
          value={stats.pendingAppointments}
          icon={<span className="text-lg">⏳</span>}
          trend="需要尽快处理"
          color="secondary"
        />
        <StatsCard
          title="本月收入"
          value={formatCurrencyInYuan(stats.monthlyRevenue)}
          icon={<span className="text-lg">💰</span>}
          trend="已支付账单汇总"
          color="accent"
        />
        <StatsCard
          title="活跃咨询师数"
          value={stats.activeCounselors}
          icon={<span className="text-lg">🧑‍⚕️</span>}
          trend="状态为 ACTIVE"
          color="secondary"
        />
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-800">近期预约（最新 5 条）</h3>
          <button
            type="button"
            className="rounded-lg border border-primary/30 px-3 py-1.5 text-sm text-primary transition hover:bg-primary hover:text-white"
            onClick={loadDashboardData}
          >
            刷新
          </button>
        </div>
        <DataTable columns={columns} data={recentAppointments} loading={loading} />
      </section>
    </div>
  );
}
