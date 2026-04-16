"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

interface SidebarUser {
  name: string;
  role: string;
  avatar?: string | null;
}

interface SidebarProps {
  user: SidebarUser;
  onLogout: () => void;
}

const navItems = [
  { label: "Dashboard", href: "/dashboard", icon: "📊" },
  { label: "咨询师管理", href: "/counselors", icon: "🧑‍⚕️" },
  { label: "排班管理", href: "/schedules", icon: "🗓️" },
  { label: "预约管理", href: "/appointments", icon: "📋" },
  { label: "咨询室管理", href: "/rooms", icon: "🏠" },
  { label: "账单管理", href: "/bills", icon: "💳" },
  { label: "话术库", href: "/scripts", icon: "💬" },
];

const roleMap: Record<string, string> = {
  ADMIN: "管理员",
  COUNSELOR: "咨询师",
  VISITOR: "来访者",
};

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || "U";
}

export function Sidebar({ user, onLogout }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="flex h-screen w-72 flex-col border-r border-primary/20 bg-accent/80 p-5">
      <div className="mb-8 space-y-1 px-2">
        <p className="text-2xl">🧠</p>
        <h1 className="text-xl font-bold text-gray-800">心悦咨询</h1>
        <p className="text-sm text-gray-500">管理后台</p>
      </div>

      <nav className="flex-1 space-y-2">
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition ${
                isActive
                  ? "bg-primary text-white shadow-sm"
                  : "text-gray-700 hover:bg-white/80 hover:text-primary"
              }`}
            >
              <span>{item.icon}</span>
              <span className="font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-6 rounded-2xl border border-primary/20 bg-white/80 p-4">
        <div className="flex items-center gap-3">
          {user.avatar ? (
            <img src={user.avatar} alt={user.name} className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/15 text-primary">
              {getInitial(user.name)}
            </div>
          )}
          <div>
            <p className="text-sm font-semibold text-gray-800">{user.name}</p>
            <p className="text-xs text-gray-500">{roleMap[user.role] ?? user.role}</p>
          </div>
        </div>
        <button
          type="button"
          className="mt-4 w-full rounded-xl border border-primary/30 bg-white px-3 py-2 text-sm font-medium text-primary transition hover:bg-primary hover:text-white"
          onClick={onLogout}
        >
          退出登录
        </button>
      </div>
    </aside>
  );
}
