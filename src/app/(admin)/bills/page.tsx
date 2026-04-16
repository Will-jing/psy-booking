"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { StatsCard } from "@/components/ui/StatsCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ApiClientError, get, put } from "@/lib/api-client";

interface BillItem {
  id: string;
  amount: number;
  status: string;
  paymentMethod: string | null;
  paidAt: string | null;
  appointment: {
    visitor: {
      name: string;
    } | null;
    counselor: {
      user: {
        name: string;
      } | null;
    } | null;
  } | null;
}

interface BillStatsResponse {
  totalRevenue: number;
  totalUnpaid: number;
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

type BillStatusFilter = "" | "unpaid" | "paid" | "refunded";
type PaymentMethod = "CASH" | "TRANSFER" | "OTHER";

function formatAmount(cents: number): string {
  return `${(cents / 100).toFixed(2)} 元`;
}

function formatDateTime(value: string | null): string {
  if (!value) {
    return "-";
  }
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

function paymentMethodLabel(value: string | null): string {
  if (value === "CASH") {
    return "现金";
  }
  if (value === "TRANSFER") {
    return "转账";
  }
  if (value === "OTHER") {
    return "其他";
  }
  return "-";
}

export default function BillsPage() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [bills, setBills] = useState<BillItem[]>([]);
  const [pagination, setPagination] = useState<Pagination | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<BillStatusFilter>("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [stats, setStats] = useState<BillStatsResponse>({
    totalRevenue: 0,
    totalUnpaid: 0,
  });
  const [payDialogOpen, setPayDialogOpen] = useState(false);
  const [payingBillId, setPayingBillId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("TRANSFER");
  const [payNotes, setPayNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const queryText = useMemo(() => {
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
    return query.toString();
  }, [endDate, page, startDate, status]);

  const loadBills = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const result = await get<BillItem[]>(`/api/bills?${queryText}`);
      setBills(result.data);
      setPagination(result.pagination as Pagination | undefined);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载账单列表失败，请稍后重试");
        console.error("Load bills failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, [queryText]);

  const loadStats = useCallback(async () => {
    const query = new URLSearchParams();
    if (startDate) {
      query.set("startDate", startDate);
    }
    if (endDate) {
      query.set("endDate", endDate);
    }

    try {
      const suffix = query.toString() ? `?${query.toString()}` : "";
      const result = await get<BillStatsResponse>(`/api/bills/stats${suffix}`);
      setStats({
        totalRevenue: result.data.totalRevenue ?? 0,
        totalUnpaid: result.data.totalUnpaid ?? 0,
      });
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载账单统计失败，请稍后重试");
        console.error("Load bill stats failed:", error);
      }
    }
  }, [endDate, startDate]);

  useEffect(() => {
    loadBills();
  }, [loadBills]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  function openPayDialog(billId: string): void {
    setPayingBillId(billId);
    setPaymentMethod("TRANSFER");
    setPayNotes("");
    setPayDialogOpen(true);
  }

  async function handlePaySubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!payingBillId) {
      return;
    }

    setSubmitting(true);
    setErrorMessage("");
    try {
      await put(`/api/bills/${payingBillId}/pay`, {
        paymentMethod,
        notes: payNotes.trim() || undefined,
      });
      setPayDialogOpen(false);
      await Promise.all([loadBills(), loadStats()]);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("标记账单已付失败，请稍后重试");
        console.error("Pay bill failed:", error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const columns = useMemo<DataTableColumn<BillItem>[]>(
    () => [
      {
        key: "visitor",
        title: "来访者",
        render: (item) => item.appointment?.visitor?.name || "-",
      },
      {
        key: "counselor",
        title: "咨询师",
        render: (item) => item.appointment?.counselor?.user?.name || "-",
      },
      {
        key: "amount",
        title: "金额",
        render: (item) => formatAmount(item.amount),
      },
      {
        key: "status",
        title: "状态",
        render: (item) => <StatusBadge status={item.status} type="bill" />,
      },
      {
        key: "paymentMethod",
        title: "付款方式",
        render: (item) => paymentMethodLabel(item.paymentMethod),
      },
      {
        key: "paidAt",
        title: "付款时间",
        render: (item) => formatDateTime(item.paidAt),
      },
      {
        key: "actions",
        title: "操作",
        className: "text-right",
        render: (item) => (
          <div className="flex justify-end">
            {item.status === "UNPAID" ? (
              <button
                type="button"
                className="rounded-lg border border-primary/25 px-2.5 py-1 text-xs text-primary hover:bg-primary hover:text-white"
                onClick={() => openPayDialog(item.id)}
              >
                标记已付
              </button>
            ) : (
              <span className="text-xs text-gray-400">-</span>
            )}
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-gray-800">账单管理</h2>
        <p className="text-sm text-gray-500">支持账单筛选、收入统计与手动标记付款</p>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatsCard title="总收入" value={formatAmount(stats.totalRevenue)} icon={<span className="text-lg">💰</span>} color="accent" />
        <StatsCard title="未付总额" value={formatAmount(stats.totalUnpaid)} icon={<span className="text-lg">🧾</span>} color="secondary" />
      </section>

      <section className="rounded-2xl border border-primary/20 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <select
            value={status}
            className="rounded-xl border border-primary/20 px-3 py-2 text-sm text-gray-700"
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value as BillStatusFilter);
            }}
          >
            <option value="">全部状态</option>
            <option value="unpaid">待支付</option>
            <option value="paid">已支付</option>
            <option value="refunded">已退款</option>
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
            onClick={() => {
              loadBills();
              loadStats();
            }}
          >
            刷新
          </button>
        </div>
      </section>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{errorMessage}</div>
      ) : null}

      <DataTable columns={columns} data={bills} loading={loading} pagination={pagination} onPageChange={setPage} />

      {payDialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/35" onClick={() => setPayDialogOpen(false)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-primary/20 bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-800">标记账单已支付</h3>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-accent/60 hover:text-gray-700"
                onClick={() => setPayDialogOpen(false)}
              >
                关闭
              </button>
            </div>
            <form className="space-y-4" onSubmit={handlePaySubmit}>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>付款方式</span>
                <select
                  value={paymentMethod}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}
                >
                  <option value="CASH">现金</option>
                  <option value="TRANSFER">转账</option>
                  <option value="OTHER">其他</option>
                </select>
              </label>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>备注（可选）</span>
                <textarea
                  rows={3}
                  value={payNotes}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setPayNotes(event.target.value)}
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="rounded-xl border border-primary/25 px-4 py-2 text-sm text-primary hover:bg-primary hover:text-white"
                  onClick={() => setPayDialogOpen(false)}
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "提交中..." : "确认已支付"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
