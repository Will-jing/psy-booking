"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, get, post } from "@/lib/api-client";

interface LoginResponse {
  user: {
    id: string;
    name: string;
    role: string;
    email?: string | null;
  };
}

interface AuthMeResponse {
  user: {
    id: string;
  };
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function checkAuth(): Promise<void> {
      try {
        await get<AuthMeResponse>("/api/auth/me");
        if (!cancelled) {
          router.replace("/dashboard");
        }
      } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
          return;
        }
        console.error("Check auth from login page failed:", error);
      }
    }

    checkAuth();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setSubmitting(true);

    try {
      const result = await post<LoginResponse>("/api/auth/login", {
        email: email.trim(),
        password,
      });

      if (!result.data.user?.id) {
        throw new ApiClientError("登录响应缺少用户信息", 500, "INVALID_LOGIN_RESPONSE");
      }
      router.replace("/dashboard");
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("登录失败，请稍后重试");
        console.error("Login failed:", error);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-3xl border border-primary/20 bg-white p-8 shadow-lg">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/15 text-2xl text-primary">
            🧠
          </div>
          <h1 className="text-2xl font-bold text-gray-800">心悦咨询管理系统</h1>
          <p className="mt-2 text-sm text-gray-500">欢迎登录后台管理平台</p>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-sm font-medium text-gray-600">
              邮箱
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="请输入邮箱"
              required
              className="w-full rounded-xl border border-primary/20 bg-white px-4 py-2.5 text-sm text-gray-800 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password" className="text-sm font-medium text-gray-600">
              密码
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="请输入密码"
              required
              className="w-full rounded-xl border border-primary/20 bg-white px-4 py-2.5 text-sm text-gray-800 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
          </div>

          {errorMessage ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">
              {errorMessage}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "登录中..." : "登录"}
          </button>
        </form>
      </div>
    </div>
  );
}
