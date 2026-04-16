"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ApiClientError, get, put } from "@/lib/api-client";
import { useVisitorAuth } from "@/app/(visitor)/layout";

interface AppointmentItem {
  id: string;
  counselorId: string;
  status: string;
  appointmentTime: string;
  notes?: string | null;
  cancelReason?: string | null;
  room?: { id: string; name: string } | null;
  counselor: {
    id: string;
    user: {
      id: string;
      name: string;
    };
  };
  schedule: {
    id: string;
    date: string;
    startTime: string;
    endTime: string;
    status: string;
  };
}

interface CounselorDetail {
  id: string;
  pricePerSession: number;
}

const STATUS_TABS = [
  { key: "ALL", label: "全部", status: undefined },
  { key: "PENDING", label: "待确认", status: "PENDING" },
  { key: "CONFIRMED", label: "已确认", status: "CONFIRMED" },
  { key: "COMPLETED", label: "已完成", status: "COMPLETED" },
  { key: "CANCELLED", label: "已取消", status: "CANCELLED" },
] as const;

const STATUS_STYLE_MAP: Record<string, string> = {
  PENDING: "bg-orange-50 text-orange-600 border-orange-200",
  CONFIRMED: "bg-blue-50 text-blue-600 border-blue-200",
  COMPLETED: "bg-emerald-50 text-emerald-600 border-emerald-200",
  CANCELLED: "bg-gray-100 text-gray-600 border-gray-200",
  IN_PROGRESS: "bg-sky-50 text-sky-600 border-sky-200",
  NO_SHOW: "bg-gray-100 text-gray-600 border-gray-200",
};

const STATUS_LABEL_MAP: Record<string, string> = {
  PENDING: "待确认",
  CONFIRMED: "已确认",
  COMPLETED: "已完成",
  CANCELLED: "已取消",
  IN_PROGRESS: "咨询中",
  NO_SHOW: "未到场",
};

function toYuan(amount?: number): string {
  if (typeof amount !== "number") {
    return "费用待确认";
  }
  return `¥${(amount / 100).toFixed(0)}`;
}

