"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ApiClientError, get, post } from "@/lib/api-client";
import { useVisitorAuth } from "@/app/(visitor)/layout";

interface CounselorDetail {
  id: string;
  title: string;
  specialty: string;
  bio: string;
  pricePerSession: number;
  user: {
    id: string;
    name: string;
    avatar?: string | null;
  };
}

interface ScheduleItem {
  id: string;
  counselorId: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
}

interface AppointmentResult {
  id: string;
}

interface DateOption {
  key: string;
  label: string;
  weekday: string;
}

function buildDateOptions(): DateOption[] {
  const weekNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const result: DateOption[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const key = date.toISOString().slice(0, 10);
    const month = date.getMonth() + 1;
    const day = date.getDate();
    result.push({
      key,
      label: offset === 0 ? "今天" : `${month}/${day}`,
      weekday: weekNames[date.getDay()],
    });
  }

  return result;
}

function toYuan(amount: number): string {
  return `¥${(amount / 100).toFixed(0)}/次`;
}

function splitSpecialties(value: string): string[] {
  return value
    .split(/[、，,]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 6);
}

export default function CounselorDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, loginDemo } = useVisitorAuth();
  const dateOptions = useMemo(() => buildDateOptions(), []);
  const defaultDate = dateOptions[0]?.key ?? "";

  const [counselor, setCounselor] = useState<CounselorDetail | null>(null);
  const [selectedDate, setSelectedDate] = useState(defaultDate);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState("");
  const [loadingCounselor, setLoadingCounselor] = useState(true);
  const [loadingSchedules, setLoadingSchedules] = useState(false);
  const [booking, setBooking] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [showDemoLoginModal, setShowDemoLoginModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const counselorId = params.id;

  useEffect(() => {
    let cancelled = false;

    async function loadCounselor() {
      setLoadingCounselor(true);
      setErrorMessage("");
      try {
        const result = await get<CounselorDetail>(`/api/counselors/${counselorId}`);
        if (!cancelled) {
          setCounselor(result.data);
        }
      } catch (error) {
        if (!cancelled) {
          if (error instanceof ApiClientError) {
            setErrorMessage(error.message);
          } else {
            setErrorMessage("获取咨询师详情失败，请稍后重试");
          }
        }
      } finally {
        if (!cancelled) {
          setLoadingCounselor(false);
        }
      }
    }

    if (counselorId) {
      void loadCounselor();
    }

    return () => {
      cancelled = true;
    };
  }, [counselorId]);

  useEffect(() => {
    let cancelled = false;

    async function loadSchedules() {
      if (!selectedDate || !counselorId) {
        return;
      }

      setLoadingSchedules(true);
      setSelectedScheduleId("");
      try {
        const search = new URLSearchParams({
          counselorId,
          startDate: selectedDate,
          endDate: selectedDate,
        });
        const result = await get<ScheduleItem[]>(`/api/schedules?${search.toString()}`);
        const available = (result.data ?? []).filter((slot) => slot.status === "AVAILABLE");
        if (!cancelled) {
          setSchedules(available);
        }
      } catch (error) {
        if (!cancelled) {
          if (error instanceof ApiClientError) {
            setErrorMessage(error.message);
          } else {
            setErrorMessage("获取可预约时段失败，请稍后重试");
          }
          setSchedules([]);
        }
      } finally {
        if (!cancelled) {
          setLoadingSchedules(false);
        }
      }
    }

    void loadSchedules();
    return () => {
      cancelled = true;
    };
  }, [selectedDate, counselorId]);

  const selectedSchedule = schedules.find((slot) => slot.id === selectedScheduleId);

  const submitBooking = async () => {
    if (!selectedScheduleId || !counselorId) {
      return;
    }

    setBooking(true);
    setErrorMessage("");
    try {
      const result = await post<AppointmentResult>("/api/appointments", {
        counselorId,
        scheduleId: selectedScheduleId,
      });
      router.push(`/my-appointments?focus=${result.data.id}`);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("预约失败，请稍后重试");
      }
    } finally {
      setBooking(false);
    }
  };

  const handleBookClick = () => {
    if (!selectedScheduleId) {
      return;
    }

    if (!user) {
      setShowDemoLoginModal(true);
      return;
    }

    void submitBooking();
  };

  const handleDemoLoginAndBook = async () => {
    setLoginSubmitting(true);
    setErrorMessage("");
    try {
      await loginDemo();
      setShowDemoLoginModal(false);
      await submitBooking();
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

  return (
    <div className="space-y-4 pb-2">
      <Link href="/" className="inline-flex items-center text-sm text-primary hover:text-primary-light">
        ← 返回咨询师列表
      </Link>

      {loadingCounselor ? (
        <div className="rounded-3xl border border-primary/15 bg-white p-4 text-sm text-gray-500">
          正在加载咨询师详情...
        </div>
      ) : null}

      {!loadingCounselor && !counselor ? (
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">
          {errorMessage || "咨询师不存在"}
        </div>
      ) : null}

      {counselor ? (
        <>
          <section className="rounded-3xl border border-primary/15 bg-white p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary/15 text-lg font-semibold text-secondary">
                {counselor.user.name.slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-semibold text-gray-800">{counselor.user.name}</h1>
                <p className="text-sm text-gray-500">{counselor.title}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {splitSpecialties(counselor.specialty).map((tag) => (
                    <span key={tag} className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3 rounded-2xl bg-accent/60 p-3 text-sm text-gray-600">{counselor.bio}</div>
            <p className="mt-3 text-sm font-medium text-gray-700">
              咨询费用：
              <span className="ml-1 text-base font-semibold text-primary">
                {toYuan(counselor.pricePerSession)}
              </span>
            </p>
          </section>

          <section className="space-y-3 rounded-3xl border border-primary/15 bg-white p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-800">可预约时段</h2>
              <span className="text-xs text-gray-500">未来 7 天</span>
            </div>

            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {dateOptions.map((item) => {
                const active = item.key === selectedDate;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setSelectedDate(item.key)}
                    className={`flex min-w-[72px] flex-col items-center rounded-2xl border px-3 py-2 text-xs transition ${
                      active
                        ? "border-primary bg-primary text-white shadow-sm"
                        : "border-primary/20 bg-white text-gray-600 hover:bg-accent/40"
                    }`}
                  >
                    <span className="font-semibold">{item.label}</span>
                    <span className={active ? "text-white/80" : "text-gray-400"}>{item.weekday}</span>
                  </button>
                );
              })}
            </div>

            {loadingSchedules ? (
              <div className="rounded-2xl bg-accent/40 px-3 py-2 text-sm text-gray-500">加载时段中...</div>
            ) : null}

            {!loadingSchedules && schedules.length === 0 ? (
              <div className="rounded-2xl bg-accent/40 px-3 py-2 text-sm text-gray-500">
                当天暂无可预约时段，请切换其他日期。
              </div>
            ) : null}

            {!loadingSchedules && schedules.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {schedules.map((slot) => {
                  const active = slot.id === selectedScheduleId;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setSelectedScheduleId(slot.id)}
                      className={`rounded-xl border px-2 py-2 text-xs font-medium transition ${
                        active
                          ? "border-primary bg-primary text-white"
                          : "border-primary/20 bg-white text-gray-700 hover:bg-accent/50"
                      }`}
                    >
                      {slot.startTime}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>

          {errorMessage ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">
              {errorMessage}
            </div>
          ) : null}

          <div className="sticky bottom-20">
            <button
              type="button"
              onClick={handleBookClick}
              disabled={!selectedSchedule || booking}
              className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-60"
            >
              {booking
                ? "预约中..."
                : selectedSchedule
                  ? `立即预约 ${selectedSchedule.startTime}-${selectedSchedule.endTime}`
                  : "请选择预约时段"}
            </button>
          </div>
        </>
      ) : null}

      {showDemoLoginModal ? (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/35 p-4">
          <div className="w-full max-w-[460px] rounded-3xl bg-white p-5 shadow-2xl">
            <p className="text-sm font-semibold text-gray-800">体验模式登录</p>
            <p className="mt-2 text-sm text-gray-600">
              为便于演示预约流程，系统会使用预置来访者账号
              <span className="mx-1 rounded bg-accent px-1 py-0.5 text-gray-700">陈小雨</span>
              完成登录。
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={handleDemoLoginAndBook}
                disabled={loginSubmitting || booking}
                className="flex-1 rounded-2xl bg-primary px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loginSubmitting ? "登录中..." : "一键体验并预约"}
              </button>
              <button
                type="button"
                onClick={() => setShowDemoLoginModal(false)}
                className="rounded-2xl border border-primary/20 px-3 py-2.5 text-sm text-gray-600"
              >
                稍后再说
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
