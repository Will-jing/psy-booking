"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { ApiClientError, del, get, post, put } from "@/lib/api-client";

interface RoomItem {
  id: string;
  name: string;
  location: string;
  capacity: number | null;
  equipment: unknown;
  status: "ACTIVE" | "INACTIVE";
}

interface RoomFormState {
  name: string;
  location: string;
  capacity: string;
  equipmentText: string;
}

const EMPTY_FORM: RoomFormState = {
  name: "",
  location: "",
  capacity: "",
  equipmentText: "",
};

function toEquipmentList(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return [];
  }

  return Object.keys(value);
}

function toEquipmentPayload(text: string): Record<string, boolean> {
  const entries = text
    .split(/[，,]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  const payload: Record<string, boolean> = {};
  for (const entry of entries) {
    payload[entry] = true;
  }
  return payload;
}

export default function RoomsPage() {
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<"create" | "edit">("create");
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [form, setForm] = useState<RoomFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");
    try {
      const result = await get<RoomItem[]>("/api/rooms");
      setRooms(result.data);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载咨询室列表失败，请稍后重试");
        console.error("Load rooms failed:", error);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  function openCreateModal(): void {
    setFormMode("create");
    setEditingRoomId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setFormOpen(true);
  }

  async function openEditModal(id: string): Promise<void> {
    setErrorMessage("");
    try {
      const result = await get<RoomItem>(`/api/rooms/${id}`);
      const room = result.data;
      setFormMode("edit");
      setEditingRoomId(room.id);
      setForm({
        name: room.name || "",
        location: room.location || "",
        capacity: room.capacity ? String(room.capacity) : "",
        equipmentText: toEquipmentList(room.equipment).join(", "),
      });
      setFormError("");
      setFormOpen(true);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("加载咨询室详情失败，请稍后重试");
        console.error("Load room detail failed:", error);
      }
    }
  }

  async function handleDeactivate(id: string): Promise<void> {
    const confirmed = window.confirm("确定停用该咨询室吗？");
    if (!confirmed) {
      return;
    }

    setErrorMessage("");
    try {
      await del(`/api/rooms/${id}`);
      await loadRooms();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("停用咨询室失败，请稍后重试");
        console.error("Deactivate room failed:", error);
      }
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const normalizedName = form.name.trim();
    const normalizedLocation = form.location.trim();
    const capacity = form.capacity.trim() ? Number(form.capacity) : undefined;

    if (!normalizedName || !normalizedLocation) {
      setFormError("名称和位置为必填项");
      return;
    }

    if (typeof capacity !== "undefined" && (!Number.isInteger(capacity) || capacity <= 0)) {
      setFormError("容量必须是正整数");
      return;
    }

    setSubmitting(true);
    setFormError("");
    setErrorMessage("");

    const payload = {
      name: normalizedName,
      location: normalizedLocation,
      ...(typeof capacity !== "undefined" ? { capacity } : {}),
      equipment: toEquipmentPayload(form.equipmentText),
    };

    try {
      if (formMode === "create") {
        await post("/api/rooms", payload);
      } else if (editingRoomId) {
        await put(`/api/rooms/${editingRoomId}`, payload);
      }

      setFormOpen(false);
      await loadRooms();
    } catch (error) {
      if (error instanceof ApiClientError) {
        setFormError(error.message);
      } else {
        setFormError("保存咨询室失败，请稍后重试");
        console.error("Save room failed:", error);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const columns = useMemo<DataTableColumn<RoomItem>[]>(
    () => [
      { key: "name", title: "名称", render: (item) => item.name || "-" },
      { key: "location", title: "位置", render: (item) => item.location || "-" },
      { key: "capacity", title: "容量", render: (item) => (item.capacity ? `${item.capacity} 人` : "-") },
      {
        key: "equipment",
        title: "设备",
        render: (item) => {
          const equipmentList = toEquipmentList(item.equipment);
          return equipmentList.length ? equipmentList.join("、") : "-";
        },
      },
      {
        key: "status",
        title: "状态",
        render: (item) => (
          <span
            className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${
              item.status === "ACTIVE"
                ? "border-emerald-200 bg-emerald-100 text-emerald-700"
                : "border-gray-200 bg-gray-100 text-gray-600"
            }`}
          >
            {item.status === "ACTIVE" ? "启用" : "停用"}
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
          <h2 className="text-2xl font-bold text-gray-800">咨询室管理</h2>
          <p className="text-sm text-gray-500">维护咨询室基础信息、设备与启停状态</p>
        </div>
        <button
          type="button"
          className="rounded-xl bg-primary px-4 py-2 text-sm text-white transition hover:opacity-90"
          onClick={openCreateModal}
        >
          新增咨询室
        </button>
      </div>

      {errorMessage ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">{errorMessage}</div>
      ) : null}

      <DataTable columns={columns} data={rooms} loading={loading} />

      {formOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-black/35" onClick={() => setFormOpen(false)} />
          <div className="relative z-10 w-full max-w-xl rounded-2xl border border-primary/20 bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-800">{formMode === "create" ? "新增咨询室" : "编辑咨询室"}</h3>
              <button
                type="button"
                className="rounded-md px-2 py-1 text-sm text-gray-500 hover:bg-accent/60 hover:text-gray-700"
                onClick={() => setFormOpen(false)}
              >
                关闭
              </button>
            </div>

            {formError ? (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">{formError}</div>
            ) : null}

            <form className="space-y-4" onSubmit={handleSubmit}>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>名称 *</span>
                <input
                  value={form.name}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>位置 *</span>
                <input
                  value={form.location}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>容量</span>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={form.capacity}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  onChange={(event) => setForm((prev) => ({ ...prev, capacity: event.target.value }))}
                />
              </label>
              <label className="block space-y-1 text-sm text-gray-600">
                <span>设备（逗号分隔）</span>
                <textarea
                  rows={2}
                  value={form.equipmentText}
                  className="w-full rounded-xl border border-primary/20 px-3 py-2 text-gray-800"
                  placeholder="投影仪, 白板, 沙发"
                  onChange={(event) => setForm((prev) => ({ ...prev, equipmentText: event.target.value }))}
                />
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  className="rounded-xl border border-primary/25 px-4 py-2 text-sm text-primary hover:bg-primary hover:text-white"
                  onClick={() => setFormOpen(false)}
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "提交中..." : formMode === "create" ? "创建咨询室" : "保存修改"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
