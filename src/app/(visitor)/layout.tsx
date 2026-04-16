"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ApiClientError, get, post } from "@/lib/api-client";

interface CurrentUser {
  id: string;
  name: string;
  role: string;
  avatar?: string | null;
}

interface AuthMeResponse {
  user: CurrentUser;
}

interface VisitorAuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  refreshing: boolean;
  refreshAuth: () => Promise<void>;
  loginDemo: () => Promise<void>;
  logout: () => Promise<void>;
}

const VisitorAuthContext = createContext<VisitorAuthContextValue | null>(null);

const TAB_ITEMS = [
  { href: "/", label: "首页", icon: "🏠" },
  { href: "/my-appointments", label: "我的预约", icon: "📅" },
  { href: "/profile", label: "个人中心", icon: "👤" },
];

function isTabActive(pathname: string, href: string): boolean {
  if (href === "/") {
    return pathname === "/" || pathname.startsWith("/counselor/");
  }
  return pathname.startsWith(href);
}

export function useVisitorAuth(): VisitorAuthContextValue {
  const context = useContext(VisitorAuthContext);
  if (!context) {
    throw new Error("useVisitorAuth must be used within visitor layout");
  }
  return context;
}

export default function VisitorLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const refreshAuth = async () => {
    setRefreshing(true);
    try {
      const result = await get<AuthMeResponse>("/api/auth/me");
      setUser(result.data.user);
    } catch (error) {
      if (!(error instanceof ApiClientError && error.status === 401)) {
        console.error("Visitor auth check failed:", error);
      }
      setUser(null);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshAuth();
  }, []);

  const loginDemo = async () => {
    await post("/api/auth/demo-visitor");
    await refreshAuth();
  };

  const logout = async () => {
    try {
      await post("/api/auth/logout");
    } catch (error) {
      console.error("Visitor logout request failed:", error);
    } finally {
      setUser(null);
      router.replace("/");
    }
  };

  const contextValue = useMemo(
    () => ({
      user,
      loading,
      refreshing,
      refreshAuth,
      loginDemo,
      logout,
    }),
    [user, loading, refreshing],
  );

  const initials = user?.name?.slice(0, 1) || "访";

  return (
    <VisitorAuthContext.Provider value={contextValue}>
      <div className="min-h-screen bg-gradient-to-b from-accent/70 via-background to-background px-3 py-4 sm:py-6">
        <div className="mx-auto flex min-h-[calc(100vh-2rem)] w-full max-w-[480px] overflow-hidden rounded-[32px] border border-primary/20 bg-background shadow-[0_24px_48px_rgba(255,140,105,0.2)]">
          <div className="flex min-h-full w-full flex-col">
            <header className="sticky top-0 z-20 border-b border-primary/15 bg-background/95 px-4 py-3 backdrop-blur">
              <div className="flex items-center justify-between">
                <Link href="/" className="flex items-center gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/15 text-xl text-primary">
                    ❤
                  </div>
                  <div>
                    <p className="text-base font-semibold text-gray-800">心悦咨询</p>
                    <p className="text-xs text-gray-500">温暖陪伴每一次对话</p>
                  </div>
                </Link>
                {loading ? (
                  <span className="text-xs text-gray-500">验证登录中...</span>
                ) : user ? (
                  <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 shadow-sm ring-1 ring-primary/15">
                    <div className="flex h-7 w-7 items-center justify-center rounded-full bg-secondary/15 text-xs font-semibold text-secondary">
                      {initials}
                    </div>
                    <span className="max-w-[96px] truncate text-xs text-gray-700">{user.name}</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void loginDemo()}
                    disabled={refreshing}
                    className="rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {refreshing ? "登录中..." : "体验登录"}
                  </button>
                )}
              </div>
            </header>

            <main className="flex-1 overflow-y-auto px-4 pb-24 pt-4">{children}</main>

            <nav className="sticky bottom-0 z-20 border-t border-primary/10 bg-background/95 px-2 py-2 backdrop-blur">
              <ul className="grid grid-cols-3 gap-1">
                {TAB_ITEMS.map((item) => {
                  const active = isTabActive(pathname, item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex flex-col items-center justify-center rounded-2xl px-2 py-1.5 text-xs transition ${
                          active
                            ? "bg-primary/15 font-semibold text-primary"
                            : "text-gray-500 hover:bg-accent/50"
                        }`}
                      >
                        <span className="text-base">{item.icon}</span>
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>
      </div>
    </VisitorAuthContext.Provider>
  );
}
