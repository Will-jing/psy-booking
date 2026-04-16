"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { ApiClientError, del, get, post, put } from "@/lib/api-client";

interface ScriptCategoryItem {
  id: string;
  name: string;
  description: string | null;
  sortOrder: number;
}

interface ScriptTemplateItem {
  id: string;
  title: string;
  content: string;
  tags: string[];
  nodeCount: number;
  updatedAt: string;
}

interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

interface CategoryFormState {
  name: string;
  description: string;
  sortOrder: string;
}

const EMPTY_CATEGORY_FORM: CategoryFormState = {
  name: "",
  description: "",
  sortOrder: "0",
};

function formatDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return "-";
  }
  return parsed.toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ScriptsPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<ScriptCategoryItem[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [templates, setTemplates] = useState<ScriptTemplateItem[]>([]);
  const [pagination, setPagination] = useState<Pagination | undefined>(undefined);
  const [loadingCategories, setLoadingCategories] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [page, setPage] = useState(1);
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [categoryDialogMode, setCategoryDialogMode] = useState<"create" | "edit">("create");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryForm, setCategoryForm] = useState<CategoryFormState>(EMPTY_CATEGORY_FORM);
  const [submittingCategory, setSubmittingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState("");

  const loadCategories = useCallback(async () => {
    setLoadingCategories(true);
    setErrorMessage("");
    try {
      const result = await get<ScriptCategoryItem[]>("/api/scripts/categories");
      setCategories(result.data);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载话术分类失败，请稍后重试");
        console.error("Load script categories failed:", error);
      }
    } finally {
      setLoadingCategories(false);
    }
  }, []);

  const loadTemplates = useCallback(async () => {
    if (!selectedCategoryId) {
      setTemplates([]);
      setPagination(undefined);
      return;
    }

    setLoadingTemplates(true);
    setErrorMessage("");
    try {
      const query = new URLSearchParams({
        categoryId: selectedCategoryId,
        page: String(page),
        pageSize: "10",
      });
      if (keyword.trim()) {
        query.set("keyword", keyword.trim());
      }
      const result = await get<ScriptTemplateItem[]>(`/api/scripts/templates?${query.toString()}`);
      setTemplates(result.data);
      setPagination(result.pagination as Pagination | undefined);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载话术模板失败，请稍后重试");
        console.error("Load script templates failed:", error);
      }
    } finally {
      setLoadingTemplates(false);
    }
  }, [keyword, page, selectedCategoryId]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1);
      setKeyword(keywordInput);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  useEffect(() => {
    if (!categories.length) {
      setSelectedCategoryId("");
      return;
    }

    if (!selectedCategoryId || !categories.some((item) => item.id === selectedCategoryId)) {
      setSelectedCategoryId(categories[0].id);
      setPage(1);
    }
  }, [categories, selectedCategoryId]);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  function openCreateCategoryDialog(): void {
    setCategoryDialogMode("create");
    setEditingCategoryId(null);
    setCategoryForm(EMPTY_CATEGORY_FORM);
    setCategoryError("");
    setCategoryDialogOpen(true);
  }

  function openEditCategoryDialog(category: ScriptCategoryItem): void {
    setCategoryDialogMode("edit");
    setEditingCategoryId(category.id);
    setCategoryForm({
      name: category.name ?? "",
      description: category.description ?? "",
      sortOrder: String(category.sortOrder ?? 0),
    });
    setCategoryError("");
    setCategoryDialogOpen(true);
  }

  async function handleDeleteCategory(categoryId: string): Promise<void> {
    const confirmed = window.confirm("确定删除该分类吗？若分类下仍有模板会删除失败。");
    if (!confirmed) {
      return;
    }

    setErrorMessage("");
    try {
      await del(`/api/scripts/categories/${categoryId}`);
      await loadCategories();
      await loadTemplates();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("删除分类失败，请稍后重试");
        console.error("Delete script category failed:", error);
      }
    }
  }

  async function handleCategorySubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const name = categoryForm.name.trim();
    const sortOrder = Number(categoryForm.sortOrder);

    if (!name) {
      setCategoryError("分类名称不能为空");
      return;
    }
    if (!Number.isInteger(sortOrder)) {
      setCategoryError("排序值必须是整数");
      return;
    }

    setSubmittingCategory(true);
    setCategoryError("");
    setErrorMessage("");
    try {
      const payload = {
        name,
        description: categoryForm.description.trim() || undefined,
        sortOrder,
      };
      if (categoryDialogMode === "create") {
        await post("/api/scripts/categories", payload);
      } else if (editingCategoryId) {
        await put(`/api/scripts/categories/${editingCategoryId}`, payload);
      }
      setCategoryDialogOpen(false);
      await loadCategories();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setCategoryError(error.message);
      } else {
        setCategoryError("保存分类失败，请稍后重试");
        console.error("Save script category failed:", error);
      }
    } finally {
      setSubmittingCategory(false);
    }
  }

  const columns = useMemo<DataTableColumn<ScriptTemplateItem>[]>(
    () => [
      {
        key: "title",
        title: "模板标题",
        render: (item) => (
          <button
            type="button"
            className="text-left text-primary hover:underline"
            onClick={() => router.push(`/scripts/${item.id}`)}
          >
            {item.title || "-"}
          </button>
        ),
      },
      {
        key: "content",
        title: "摘要",
        render: (item) => <span className="line-clamp-2 max-w-xl">{item.content || "-"}</span>,
      },
      {
        key: "tags",
        title: "标签",
        render: (item) =>
          item.tags?.length ? (
            <div className="flex flex-wrap gap-1">
              {item.tags.map((tag) => (
                <span key={`${item.id}-${tag}`} className="rounded-md bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {tag}
                </span>
              ))}
            </div>
          ) : (
            "-"
          ),
      },
      {
        key: "nodeCount",
        title: "节点数",
        render: (item) => item.nodeCount ?? 0,
      },
      {
        key: "updatedAt",
        title: "更新时间",
        render: (item) => formatDateTime(item.updatedAt),
      },
      {
        key: "actions",
        title: "操作",
        className: "text-right",
        render: (item) => (
          <button
            type="button"
            className="rounded-lg border border-primary/25 px-2.5 py-1 text-xs text-primary hover:bg-primary hover:text-white"
            onClick={() => router.push(`/scripts/${item.id}`)}
          >
            查看/编辑
          </button>
        ),
      },
    ],
    [router],
  );

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h2 className="text-2xl font-bold text-gray-800">话术库</h2>
        <p className="text-sm text-gray-500">左侧管理分类，右侧查看该分类下模板并进入详情编辑节点树</p>
      </div>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{errorMessage}</div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        <section className="space-y-3 rounded-2xl border border-primary/20 bg-white p-4 shadow-sm lg:col-span-1">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-800">分类列表</h3>
            <button
              type="button"
              className="rounded-lg border border-primary/25 px-2.5 py-1 text-xs text-primary hover:bg-primary hover:text-white"
              onClick={openCreateCategoryDialog}
            >
              新增
            </button>
          </div>
          <div className="space-y-2">
            {loadingCategories ? <p className="text-xs text-gray-500">正在加载分类...</p> : null}
            {!loadingCategories && categories.length === 0 ? (
              <p className="rounded-lg border border-dashed border-primary/25 px-3 py-4 text-xs text-gray-500">暂无分类</p>
            ) : null}
            {categories.map((category) => {
              const active = category.id === selectedCategoryId;
              return (
                <div
                  key={category.id}
                  className={`rounded-xl border p-2 ${active ? "border-primary/40 bg-primary/5" : "border-primary/15 bg-white"}`}
                >
                  <button
                    type="button"
                    className="w-full text-left"
                    onClick={() => {
                      setPage(1);
                      setSelectedCategoryId(category.id);
                    }}
                  >
                    <p className="text-sm font-medium text-gray-800">{category.name}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-gray-500">{category.description || "无描述"}</p>
                  </button>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      className="rounded-md border border-primary/25 px-2 py-0.5 text-xs text-primary hover:bg-primary hover:text-white"
                      onClick={() => openEditCategoryDialog(category)}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="rounded-md border border-rose-300 px-2 py-0.5 text-xs text-rose-600 hover:bg-rose-50"
                      onClick={() => handleDeleteCategory(category.id)}
                    >
                      删除
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="space-y-3 rounded-2xl border border-primary/20 bg-white p-4 shadow-sm lg:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-800">
              模板列表{selectedCategoryId ? `（${categories.find((item) => item.id === selectedCategoryId)?.name ?? ""}）` : ""}
            </h3>
            <input
              value={keywordInput}
              placeholder="搜索模板标题或标签"
              className="w-full rounded-xl border border-primary/20 px-3 py-2 text-sm text-gray-700 outline-none ring-primary/20 placeholder:text-gray-400 focus:ring md:w-72"
              onChange={(event) => setKeywordInput(event.target.value)}
            />
          </div>

          <DataTable
            columns={columns}
            data={templates}
            loading={loadingTemplates}
            pagination={pagination}
            onPageChange={setPage}
          />
        </section>
      </div>

      {categoryDialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/35" onClick={() => setCategoryDialogOpen(false)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-primary/20 bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-800">
                {categoryDialogMode === "create" ? "新增分类" : "编辑分类"}
              </h3>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-accent/60 hover:text-gray-700"
                onClick={() => setCategoryDialogOpen(false)}
              >
                关闭
              </button>
            </div>

            {categoryError ? (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">{categoryError}</div>
            ) : null}

            <form className="space-y-4" onSubmit={handleCategorySubmit}>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>分类名称 *</span>
                <input
                  value={categoryForm.name}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setCategoryForm((prev) => ({ ...prev, name: event.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>描述</span>
                <textarea
                  rows={3}
                  value={categoryForm.description}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setCategoryForm((prev) => ({ ...prev, description: event.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>排序</span>
                <input
                  type="number"
                  step={1}
                  value={categoryForm.sortOrder}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setCategoryForm((prev) => ({ ...prev, sortOrder: event.target.value }))}
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="rounded-xl border border-primary/25 px-4 py-2 text-sm text-primary hover:bg-primary hover:text-white"
                  onClick={() => setCategoryDialogOpen(false)}
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submittingCategory}
                  className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submittingCategory ? "提交中..." : categoryDialogMode === "create" ? "创建分类" : "保存修改"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
