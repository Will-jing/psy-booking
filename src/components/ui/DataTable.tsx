"use client";

import type { ReactNode } from "react";

interface PaginationInfo {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface DataTableColumn<T> {
  key: string;
  title: string;
  className?: string;
  render?: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  loading?: boolean;
  pagination?: PaginationInfo;
  onPageChange?: (page: number) => void;
}

function SkeletonRow({ columns }: { columns: number }) {
  return (
    <tr className="animate-pulse">
      {Array.from({ length: columns }).map((_, index) => (
        <td key={index} className="px-4 py-3">
          <div className="h-4 w-full rounded bg-accent/60" />
        </td>
      ))}
    </tr>
  );
}

export function DataTable<T extends { id?: string }>({
  columns,
  data,
  loading = false,
  pagination,
  onPageChange,
}: DataTableProps<T>) {
  return (
    <div className="rounded-2xl border border-primary/20 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-accent/90">
          <thead className="bg-accent/60">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={`whitespace-nowrap px-4 py-3 text-left text-sm font-semibold text-gray-600 ${column.className ?? ""}`}
                >
                  {column.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-accent/70">
            {loading
              ? Array.from({ length: 5 }).map((_, index) => (
                  <SkeletonRow key={`skeleton-${index}`} columns={columns.length} />
                ))
              : null}
            {!loading && data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center text-sm text-gray-500">
                  暂无数据
                </td>
              </tr>
            ) : null}
            {!loading
              ? data.map((row, index) => (
                  <tr key={row.id ?? index} className="hover:bg-accent/30">
                    {columns.map((column) => (
                      <td key={`${column.key}-${row.id ?? index}`} className="px-4 py-3 text-sm text-gray-700">
                        {column.render ? column.render(row) : "-"}
                      </td>
                    ))}
                  </tr>
                ))
              : null}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-accent/70 px-4 py-3 text-sm">
          <span className="text-gray-500">
            第 {pagination.page} / {pagination.totalPages} 页，共 {pagination.total} 条
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="rounded-lg border border-primary/30 px-3 py-1.5 text-primary disabled:cursor-not-allowed disabled:opacity-40"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange?.(pagination.page - 1)}
            >
              上一页
            </button>
            <button
              type="button"
              className="rounded-lg border border-primary/30 px-3 py-1.5 text-primary disabled:cursor-not-allowed disabled:opacity-40"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange?.(pagination.page + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
