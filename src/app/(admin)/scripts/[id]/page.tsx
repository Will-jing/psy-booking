"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ScriptTree, type TreeNode } from "@/components/scripts/ScriptTree";
import { ApiClientError, del, get, post, put } from "@/lib/api-client";

interface ScriptTemplateDetail {
  id: string;
  title: string;
  content: string;
  tags: string[];
  nodeTree: TreeNode[];
  category: {
    id: string;
    name: string;
  } | null;
  updatedAt: string;
}

interface TemplateFormState {
  title: string;
  content: string;
  tagsText: string;
}

const EMPTY_FORM: TemplateFormState = {
  title: "",
  content: "",
  tagsText: "",
};

function parseTags(text: string): string[] {
  return Array.from(
    new Set(
      text
        .split(/[，,]/)
        .map((item) => item.trim())
        .filter((item) => item.length > 0),
    ),
  );
}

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

export default function ScriptTemplateDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const templateId = useMemo(() => params?.id ?? "", [params]);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [template, setTemplate] = useState<ScriptTemplateDetail | null>(null);
  const [form, setForm] = useState<TemplateFormState>(EMPTY_FORM);
  const [savingBasic, setSavingBasic] = useState(false);

  const loadTemplateDetail = useCallback(async () => {
    if (!templateId) {
      return;
    }

    setLoading(true);
    setErrorMessage("");
    try {
      const result = await get<ScriptTemplateDetail>(`/api/scripts/templates/${templateId}`);
      setTemplate(result.data);
      setForm({
        title: result.data.title ?? "",
        content: result.data.content ?? "",
        tagsText: (result.data.tags ?? []).join(", "),
      });
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载话术模板详情失败，请稍后重试");
        console.error("Load script template detail failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => {
    loadTemplateDetail();
  }, [loadTemplateDetail]);

  async function handleSaveBasicInfo(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!templateId) {
      return;
    }

    const title = form.title.trim();
    const content = form.content.trim();
    const tags = parseTags(form.tagsText);

    if (!title || !content) {
      setErrorMessage("标题和内容为必填项");
      return;
    }

    setSavingBasic(true);
    setErrorMessage("");
    setSuccessMessage("");
    try {
      await put(`/api/scripts/templates/${templateId}`, {
        title,
        content,
        tags,
      });
      setSuccessMessage("模板基本信息已保存");
      await loadTemplateDetail();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("保存模板信息失败，请稍后重试");
        console.error("Save script template basic info failed:", error);
      }
    } finally {
      setSavingBasic(false);
    }
  }

  async function handleEditNode(nodeId: string, payload: { trigger: string; response: string }): Promise<void> {
    setErrorMessage("");
    setSuccessMessage("");
    try {
      await put(`/api/scripts/nodes/${nodeId}`, payload);
      setSuccessMessage("节点内容已更新");
      await loadTemplateDetail();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("更新节点失败，请稍后重试");
        console.error("Edit script node failed:", error);
      }
      throw error;
    }
  }

  async function handleAddNode(parentId: string | null): Promise<void> {
    if (!templateId) {
      return;
    }

    const trigger = window.prompt("请输入节点 trigger（来访者可能说）", "");
    if (trigger === null) {
      return;
    }
    const response = window.prompt("请输入节点 response（回应话术）", "");
    if (response === null) {
      return;
    }

    const normalizedTrigger = trigger.trim();
    const normalizedResponse = response.trim();
    if (!normalizedTrigger || !normalizedResponse) {
      setErrorMessage("trigger 与 response 不能为空");
      return;
    }

    setErrorMessage("");
    setSuccessMessage("");
    try {
      await post(`/api/scripts/templates/${templateId}/nodes`, {
        parentId: parentId ?? undefined,
        trigger: normalizedTrigger,
        response: normalizedResponse,
      });
      setSuccessMessage(parentId ? "子节点已创建" : "根节点已创建");
      await loadTemplateDetail();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("新增节点失败，请稍后重试");
        console.error("Add script node failed:", error);
      }
      throw error;
    }
  }

  async function handleDeleteNode(nodeId: string): Promise<void> {
    setErrorMessage("");
    setSuccessMessage("");
    try {
      await del(`/api/scripts/nodes/${nodeId}`);
      setSuccessMessage("节点已删除");
      await loadTemplateDetail();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("删除节点失败，请稍后重试");
        console.error("Delete script node failed:", error);
      }
      throw error;
    }
  }

  if (loading && !template) {
    return (
      <div className="rounded-xl border border-primary/20 bg-white px-4 py-6 text-sm text-gray-600 shadow-sm">
        正在加载模板详情...
      </div>
    );
  }

  if (!template) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">
          {errorMessage || "模板不存在或已被删除"}
        </div>
        <button
          type="button"
          className="rounded-xl border border-primary/25 px-4 py-2 text-sm text-primary hover:bg-primary hover:text-white"
          onClick={() => router.push("/scripts")}
        >
          返回话术库
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold text-gray-800">话术模板详情 / 编辑</h2>
          <p className="text-sm text-gray-500">
            分类：{template.category?.name || "-"} · 最近更新：{formatDateTime(template.updatedAt)}
          </p>
        </div>
        <button
          type="button"
          className="rounded-xl border border-primary/25 px-4 py-2 text-sm text-primary hover:bg-primary hover:text-white"
          onClick={() => router.push("/scripts")}
        >
          返回话术库
        </button>
      </div>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{errorMessage}</div>
      ) : null}
      {successMessage ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{successMessage}</div>
      ) : null}

      <section className="rounded-2xl border border-primary/20 bg-white p-4 shadow-sm">
        <h3 className="mb-3 text-lg font-semibold text-gray-800">模板基本信息</h3>
        <form className="space-y-4" onSubmit={handleSaveBasicInfo}>
          <label className="block space-y-1 text-sm text-gray-600">
            <span>标题 *</span>
            <input
              value={form.title}
              className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
            />
          </label>
          <label className="block space-y-1 text-sm text-gray-600">
            <span>内容 *</span>
            <textarea
              rows={5}
              value={form.content}
              className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
              onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
            />
          </label>
          <label className="block space-y-1 text-sm text-gray-600">
            <span>标签（逗号分隔）</span>
            <input
              value={form.tagsText}
              className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
              placeholder="焦虑, 失眠, 首次会谈"
              onChange={(event) => setForm((prev) => ({ ...prev, tagsText: event.target.value }))}
            />
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingBasic}
              className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {savingBasic ? "保存中..." : "保存模板信息"}
            </button>
          </div>
        </form>
      </section>

      <ScriptTree nodes={template.nodeTree || []} onEdit={handleEditNode} onAdd={handleAddNode} onDelete={handleDeleteNode} />
    </div>
  );
}
