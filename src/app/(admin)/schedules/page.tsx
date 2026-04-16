"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiClientError, get, post, put } from "@/lib/api-client";
import { WeekCalendar, type WeekScheduleItem, type WeekSlotClickPayload } from "@/components/schedule/WeekCalendar";

interface CounselorOption {
  id: string;
  status: string;
  user: { name: string };
}

interface BatchCreateResponse {
  createdCount: number;
  skippedCount: number;
}

function getMondayUtc(date: Date): Date {
  const day = date.getUTCDay();
  const delta = day === 0 ? -6 : 1 - day;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + delta));
}

function shiftUtcDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
}

function formatDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatWeekRange(start: Date): string {
  const end = shiftUtcDays(start, 6);
  return `${formatDateKey(start)} ~ ${formatDateKey(end)}`;
}

function parseDayOfWeek(dateKey: string): number {
  const normalized = dateKey.includes("T") ? dateKey.slice(0, 10) : dateKey;
  return new Date(`${normalized}T00:00:00.000Z`).getUTCDay();
}

function extractTime(value: string): string {
  if (value.includes("T") && value.length >= 16) {
    return value.slice(11, 16);
  }
  return value.slice(0, 5);
}

export default function SchedulesPage() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayUtc(new Date()));
  const [counselors, setCounselors] = useState<CounselorOption[]>([]);
  const [counselorId, setCounselorId] = useState("");
  const [schedules, setSchedules] = useState<WeekScheduleItem[]>([]);

  const weekText = useMemo(() => formatWeekRange(weekStart), [weekStart]);

  const loadCounselors = useCallback(async () => {
    try {
      const result = await get<CounselorOption[]>("/api/counselors?page=1&pageSize=100&status=ACTIVE");
      setCounselors(result.data);
      if (!counselorId && result.data[0]) {
        setCounselorId(result.data[0].id);
      }
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载咨询师列表失败，请稍后重试");
        console.error("Load counselors for schedule failed:", error);
      }
    }
  }, [counselorId]);

  const loadSchedules = useCallback(async () => {
    if (!counselorId) {
      setSchedules([]);
      return;
    }
    setLoading(true);
    setErrorMessage("");
    try {
      const startDate = formatDateKey(weekStart);
      const endDate = formatDateKey(shiftUtcDays(weekStart, 6));
      const result = await get<WeekScheduleItem[]>(
        `/api/schedules?counselorId=${counselorId}&startDate=${startDate}&endDate=${endDate}`,
      );
      setSchedules(result.data);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载排班失败，请稍后重试");
        console.error("Load schedules failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, [counselorId, weekStart]);

  useEffect(() => {
    loadCounselors();
  }, [loadCounselors]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  async function handleSlotClick(slot: WeekSlotClickPayload): Promise<void> {
    if (!counselorId) {
      setErrorMessage("请先选择咨询师");
      return;
    }

    setSuccessMessage("");
    setErrorMessage("");
    try {
      if (!slot.schedule) {
        await post("/api/schedules", {
          counselorId,
          date: slot.date,
          startTime: slot.startTime,
          endTime: slot.endTime,
        });
        setSuccessMessage(`已新增 ${slot.date} ${slot.startTime}-${slot.endTime} 排班`);
      } else if (slot.schedule.status === "BOOKED") {
        setErrorMessage("已占用时段无法修改");
        return;
      } else {
        await put(`/api/schedules/${slot.schedule.id}`, {
          status: slot.schedule.status === "AVAILABLE" ? "BLOCKED" : "AVAILABLE",
        });
        setSuccessMessage(`已更新 ${slot.date} ${slot.startTime} 状态`);
      }
      await loadSchedules();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("排班操作失败，请稍后重试");
        console.error("Schedule slot action failed:", error);
      }
    }
  }

  async function handleBatchCreate(): Promise<void> {
    if (!counselorId) {
      setErrorMessage("请先选择咨询师");
      return;
    }

    const template = Array.from(
      new Map(
        schedules.map((item) => [
          `${parseDayOfWeek(item.date)}-${extractTime(item.startTime)}-${extractTime(item.endTime)}`,
          {
            dayOfWeek: parseDayOfWeek(item.date),
            startTime: extractTime(item.startTime),
            endTime: extractTime(item.endTime),
          },
        ]),
      ).values(),
    );

    if (template.length === 0) {
      setErrorMessage("当前周没有可复用时段，请先点击空格子创建排班");
      return;
    }

    const weeksInput = window.prompt("按当前周模板批量创建未来几周？", "4");
    if (weeksInput === null) {
      return;
    }

    const weeks = Number(weeksInput);
    if (!Number.isInteger(weeks) || weeks <= 0) {
      setErrorMessage("请输入有效周数");
      return;
    }

    setLoading(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      let totalCreated = 0;
      let totalSkipped = 0;
      for (let offset = 1; offset <= weeks; offset += 1) {
        const startDate = formatDateKey(shiftUtcDays(weekStart, offset * 7));
        const endDate = formatDateKey(shiftUtcDays(weekStart, offset * 7 + 6));
        const result = await post<BatchCreateResponse>("/api/schedules/batch", {
          counselorId,
          startDate,
          endDate,
          weeklySlots: template,
        });
        totalCreated += result.data.createdCount;
        totalSkipped += result.data.skippedCount;
      }
      setSuccessMessage(`批量创建完成：新增 ${totalCreated} 个，跳过 ${totalSkipped} 个`);
      await loadSchedules();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("批量创建失败，请稍后重试");
        console.error("Batch create schedules failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-gray-800">排班管理</h2>
        <p className="text-sm text-gray-500">点击空白格创建排班，点击可预约/封锁格切换状态</p>
      </div>

      <section className="rounded-2xl border border-primary/20 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={counselorId}
              className="rounded-xl border border-primary/20 px-3 py-2 text-sm text-gray-700"
              onChange={(event) => setCounselorId(event.target.value)}
            >
              <option value="">请选择咨询师</option>
              {counselors.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.user.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="rounded-xl border border-primary/25 px-3 py-2 text-sm text-primary hover:bg-primary hover:text-white"
              onClick={() => setWeekStart((prev) => shiftUtcDays(prev, -7))}
            >
              上一周
            </button>
            <button
              type="button"
              className="rounded-xl border border-primary/25 px-3 py-2 text-sm text-primary hover:bg-primary hover:text-white"
              onClick={() => setWeekStart(getMondayUtc(new Date()))}
            >
              本周
            </button>
            <button
              type="button"
              className="rounded-xl border border-primary/25 px-3 py-2 text-sm text-primary hover:bg-primary hover:text-white"
              onClick={() => setWeekStart((prev) => shiftUtcDays(prev, 7))}
            >
              下一周
            </button>
          </div>

          <button
            type="button"
            className="rounded-xl bg-primary px-4 py-2 text-sm text-white transition hover:opacity-90"
            onClick={handleBatchCreate}
          >
            按周模板批量创建
          </button>
        </div>
        <p className="mt-3 text-sm text-gray-500">当前周：{weekText}</p>
      </section>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{errorMessage}</div>
      ) : null}
      {successMessage ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{successMessage}</div>
      ) : null}

      <div className="flex flex-wrap gap-3 text-xs text-gray-600">
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1">绿色：可预约</span>
        <span className="rounded-full border border-amber-200 bg-amber-100 px-2.5 py-1">橙色：已占用</span>
        <span className="rounded-full border border-gray-300 bg-gray-200 px-2.5 py-1">灰色：已封锁</span>
      </div>

      {loading && !schedules.length ? <p className="text-sm text-gray-500">正在加载排班...</p> : null}
      <WeekCalendar schedules={schedules} weekStart={weekStart} onSlotClick={handleSlotClick} />
    </div>
  );
}
