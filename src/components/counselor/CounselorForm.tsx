"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiClientError, post, put } from "@/lib/api-client";

interface CounselorFormModel {
  id?: string;
  user?: {
    name?: string;
    email?: string;
    phone?: string | null;
  };
  title: string;
  specialty: string;
  bio: string;
  pricePerSession: number;
  status?: string;
}

interface CounselorFormProps {
  open: boolean;
  mode: "create" | "edit";
  counselor?: CounselorFormModel | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface FormState {
  name: string;
  email: string;
  password: string;
  phone: string;
  title: string;
  specialty: string;
  bio: string;
  pricePerSession: string;
  status: "ACTIVE" | "INACTIVE";
}

const EMPTY_FORM: FormState = {
  name: "",
  email: "",
  password: "",
  phone: "",
  title: "",
  specialty: "",
  bio: "",
  pricePerSession: "",
  status: "ACTIVE",
};

function formatFenToYuan(value: string): string {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return "-";
  }

  return `¥ ${(parsed / 100).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function CounselorForm({ open, mode, counselor, onClose, onSuccess }: CounselorFormProps) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!open) {
      return;
    }

    if (mode === "edit" && counselor) {
      setForm({
        name: counselor.user?.name ?? "",
        email: counselor.user?.email ?? "",
        password: "",
        phone: counselor.user?.phone ?? "",
        title: counselor.title ?? "",
        specialty: counselor.specialty ?? "",
        bio: counselor.bio ?? "",
        pricePerSession: counselor.pricePerSession ? String(counselor.pricePerSession) : "",
        status: counselor.status === "INACTIVE" ? "INACTIVE" : "ACTIVE",
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErrors({});
    setErrorMessage("");
  }, [open, mode, counselor]);

  const previewPrice = useMemo(() => formatFenToYuan(form.pricePerSession), [form.pricePerSession]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]): void {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
  }

  function validate(): boolean {
    const nextErrors: Partial<Record<keyof FormState, string>> = {};
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phonePattern = /^1\d{10}$/;
    const price = Number(form.pricePerSession);

    if (mode === "create" && !form.name.trim()) {
      nextErrors.name = "请输入姓名";
    }
    if (!form.email.trim() || !emailPattern.test(form.email.trim())) {
      nextErrors.email = "请输入有效邮箱";
    }
    if (mode === "create" && form.password.trim().length < 6) {
      nextErrors.password = "密码至少 6 位";
    }
    if (form.phone.trim() && !phonePattern.test(form.phone.trim())) {
      nextErrors.phone = "手机号格式不正确";
    }
    if (!form.title.trim()) {
      nextErrors.title = "请输入职称";
    }
    if (!form.specialty.trim()) {
      nextErrors.specialty = "请输入专长";
    }
    if (!form.bio.trim()) {
      nextErrors.bio = "请输入简介";
    }
    if (!Number.isInteger(price) || price <= 0) {
      nextErrors.pricePerSession = "请输入正整数（单位：分）";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!validate()) {
      return;
    }

    setSubmitting(true);
    setErrorMessage("");

    try {
      if (mode === "create") {
        await post("/api/counselors", {
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password.trim(),
          phone: form.phone.trim() || undefined,
          title: form.title.trim(),
          specialty: form.specialty.trim(),
          bio: form.bio.trim(),
          pricePerSession: Number(form.pricePerSession),
        });
      } else if (counselor?.id) {
        await put(`/api/counselors/${counselor.id}`, {
          title: form.title.trim(),
          specialty: form.specialty.trim(),
          bio: form.bio.trim(),
          pricePerSession: Number(form.pricePerSession),
          status: form.status,
        });
      }
      onSuccess();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("提交失败，请稍后重试");
        console.error("Counselor form submit failed:", error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/35" onClick={onClose} />
      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-primary/20 bg-white p-5 shadow-xl transition">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-gray-800">{mode === "create" ? "新增咨询师" : "编辑咨询师"}</h3>
          <button
            type="button"
            className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-accent/60 hover:text-gray-700"
            onClick={onClose}
          >
            关闭
          </button>
        </div>

        {errorMessage ? (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">{errorMessage}</div>
        ) : null}

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm text-gray-600">
              <span>姓名{mode === "create" ? " *" : ""}</span>
              <input
                value={form.name}
                disabled={mode === "edit"}
                className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800 disabled:bg-gray-100"
                onChange={(event) => updateField("name", event.target.value)}
              />
              {errors.name ? <p className="text-xs text-rose-500">{errors.name}</p> : null}
            </label>

            <label className="space-y-1 text-sm text-gray-600">
              <span>邮箱 *</span>
              <input
                value={form.email}
                disabled={mode === "edit"}
                className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800 disabled:bg-gray-100"
                onChange={(event) => updateField("email", event.target.value)}
              />
              {errors.email ? <p className="text-xs text-rose-500">{errors.email}</p> : null}
            </label>

            {mode === "create" ? (
              <label className="space-y-1 text-sm text-gray-600">
                <span>密码 *</span>
                <input
                  type="password"
                  value={form.password}
                  className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800"
                  onChange={(event) => updateField("password", event.target.value)}
                />
                {errors.password ? <p className="text-xs text-rose-500">{errors.password}</p> : null}
              </label>
            ) : null}

            <label className="space-y-1 text-sm text-gray-600">
              <span>手机</span>
              <input
                value={form.phone}
                disabled={mode === "edit"}
                className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800 disabled:bg-gray-100"
                onChange={(event) => updateField("phone", event.target.value)}
              />
              {errors.phone ? <p className="text-xs text-rose-500">{errors.phone}</p> : null}
            </label>

            {mode === "edit" ? (
              <label className="space-y-1 text-sm text-gray-600">
                <span>状态</span>
                <select
                  value={form.status}
                  className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800"
                  onChange={(event) => updateField("status", event.target.value as FormState["status"])}
                >
                  <option value="ACTIVE">启用</option>
                  <option value="INACTIVE">停用</option>
                </select>
              </label>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="space-y-1 text-sm text-gray-600">
              <span>职称 *</span>
              <input
                value={form.title}
                className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800"
                onChange={(event) => updateField("title", event.target.value)}
              />
              {errors.title ? <p className="text-xs text-rose-500">{errors.title}</p> : null}
            </label>

            <label className="space-y-1 text-sm text-gray-600">
              <span>专长 *</span>
              <input
                value={form.specialty}
                className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800"
                onChange={(event) => updateField("specialty", event.target.value)}
              />
              {errors.specialty ? <p className="text-xs text-rose-500">{errors.specialty}</p> : null}
            </label>
          </div>

          <label className="block space-y-1 text-sm text-gray-600">
            <span>简介 *</span>
            <textarea
              rows={3}
              value={form.bio}
              className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800"
              onChange={(event) => updateField("bio", event.target.value)}
            />
            {errors.bio ? <p className="text-xs text-rose-500">{errors.bio}</p> : null}
          </label>

          <label className="block space-y-1 text-sm text-gray-600">
            <span>单次价格（分） *</span>
            <input
              type="number"
              min={1}
              step={1}
              value={form.pricePerSession}
              className="w-full rounded-xl border border-primary/20 bg-white px-3 py-2 text-gray-800"
              onChange={(event) => updateField("pricePerSession", event.target.value)}
            />
            <p className="text-xs text-gray-500">预览：{previewPrice}</p>
            {errors.pricePerSession ? <p className="text-xs text-rose-500">{errors.pricePerSession}</p> : null}
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="rounded-xl border border-primary/25 px-4 py-2 text-sm text-primary hover:bg-primary hover:text-white"
              onClick={onClose}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? "提交中..." : mode === "create" ? "创建咨询师" : "保存修改"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
