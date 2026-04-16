"use client";

import { useMemo } from "react";
import { usePathname } from "next/navigation";

interface HeaderUser {
  name: string;
  role: string;
  avatar?: string | null;
}

interface HeaderProps {
  user: HeaderUser;
}

const segmentLabelMap: Record<string, string> = {
  dashboard: "Dashboard",
  counselors: "咨询师管理",
  schedules: "排班管理",
  appointments: "预约管理",
  rooms: "咨询室管理",
  bills: "账单管理",
  scripts: "话术库",
};

const roleMap: Record<string, string> = {
  ADMIN: "管理员",
  COUNSELOR: "咨询师",
  VISITOR: "来访者",
};

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || "U";
}

export function Header({ user }: HeaderProps) {
  const pathname = usePathname();

  const breadcrumbs = useMemo(() => {
    const segments = pathname.split("/").filter(Boolean);
    if (segments.length === 0) {
      return ["首页"];
    }

    return segments.map((segment) => segmentLabelMap[segment] ?? segment);
  }, [pathname]);

  return (
    <header className="sticky top-0 z-10 border-b border-primary/10 bg-background/95 px-6 py-4 backdrop-blur">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-sm">
          {breadcrumbs.map((item, index) => (
            <span key={`${item}-${index}`} className={index === breadcrumbs.length - 1 ? "font-semibold text-gray-800" : "text-gray-500"}>
              {index === 0 ? item : ` / ${item}`}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3 rounded-full border border-primary/20 bg-white px-3 py-1.5">
          {user.avatar ? (
            <img src={user.avatar} alt={user.name} className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
              {getInitial(user.name)}
            </div>
          )}
          <div className="leading-tight">
            <p className="text-sm font-semibold text-gray-800">{user.name}</p>
            <span className="inline-flex rounded-full bg-accent px-2 py-0.5 text-xs text-gray-600">
              {roleMap[user.role] ?? user.role}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
