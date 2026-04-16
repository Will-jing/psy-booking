"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AppointmentDrawer } from "@/components/appointment/AppointmentDrawer";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiClientError, get, put } from "@/lib/api-client";

interface AppointmentItem {
  id: string;
  appointmentTime: string;
  duration: number;
  status: string;
  visitor: { name: string };
  counselor: { user: { name: string } };
  room: { name: string } | null;
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

const STATUS_OPTIONS = ["", "PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "NO_SHOW"];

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

export default function AppointmentsPage() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [pagination, setPagination] = useState<Pagination | undefined>(undefined);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: "10",
      });
      if (status) {
        query.set("status", status);
      }
      if (startDate) {
        query.set("startDate", startDate);
      }
      if (endDate) {
        query.set("endDate", endDate);
      }
      const result = await get<AppointmentItem[]>(`/api/appointments?${query.toString()}`);
      setAppointments(result.data);
      setPagination(result.pagination as Pagination | undefined);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载预约列表失败，请稍后重试");
        console.error("Load appointments failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, [endDate, page, startDate, status]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  function openDetail(id: string): void {
    setActiveId(id);
    setDrawerOpen(true);
  }

  async function runAction(id: string, action: "confirm" | "cancel" | "complete"): Promise<void> {
    setErrorMessage("");
    try {
      if (action === "confirm") {
        await put(`/api/appointments/${id}/confirm`);
      } else if (action === "cancel") {
        const reason = window.prompt("请输入取消原因", "");
        if (!reason || !reason.trim()) {
          return;
        }
        await put(`/api/appointments/${id}/cancel`, { cancelReason: reason.trim() });
      } else {
        await put(`/api/appointments/${id}/complete`);
      }
      await loadAppointments();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("预约操作失败，请稍后重试");
        console.error("Appointment action failed:", error);
      }
    }
  }

  const columns = useMemo<DataTableColumn<AppointmentItem>[]>(
    () => [
      {
        key: "visitor",
        title: "来访者",
        render: (item) => (
          <button type="button" className="text-left text-primary hover:underline" onClick={() => openDetail(item.id)}>
            {item.visitor?.name || "-"}
          </button>
        ),
      },
      {
        key: "counselor",
        title: "咨询师",
        render: (item) => (
          <button type="button" className="text-left text-primary hover:underline" onClick={() => openDetail(item.id)}>
            {item.counselor?.user?.name || "-"}
          </button>
        ),
      },
      {
        key: "appointmentTime",
        title: "时间",
        render: (item) => (
          <button type="button" className="text-left text-primary hover:underline" onClick={() => openDetail(item.id)}>
            {formatDateTime(item.appointmentTime)}
          </button>
        ),
      },
      {
        key: "duration",
        title: "时长",
        render: (item) => (
          <button type="button" className="text-left text-primary hover:underline" onClick={() => openDetail(item.id)}>
            {item.duration} 分钟
          </button>
        ),
      },
      {
        key: "status",
        title: "状态",
        render: (item) => (
          <button type="button" className="text-left" onClick={() => openDetail(item.id)}>
            <StatusBadge status={item.status} type="appointment" />
          </button>
        ),
      },
      {
        key: "room",
        title: "咨询室",
        render: (item) => (
          <button type="button" className="text-left text-primary hover:underline" onClick={() => openDetail(item.id)}>
            {item.room?.name || "未分配"}
          </button>
        ),
      },
      {
        key: "actions",
        title: "操作",
        className: "text-right",
        render: (item) => (
          <div className="flex justify-end gap-2">
            {item.status === "PENDING" ? (
              <button
                type="button"
                className="rounded-lg border border-primary/25 px-2.5 py-1 text-xs text-primary hover:bg-primary hover:text-white"
                onClick={() => runAction(item.id, "confirm")}
              >
                确认
              </button>
            ) : null}
            {item.status === "CONFIRMED" ? (
              <button
                type="button"
                className="rounded-lg border border-emerald-300 px-2.5 py-1 text-xs text-emerald-700 hover:bg-emerald-50"
                onClick={() => runAction(item.id, "complete")}
              >
                完成
              </button>
            ) : null}
            {(item.status === "PENDING" || item.status === "CONFIRMED") ? (
              <button
                type="button"
                className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50"
                onClick={() => runAction(item.id, "cancel")}
              >
                取消
              </button>
            ) : null}
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-gray-800">预约管理</h2>
        <p className="text-sm text-gray-500">支持状态筛选、时间筛选与预约状态流转</p>
      </div>

      <section className="rounded-2xl border border-primary/20 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select
            value={status}
            className="rounded-xl border border-primary/20 px-3 py-2 text-sm text-gray-700"
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
          >
            {STATUS_OPTIONS.map((item) => (
              <option key={item || "ALL"} value={item}>
                {item || "全部状态"}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={startDate}
            className="rounded-xl border border-primary/20 px-3 py-2 text-sm text-gray-700"
            onChange={(event) => {
              setPage(1);
              setStartDate(event.target.value);
            }}
          />
          <input
            type="date"
            value={endDate}
            className="rounded-xl border border-primary/20 px-3 py-2 text-sm text-gray-700"
            onChange={(event) => {
              setPage(1);
              setEndDate(event.target.value);
            }}
          />
          <button
            type="button"
            className="rounded-xl border border-primary/25 px-3 py-2 text-sm text-primary hover:bg-primary hover:text-white"
            onClick={loadAppointments}
          >
            刷新列表
          </button>
        </div>
      </section>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{errorMessage}</div>
      ) : null}

      <DataTable columns={columns} data={appointments} loading={loading} pagination={pagination} onPageChange={setPage} />

      <AppointmentDrawer
        open={drawerOpen}
        appointmentId={activeId}
        onClose={() => setDrawerOpen(false)}
        onActionSuccess={loadAppointments}
      />
    </div>
  );
}
