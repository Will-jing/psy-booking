"use client";

interface AdminErrorProps {
  error: Error;
  reset: () => void;
}

export default function AdminErrorPage({ error, reset }: AdminErrorProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900">页面加载失败</h2>
        <p className="mt-2 text-sm text-gray-600">请稍后重试，或联系管理员协助排查。</p>
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">{error.message}</p>
        <button
          type="button"
          onClick={reset}
          className="mt-4 w-full rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary-light"
        >
          重试
        </button>
      </div>
    </div>
  );
}
