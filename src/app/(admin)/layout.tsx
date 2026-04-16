"use client";

import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/layout/Header";
import { Sidebar } from "@/components/layout/Sidebar";
import { ApiClientError, get, post } from "@/lib/api-client";

interface CurrentUser {
  id: string;
  name: string;
  role: string;
  email?: string | null;
  avatar?: string | null;
}

interface AuthMeResponse {
  user: CurrentUser;
}

const CurrentUserContext = createContext<CurrentUser | null>(null);

export function useCurrentUser(): CurrentUser | null {
  return useContext(CurrentUserContext);
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function checkAuth(): Promise<void> {
      try {
        const result = await get<AuthMeResponse>("/api/auth/me");
        if (!cancelled) {
          setCurrentUser(result.data.user);
          setLoading(false);
        }
      } catch (error) {
        console.error("Auth check failed:", error);
        if (!cancelled) {
          setCurrentUser(null);
          setLoading(false);
          if (!(error instanceof ApiClientError && error.status === 401)) {
            void post("/api/auth/logout").catch((logoutError) => {
              console.error("Clear auth cookie failed:", logoutError);
            });
          }
          router.replace("/login");
        }
      }
    }

    checkAuth();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const handleLogout = async () => {
    try {
      await post("/api/auth/logout");
    } catch (error) {
      console.error("Logout request failed:", error);
    }
    setCurrentUser(null);
    router.replace("/login");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="rounded-2xl border border-primary/20 bg-white px-6 py-4 text-sm text-gray-600 shadow-sm">
          正在验证登录状态...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return null;
  }

  return (
    <CurrentUserContext.Provider value={currentUser}>
      <div className="flex min-h-screen bg-background">
        <Sidebar user={currentUser} onLogout={handleLogout} />
        <div className="flex min-h-screen flex-1 flex-col">
          <Header user={currentUser} />
          <main className="flex-1 p-6">{children}</main>
        </div>
      </div>
    </CurrentUserContext.Provider>
  );
}
