"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { NodeEditor } from "@/components/scripts/NodeEditor";

export interface TreeNode {
  id: string;
  trigger: string;
  response: string;
  children: TreeNode[];
}

interface ScriptTreeProps {
  nodes: TreeNode[];
  onEdit: (nodeId: string, payload: { trigger: string; response: string }) => void | Promise<void>;
  onAdd: (parentId: string | null) => void | Promise<void>;
  onDelete: (nodeId: string) => void | Promise<void>;
}

interface TreeBranchProps {
  node: TreeNode;
  level: number;
  collapsedIds: Set<string>;
  editingNodeId: string | null;
  savingNodeId: string | null;
  actingNodeId: string | null;
  onToggleCollapse: (nodeId: string) => void;
  onStartEdit: (nodeId: string) => void;
  onCancelEdit: () => void;
  onSaveEdit: (nodeId: string, payload: { trigger: string; response: string }) => Promise<void>;
  onAddChild: (parentId: string) => Promise<void>;
  onDeleteNode: (nodeId: string) => Promise<void>;
}

const INDENT_PX = 20;

const TreeBranch = memo(function TreeBranch({
  node,
  level,
  collapsedIds,
  editingNodeId,
  savingNodeId,
  actingNodeId,
  onToggleCollapse,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onAddChild,
  onDeleteNode,
}: TreeBranchProps) {
  const isCollapsed = collapsedIds.has(node.id);
  const hasChildren = node.children.length > 0;
  const isEditing = editingNodeId === node.id;
  const isSaving = savingNodeId === node.id;
  const isActing = actingNodeId === node.id;
  const indentStyle = useMemo(() => ({ marginLeft: `${level * INDENT_PX}px` }), [level]);

  return (
    <div className="space-y-2">
      <div style={indentStyle} className="rounded-xl border border-primary/20 bg-accent/20 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-2">
            {hasChildren ? (
              <button
                type="button"
                className="rounded-md border border-primary/25 px-2 py-0.5 text-xs text-primary hover:bg-primary hover:text-white"
                onClick={() => onToggleCollapse(node.id)}
              >
                {isCollapsed ? "展开子节点" : "折叠子节点"}
              </button>
            ) : null}
            <span className="inline-flex rounded-lg bg-sky-100 px-2.5 py-1 text-xs text-sky-700">
              来访者可能说：{node.trigger || "-"}
            </span>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              回应话术：{node.response || "-"}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-lg border border-primary/25 px-2.5 py-1 text-xs text-primary hover:bg-primary hover:text-white"
              onClick={() => onStartEdit(node.id)}
            >
              编辑
            </button>
            <button
              type="button"
              disabled={isActing}
              className="rounded-lg border border-emerald-300 px-2.5 py-1 text-xs text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => onAddChild(node.id)}
            >
              添加子节点
            </button>
            <button
              type="button"
              disabled={isActing}
              className="rounded-lg border border-rose-300 px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => onDeleteNode(node.id)}
            >
              删除
            </button>
          </div>
        </div>

        {isEditing ? (
          <div className="mt-3">
            <NodeEditor
              trigger={node.trigger}
              response={node.response}
              saving={isSaving}
              onSave={(payload) => onSaveEdit(node.id, payload)}
              onCancel={onCancelEdit}
            />
          </div>
        ) : null}
      </div>

      {!isCollapsed && hasChildren ? (
        <div className="space-y-2">
          {node.children.map((childNode) => (
            <TreeBranch
              key={childNode.id}
              node={childNode}
              level={level + 1}
              collapsedIds={collapsedIds}
              editingNodeId={editingNodeId}
              savingNodeId={savingNodeId}
              actingNodeId={actingNodeId}
              onToggleCollapse={onToggleCollapse}
              onStartEdit={onStartEdit}
              onCancelEdit={onCancelEdit}
              onSaveEdit={onSaveEdit}
              onAddChild={onAddChild}
              onDeleteNode={onDeleteNode}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
});

export function ScriptTree({ nodes, onEdit, onAdd, onDelete }: ScriptTreeProps) {
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [savingNodeId, setSavingNodeId] = useState<string | null>(null);
  const [actingNodeId, setActingNodeId] = useState<string | null>(null);

  const toggleCollapse = useCallback((nodeId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  }, []);

  const handleSaveEdit = useCallback(
    async (nodeId: string, payload: { trigger: string; response: string }) => {
      setSavingNodeId(nodeId);
      try {
        await onEdit(nodeId, payload);
        setEditingNodeId(null);
      } catch (error) {
        console.error("Edit script node failed:", error);
      } finally {
        setSavingNodeId(null);
      }
    },
    [onEdit],
  );

  const handleAddChild = useCallback(
    async (parentId: string) => {
      setActingNodeId(parentId);
      try {
        await onAdd(parentId);
        setCollapsedIds((prev) => {
          if (!prev.has(parentId)) {
            return prev;
          }
          const next = new Set(prev);
          next.delete(parentId);
          return next;
        });
      } catch (error) {
        console.error("Add script child node failed:", error);
      } finally {
        setActingNodeId(null);
      }
    },
    [onAdd],
  );

  const handleDeleteNode = useCallback(
    async (nodeId: string) => {
      const confirmed = window.confirm("删除该节点后，其子节点也会一并删除，确定继续吗？");
      if (!confirmed) {
        return;
      }

      setActingNodeId(nodeId);
      try {
        await onDelete(nodeId);
      } catch (error) {
        console.error("Delete script node failed:", error);
      } finally {
        setActingNodeId(null);
      }
    },
    [onDelete],
  );

  const handleAddRoot = useCallback(async () => {
    setActingNodeId("__root__");
    try {
      await onAdd(null);
    } catch (error) {
      console.error("Add script root node failed:", error);
    } finally {
      setActingNodeId(null);
    }
  }, [onAdd]);

  const empty = nodes.length === 0;

  return (
    <section className="space-y-3 rounded-2xl border border-primary/20 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-gray-800">话术节点树</h3>
          <p className="text-xs text-gray-500">仅渲染展开分支，深层树在折叠状态下不会递归渲染。</p>
        </div>
        <button
          type="button"
          disabled={actingNodeId === "__root__"}
          className="rounded-xl bg-primary px-3 py-1.5 text-sm text-white hover:opacity-90"
          onClick={handleAddRoot}
        >
          {actingNodeId === "__root__" ? "创建中..." : "新增根节点"}
        </button>
      </div>

      {empty ? (
        <div className="rounded-xl border border-dashed border-primary/30 bg-accent/20 px-4 py-6 text-center text-sm text-gray-500">
          当前模板还没有节点，点击右上角“新增根节点”开始搭建话术树。
        </div>
      ) : (
        <div className="space-y-2">
          {nodes.map((node) => (
            <TreeBranch
              key={node.id}
              node={node}
              level={0}
              collapsedIds={collapsedIds}
              editingNodeId={editingNodeId}
              savingNodeId={savingNodeId}
              actingNodeId={actingNodeId}
              onToggleCollapse={toggleCollapse}
              onStartEdit={setEditingNodeId}
              onCancelEdit={() => setEditingNodeId(null)}
              onSaveEdit={handleSaveEdit}
              onAddChild={handleAddChild}
              onDeleteNode={handleDeleteNode}
            />
          ))}
        </div>
      )}
    </section>
  );
}