export default function MyAppointmentsPage() {
  const { user, loading: authLoading, loginDemo } = useVisitorAuth();
  const searchParams = useSearchParams();
  const focusId = searchParams.get("focus");
  const [activeTab, setActiveTab] = useState<(typeof STATUS_TABS)[number]["key"]>("ALL");
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const [expandedId, setExpandedId] = useState<string>("");
  const [cancelReasonById, setCancelReasonById] = useState<Record<string, string>>({});
  const [cancelingId, setCancelingId] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  useEffect(() => {
    if (focusId) {
      setExpandedId(focusId);
    }
  }, [focusId]);

  const activeStatus = useMemo(
    () => STATUS_TABS.find((item) => item.key === activeTab)?.status,
    [activeTab],
  );

  const loadAppointments = async () => {
    if (!user) {
      setAppointments([]);
      return;
    }

    setLoading(true);
    setErrorMessage("");
    try {
      const search = new URLSearchParams();
      if (activeStatus) {
        search.set("status", activeStatus);
      }

      const query = search.toString();
      const result = await get<AppointmentItem[]>(`/api/appointments${query ? `?${query}` : ""}`);
      const nextAppointments = result.data ?? [];
      setAppointments(nextAppointments);

      const uniqueCounselorIds = Array.from(new Set(nextAppointments.map((item) => item.counselorId)));
      const missingCounselorIds = uniqueCounselorIds.filter((id) => typeof priceMap[id] !== "number");

      if (missingCounselorIds.length > 0) {
        const entries = await Promise.all(
          missingCounselorIds.map(async (counselorId) => {
            const counselor = await get<CounselorDetail>(`/api/counselors/${counselorId}`);
            return [counselorId, counselor.data.pricePerSession] as const;
          }),
        );

        setPriceMap((previous) => {
          const merged = { ...previous };
          for (const [id, price] of entries) {
            merged[id] = price;
          }
          return merged;
        });
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载预约失败，请稍后重试");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && user) {
      void loadAppointments();
    }
  }, [authLoading, user?.id, activeStatus]);

  const handleDemoLogin = async () => {
    setLoginSubmitting(true);
    setErrorMessage("");
    try {
      await loginDemo();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("体验登录失败，请稍后重试");
      }
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleCancel = async (appointmentId: string) => {
    const reason = (cancelReasonById[appointmentId] || "").trim();
    if (!reason) {
      setErrorMessage("请输入取消原因");
      return;
    }

    setCancelingId(appointmentId);
    setErrorMessage("");
    try {
      await put(`/api/appointments/${appointmentId}/cancel`, {
        cancelReason: reason,
      });
      setCancelReasonById((previous) => ({ ...previous, [appointmentId]: "" }));
      await loadAppointments();
      if (expandedId === appointmentId) {
        setExpandedId("");
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("取消预约失败，请稍后重试");
      }
    } finally {
      setCancelingId("");
    }
  };

  if (authLoading) {
    return (
      <div className="rounded-3xl border border-primary/15 bg-white p-4 text-sm text-gray-500">
        正在验证登录状态...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-4">
        <section className="rounded-3xl border border-primary/15 bg-white p-5">
          <h1 className="text-lg font-semibold text-gray-800">我的预约</h1>
          <p className="mt-2 text-sm text-gray-600">登录后可查看预约记录、取消未开始预约。</p>
          <button
            type="button"
            onClick={handleDemoLogin}
            disabled={loginSubmitting}
            className="mt-4 rounded-2xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loginSubmitting ? "登录中..." : "一键体验登录"}
          </button>
        </section>
        {errorMessage ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-600">
            {errorMessage}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-2">
      <section className="rounded-3xl border border-primary/15 bg-white p-4">
        <h1 className="text-lg font-semibold text-gray-800">我的预约</h1>
        <p className="mt-1 text-sm text-gray-500">支持查看详情与取消待确认/已确认预约。</p>

        <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1">
          {STATUS_TABS.map((tab) => {
            const active = tab.key === activeTab;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs transition ${
                  active
                    ? "border-primary bg-primary text-white"
                    : "border-primary/20 bg-white text-gray-600 hover:bg-accent/50"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {errorMessage ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-600">
          {errorMessage}
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-primary/15 bg-white p-4 text-sm text-gray-500">
          正在加载预约记录...
        </div>
      ) : null}

      {!loading && appointments.length === 0 ? (
        <div className="rounded-2xl border border-primary/15 bg-white p-4 text-sm text-gray-500">
          暂无预约记录，去首页选一个合适时段吧。
        </div>
      ) : null}

      {!loading &&
        appointments.map((appointment) => {
          const expanded = expandedId === appointment.id;
          const canCancel = appointment.status === "PENDING" || appointment.status === "CONFIRMED";
          const statusClass =
            STATUS_STYLE_MAP[appointment.status] || "bg-gray-100 text-gray-600 border-gray-200";
          const statusLabel = STATUS_LABEL_MAP[appointment.status] || appointment.status;
          const cancelReason = cancelReasonById[appointment.id] || "";

          return (
            <article
              key={appointment.id}
              className="rounded-3xl border border-primary/15 bg-white p-4 transition hover:shadow-sm"
            >
              <button
                type="button"
                onClick={() => setExpandedId(expanded ? "" : appointment.id)}
                className="w-full text-left"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-gray-800">
                      {appointment.counselor.user.name}
                    </h2>
                    <p className="mt-0.5 text-sm text-gray-500">
                      {appointment.schedule.date} {appointment.schedule.startTime}-
                      {appointment.schedule.endTime}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-xs font-medium ${statusClass}`}
                  >
                    {statusLabel}
                  </span>
                </div>
                <p className="mt-2 text-sm text-primary">{toYuan(priceMap[appointment.counselorId])}</p>
              </button>

              {expanded ? (
                <div className="mt-3 space-y-3 rounded-2xl bg-accent/45 p-3 text-sm text-gray-600">
                  <p>
                    预约编号：<span className="font-mono text-xs">{appointment.id}</span>
                  </p>
                  <p>咨询师：{appointment.counselor.user.name}</p>
                  <p>时段：{appointment.schedule.date} {appointment.schedule.startTime}-{appointment.schedule.endTime}</p>
                  <p>咨询备注：{appointment.notes || "无"}</p>
                  <p>咨询室：{appointment.room?.name || "待分配"}</p>
                  <p>取消原因：{appointment.cancelReason || "无"}</p>

                  {canCancel ? (
                    <div className="space-y-2">
                      <textarea
                        value={cancelReason}
                        onChange={(event) =>
                          setCancelReasonById((previous) => ({
                            ...previous,
                            [appointment.id]: event.target.value,
                          }))
                        }
                        placeholder="请输入取消原因（必填）"
                        rows={2}
                        className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                      />
                      <button
                        type="button"
                        onClick={() => void handleCancel(appointment.id)}
                        disabled={cancelingId === appointment.id}
                        className="rounded-xl bg-gray-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {cancelingId === appointment.id ? "提交中..." : "取消预约"}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
    </div>
  );
}
