"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CounselorForm } from "@/components/counselor/CounselorForm";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { ApiClientError, del, get } from "@/lib/api-client";

interface CounselorItem {
  id: string;
  title: string;
  specialty: string;
  bio: string;
  pricePerSession: number;
  status: "ACTIVE" | "INACTIVE";
  user: {
    id: string;
    name: string;
    avatar: string | null;
  };
}

interface CounselorDetail extends CounselorItem {
  user: CounselorItem["user"] & {
    email: string;
    phone: string | null;
  };
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

function formatAmount(cents: number): string {
  return `¥ ${(cents / 100).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function getInitial(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || "U";
}

function statusLabel(status: CounselorItem["status"]): string {
  return status === "ACTIVE" ? "启用" : "停用";
}

function statusClass(status: CounselorItem["status"]): string {
  return status === "ACTIVE"
    ? "border-emerald-200 bg-emerald-100 text-emerald-700"
    : "border-gray-200 bg-gray-100 text-gray-600";
}

export default function CounselorsPage() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [list, setList] = useState<CounselorItem[]>([]);
  const [pagination, setPagination] = useState<Pagination | undefined>(undefined);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editing, setEditing] = useState<CounselorDetail | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const query = new URLSearchParams({
        page: String(page),
        pageSize: "10",
      });
      if (keyword.trim()) {
        query.set("keyword", keyword.trim());
      }
      const result = await get<CounselorItem[]>(`/api/counselors?${query.toString()}`);
      setList(result.data);
      setPagination(result.pagination as Pagination | undefined);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载咨询师列表失败，请稍后重试");
        console.error("Load counselors failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, [keyword, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setKeyword(keywordInput);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  async function openCreateModal(): Promise<void> {
    setFormMode("create");
    setEditing(null);
    setFormOpen(true);
  }

  async function openEditModal(id: string): Promise<void> {
    setErrorMessage("");
    try {
      const result = await get<CounselorDetail>(`/api/counselors/${id}`);
      setFormMode("edit");
      setEditing(result.data);
      setFormOpen(true);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载咨询师详情失败，请稍后重试");
        console.error("Load counselor detail failed:", error);
      }
    }
  }

  async function handleDeactivate(id: string): Promise<void> {
    const confirmed = window.confirm("确定停用该咨询师吗？");
    if (!confirmed) {
      return;
    }
    try {
      await del(`/api/counselors/${id}`);
      await loadList();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("停用失败，请稍后重试");
        console.error("Deactivate counselor failed:", error);
      }
    }
  }

  const columns = useMemo<DataTableColumn<CounselorItem>[]>(
    () => [
      {
        key: "user",
        title: "头像 / 名称",
        render: (item) => (
          <div className="flex items-center gap-3">
            {item.user.avatar ? (
              <img src={item.user.avatar} alt={item.user.name} className="h-9 w-9 rounded-full object-cover" />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary">
                {getInitial(item.user.name)}
              </div>
            )}
            <div>
              <p className="font-medium text-gray-800">{item.user.name}</p>
              <p className="text-xs text-gray-500">{item.user.id}</p>
            </div>
          </div>
        ),
      },
      { key: "title", title: "职称", render: (item) => item.title || "-" },
      { key: "specialty", title: "专长", render: (item) => item.specialty || "-" },
      { key: "pricePerSession", title: "单价", render: (item) => formatAmount(item.pricePerSession) },
      {
        key: "status",
        title: "状态",
        render: (item) => (
          <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusClass(item.status)}`}>
            {statusLabel(item.status)}
          </span>
        ),
      },
      {
        key: "actions",
        title: "操作",
        className: "text-right",
        render: (item) => (
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-lg border border-primary/25 px-2.5 py-1 text-xs text-primary hover:bg-primary hover:text-white"
              onClick={() => openEditModal(item.id)}
            >
              编辑
            </button>
            <button
              type="button"
              disabled={item.status === "INACTIVE"}
              className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => handleDeactivate(item.id)}
            >
              停用
            </button>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-gray-800">咨询师管理</h2>
          <p className="text-sm text-gray-500">支持检索、编辑与停用咨询师信息</p>
        </div>
        <button
          type="button"
          className="rounded-xl bg-primary px-4 py-2 text-sm text-white transition hover:opacity-90"
          onClick={openCreateModal}
        >
          新增咨询师
        </button>
      </div>

      <div className="rounded-2xl border border-primary/20 bg-white p-4 shadow-sm">
        <input
          value={keywordInput}
          placeholder="按姓名或专长搜索"
          className="w-full rounded-xl border border-primary/20 px-3 py-2 text-sm text-gray-700 outline-none ring-primary/20 placeholder:text-gray-400 focus:ring"
          onChange={(event) => setKeywordInput(event.target.value)}
        />
      </div>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{errorMessage}</div>
      ) : null}

      <DataTable columns={columns} data={list} loading={loading} pagination={pagination} onPageChange={setPage} />

      <CounselorForm
        open={formOpen}
        mode={formMode}
        counselor={editing}
        onClose={() => setFormOpen(false)}
        onSuccess={() => {
          setFormOpen(false);
          loadList();
        }}
      />
    </div>
  );
}
