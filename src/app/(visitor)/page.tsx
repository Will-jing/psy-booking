"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiClientError, get } from "@/lib/api-client";
import { useVisitorAuth } from "@/app/(visitor)/layout";

interface CounselorItem {
  id: string;
  title: string;
  specialty: string;
  bio: string;
  pricePerSession: number;
  status: string;
  user: {
    id: string;
    name: string;
    avatar?: string | null;
  };
}

function toYuan(amount: number): string {
  return `¥${(amount / 100).toFixed(0)}/次`;
}

function splitSpecialties(value: string): string[] {
  return value
    .split(/[、，,]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 4);
}

export default function VisitorHomePage() {
  const { user } = useVisitorAuth();
  const [searchKeyword, setSearchKeyword] = useState("");
  const [keyword, setKeyword] = useState("");
  const [counselors, setCounselors] = useState<CounselorItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(searchKeyword.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchKeyword]);

  useEffect(() => {
    let cancelled = false;

    async function loadCounselors() {
      setLoading(true);
      setErrorMessage("");
      try {
        const query = keyword ? `?keyword=${encodeURIComponent(keyword)}` : "";
        const result = await get<CounselorItem[]>(`/api/counselors${query}`);
        if (!cancelled) {
          setCounselors(result.data ?? []);
        }
      } catch (error) {
        if (!cancelled) {
          if (error instanceof ApiClientError) {
            setErrorMessage(error.message);
          } else {
            setErrorMessage("加载咨询师失败，请稍后重试");
          }
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadCounselors();
    return () => {
      cancelled = true;
    };
  }, [keyword]);

  const welcomeText = useMemo(() => {
    if (user?.name) {
      return `${user.name}，欢迎回来`;
    }
    return "欢迎来到心悦咨询";
  }, [user?.name]);

  return (
    <div className="space-y-4">
      <section className="rounded-3xl bg-gradient-to-r from-primary/15 to-secondary/15 p-4">
        <p className="text-sm text-gray-500">在线预约心理咨询</p>
        <h1 className="mt-1 text-xl font-semibold text-gray-800">{welcomeText}</h1>
        <p className="mt-1 text-sm text-gray-600">选择适合你的咨询师，开启一次温柔对话。</p>
        <div className="mt-4">
          <input
            value={searchKeyword}
            onChange={(event) => setSearchKeyword(event.target.value)}
            placeholder="搜索咨询师姓名或专长"
            className="w-full rounded-2xl border border-primary/20 bg-white px-4 py-2.5 text-sm text-gray-700 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
        </div>
      </section>

      <section className="space-y-3 pb-2">
        {loading ? (
          <div className="rounded-2xl border border-primary/15 bg-white p-4 text-sm text-gray-500">
            正在加载咨询师列表...
          </div>
        ) : null}

        {!loading && errorMessage ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">
            {errorMessage}
          </div>
        ) : null}

        {!loading && !errorMessage && counselors.length === 0 ? (
          <div className="rounded-2xl border border-primary/15 bg-white p-4 text-sm text-gray-500">
            暂无匹配的咨询师，试试换个关键词。
          </div>
        ) : null}

        {!loading &&
          !errorMessage &&
          counselors.map((counselor) => (
            <Link
              key={counselor.id}
              href={`/counselor/${counselor.id}`}
              className="block rounded-3xl border border-primary/15 bg-white p-4 transition hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-secondary/15 text-sm font-semibold text-secondary">
                  {counselor.user.name.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="truncate text-base font-semibold text-gray-800">
                      {counselor.user.name}
                    </h2>
                    <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-gray-600">
                      {toYuan(counselor.pricePerSession)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm text-gray-500">{counselor.title}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {splitSpecialties(counselor.specialty).map((tag) => (
                      <span
                        key={`${counselor.id}-${tag}`}
                        className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </Link>
          ))}
      </section>
    </div>
  );
}
