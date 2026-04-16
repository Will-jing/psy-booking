"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiClientError } from "@/lib/api-client";
import { useVisitorAuth } from "@/app/(visitor)/layout";

export default function ProfilePage() {
  const { user, loading, loginDemo, logout } = useVisitorAuth();
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleLogin = async () => {
    setSubmitting(true);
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
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setSubmitting(true);
    setErrorMessage("");
    try {
      await logout();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("退出登录失败，请稍后重试");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 pb-2">
      <section className="rounded-3xl border border-primary/15 bg-white p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-secondary/15 text-lg font-semibold text-secondary">
            {user?.name?.slice(0, 1) || "访"}
          </div>
          <div>
            {loading ? (
              <p className="text-sm text-gray-500">加载中...</p>
            ) : user ? (
              <>
                <p className="text-lg font-semibold text-gray-800">{user.name}</p>
                <p className="text-sm text-gray-500">欢迎回来，愿你今天也被温柔对待</p>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold text-gray-800">点击登录</p>
                <p className="text-sm text-gray-500">登录后可查看预约记录与状态变更</p>
              </>
            )}
          </div>
        </div>
        {!user ? (
          <button
            type="button"
            onClick={handleLogin}
            disabled={submitting}
            className="mt-4 rounded-2xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "登录中..." : "一键体验登录"}
          </button>
        ) : null}
      </section>

      <section className="space-y-2 rounded-3xl border border-primary/15 bg-white p-4">
        <Link
          href="/my-appointments"
          className="flex items-center justify-between rounded-2xl bg-accent/55 px-4 py-3 text-sm text-gray-700 transition hover:bg-accent"
        >
          <span>📅 我的预约</span>
          <span>›</span>
        </Link>
        <button
          type="button"
          className="flex w-full items-center justify-between rounded-2xl bg-accent/55 px-4 py-3 text-sm text-gray-700 transition hover:bg-accent"
        >
          <span>☎ 客服电话</span>
          <span className="font-semibold text-primary">400-123-4567</span>
        </button>
        <div className="rounded-2xl bg-accent/55 px-4 py-3 text-sm text-gray-700">
          <p className="font-medium">关于我们</p>
          <p className="mt-1 text-xs text-gray-500">心悦咨询致力于提供温暖、专业、可信赖的心理支持服务。</p>
        </div>
      </section>

      {errorMessage ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-600">
          {errorMessage}
        </div>
      ) : null}

      {user ? (
        <button
          type="button"
          onClick={handleLogout}
          disabled={submitting}
          className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "退出中..." : "退出登录"}
        </button>
      ) : null}
    </div>
  );
}
