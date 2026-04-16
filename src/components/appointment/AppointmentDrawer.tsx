"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError, get, put } from "@/lib/api-client";
import { StatusBadge } from "@/components/ui/StatusBadge";

interface AppointmentDetail {
  id: string;
  appointmentTime: string;
  duration: number;
  status: string;
  notes: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  visitor: { id: string; name: string; phone?: string | null; avatar?: string | null };
  counselor: {
    id: string;
    title: string;
    specialty: string;
    user: { id: string; name: string; avatar?: string | null };
  };
  room: { id: string; name: string; location?: string | null } | null;
  bill: {
    id: string;
    amount: number;
    status: string;
    paymentMethod: string | null;
    paidAt: string | null;
    notes: string | null;
    createdAt: string;
  } | null;
}

interface AppointmentDrawerProps {
  open: boolean;
  appointmentId: string | null;
  onClose: () => void;
  onActionSuccess?: () => void;
}

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }
  return parsed.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatAmount(cents: number): string {
  return `¥ ${(cents / 100).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function AppointmentDrawer({ open, appointmentId, onClose, onActionSuccess }: AppointmentDrawerProps) {
  const [detail, setDetail] = useState<AppointmentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const loadDetail = useCallback(async () => {
    if (!appointmentId || !open) {
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const result = await get<AppointmentDetail>(`/api/appointments/${appointmentId}`);
      setDetail(result.data);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载预约详情失败，请稍后重试");
        console.error("Load appointment detail failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, [appointmentId, open]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const canConfirm = useMemo(() => detail?.status === "PENDING", [detail?.status]);
  const canComplete = useMemo(() => detail?.status === "CONFIRMED", [detail?.status]);
  const canCancel = useMemo(
    () => detail?.status === "PENDING" || detail?.status === "CONFIRMED",
    [detail?.status],
  );

  async function runAction(endpoint: string, body?: unknown): Promise<void> {
    if (!appointmentId) {
      return;
    }
    setSubmitting(true);
    setErrorMessage("");
    try {
      await put(endpoint, body);
      await loadDetail();
      onActionSuccess?.();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("操作失败，请稍后重试");
        console.error("Appointment action failed:", error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirm(): Promise<void> {
    const roomInput = window.prompt("可选：输入咨询室 ID（留空则保持当前房间）", "");
    if (roomInput === null) {
      return;
    }
    const roomId = roomInput.trim();
    await runAction(`/api/appointments/${appointmentId}/confirm`, roomId ? { roomId } : undefined);
  }

  async function handleCancel(): Promise<void> {
    const reason = window.prompt("请输入取消原因", "");
    if (reason === null || !reason.trim()) {
      return;
    }
    await runAction(`/api/appointments/${appointmentId}/cancel`, { cancelReason: reason.trim() });
  }

  async function handleComplete(): Promise<void> {
    await runAction(`/api/appointments/${appointmentId}/complete`);
  }

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/35" onClick={onClose} />
      <aside className="absolute right-0 top-0 h-full w-full max-w-xl transform border-l border-primary/20 bg-white shadow-2xl transition duration-300">
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b border-accent/80 px-5 py-4">
            <h3 className="text-lg font-semibold text-gray-800">预约详情</h3>
            <button type="button" className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-accent/60" onClick={onClose}>
              关闭
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {loading ? <p className="text-sm text-gray-500">正在加载详情...</p> : null}
            {errorMessage ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">{errorMessage}</div>
            ) : null}

            {!loading && detail ? (
              <>
                <section className="rounded-xl border border-accent/80 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-sm font-semibold text-gray-800">预约信息</p>
                    <StatusBadge status={detail.status} type="appointment" />
                  </div>
                  <div className="space-y-1 text-sm text-gray-600">
                    <p>预约编号：{detail.id}</p>
                    <p>时间：{formatDateTime(detail.appointmentTime)}</p>
                    <p>时长：{detail.duration} 分钟</p>
                    <p>咨询室：{detail.room?.name ?? "未分配"}</p>
                    <p>创建时间：{formatDateTime(detail.createdAt)}</p>
                  </div>
                </section>

                <section className="rounded-xl border border-accent/80 p-3 text-sm text-gray-600">
                  <p className="mb-2 font-semibold text-gray-800">人员信息</p>
                  <p>来访者：{detail.visitor.name}</p>
                  <p>咨询师：{detail.counselor.user.name}</p>
                  <p>职称：{detail.counselor.title}</p>
                  <p>专长：{detail.counselor.specialty}</p>
                </section>

                <section className="rounded-xl border border-accent/80 p-3 text-sm text-gray-600">
                  <p className="mb-2 font-semibold text-gray-800">备注信息</p>
                  <p>来访备注：{detail.notes || "无"}</p>
                  <p>取消原因：{detail.cancelReason || "无"}</p>
                </section>

                <section className="rounded-xl border border-accent/80 p-3 text-sm text-gray-600">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="font-semibold text-gray-800">关联账单</p>
                    {detail.bill ? <StatusBadge status={detail.bill.status} type="bill" /> : null}
                  </div>
                  {detail.bill ? (
                    <div className="space-y-1">
                      <p>账单编号：{detail.bill.id}</p>
                      <p>金额：{formatAmount(detail.bill.amount)}</p>
                      <p>支付方式：{detail.bill.paymentMethod || "未支付"}</p>
                      <p>支付时间：{detail.bill.paidAt ? formatDateTime(detail.bill.paidAt) : "未支付"}</p>
                      <p>账单备注：{detail.bill.notes || "无"}</p>
                    </div>
                  ) : (
                    <p>暂无账单信息</p>
                  )}
                </section>
              </>
            ) : null}
          </div>

          <div className="flex gap-2 border-t border-accent/80 px-5 py-4">
            {canConfirm ? (
              <button
                type="button"
                disabled={submitting}
                className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:opacity-50"
                onClick={handleConfirm}
              >
                确认预约
              </button>
            ) : null}
            {canComplete ? (
              <button
                type="button"
                disabled={submitting}
                className="rounded-xl bg-emerald-500 px-4 py-2 text-sm text-white disabled:opacity-50"
                onClick={handleComplete}
              >
                完成预约
              </button>
            ) : null}
            {canCancel ? (
              <button
                type="button"
                disabled={submitting}
                className="rounded-xl border border-rose-300 px-4 py-2 text-sm text-rose-600 disabled:opacity-50"
                onClick={handleCancel}
              >
                取消预约
              </button>
            ) : null}
          </div>
        </div>
      </aside>
    </div>
  );
}
