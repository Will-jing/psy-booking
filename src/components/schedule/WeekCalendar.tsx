"use client";

export interface WeekScheduleItem {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: "AVAILABLE" | "BOOKED" | "BLOCKED";
}

export interface WeekSlotClickPayload {
  date: string;
  startTime: string;
  endTime: string;
  schedule?: WeekScheduleItem;
}

interface WeekCalendarProps {
  schedules: WeekScheduleItem[];
  weekStart: Date;
  onSlotClick: (slot: WeekSlotClickPayload) => void;
}

const DAY_LABELS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const SLOT_HOURS = [9, 10, 11, 12, 13, 14, 15, 16];

function addUtcDays(date: Date, days: number): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
}

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function extractTime(value: string): string {
  if (value.includes("T") && value.length >= 16) {
    return value.slice(11, 16);
  }
  return value.slice(0, 5);
}

function toSlotTime(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function cellClass(status?: WeekScheduleItem["status"]): string {
  if (status === "AVAILABLE") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100";
  }
  if (status === "BOOKED") {
    return "cursor-not-allowed border-amber-200 bg-amber-100 text-amber-700";
  }
  if (status === "BLOCKED") {
    return "border-gray-300 bg-gray-200 text-gray-600 hover:bg-gray-300";
  }
  return "border-accent/90 bg-white text-gray-600 hover:bg-accent/60";
}

function statusLabel(status?: WeekScheduleItem["status"]): string {
  if (status === "AVAILABLE") {
    return "可预约";
  }
  if (status === "BOOKED") {
    return "已占用";
  }
  if (status === "BLOCKED") {
    return "封锁";
  }
  return "空闲";
}

export function WeekCalendar({ schedules, weekStart, onSlotClick }: WeekCalendarProps) {
  const scheduleMap = new Map<string, WeekScheduleItem>();
  for (const schedule of schedules) {
    const key = `${schedule.date.slice(0, 10)}-${extractTime(schedule.startTime)}`;
    scheduleMap.set(key, schedule);
  }

  const dayDates = DAY_LABELS.map((_, index) => addUtcDays(weekStart, index));

  return (
    <div className="rounded-2xl border border-primary/20 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <div className="min-w-[840px] p-4">
          <div className="grid grid-cols-8 gap-2">
            <div className="rounded-lg bg-accent/60 px-2 py-2 text-center text-xs font-semibold text-gray-500">时间</div>
            {dayDates.map((date, index) => (
              <div key={DAY_LABELS[index]} className="rounded-lg bg-accent/60 px-2 py-2 text-center text-xs font-semibold text-gray-600">
                <p>{DAY_LABELS[index]}</p>
                <p className="mt-0.5 text-[11px] text-gray-500">{toDateKey(date).slice(5)}</p>
              </div>
            ))}

            {SLOT_HOURS.map((hour) => {
              const startTime = toSlotTime(hour);
              const endTime = toSlotTime(hour + 1);
              return (
                <div key={startTime} className="contents">
                  <div className="flex items-center justify-center rounded-lg border border-accent/90 bg-accent/30 px-2 py-3 text-xs text-gray-600">
                    {startTime}
                  </div>
                  {dayDates.map((date) => {
                    const dateKey = toDateKey(date);
                    const schedule = scheduleMap.get(`${dateKey}-${startTime}`);
                    return (
                      <button
                        key={`${dateKey}-${startTime}`}
                        type="button"
                        className={`rounded-lg border px-2 py-2 text-xs transition ${cellClass(schedule?.status)}`}
                        onClick={() => onSlotClick({ date: dateKey, startTime, endTime, schedule })}
                      >
                        <span className="font-medium">{statusLabel(schedule?.status)}</span>
                        <span className="mt-1 block text-[10px] opacity-75">{`${startTime}-${endTime}`}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
