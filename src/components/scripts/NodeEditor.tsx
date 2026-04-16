"use client";

import { useEffect, useState } from "react";

interface NodeEditorProps {
  trigger: string;
  response: string;
  saving?: boolean;
  onSave: (payload: { trigger: string; response: string }) => void | Promise<void>;
  onCancel: () => void;
}

export function NodeEditor({ trigger, response, saving = false, onSave, onCancel }: NodeEditorProps) {
  const [triggerValue, setTriggerValue] = useState(trigger);
  const [responseValue, setResponseValue] = useState(response);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setTriggerValue(trigger);
    setResponseValue(response);
    setErrorMessage("");
  }, [response, trigger]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const normalizedTrigger = triggerValue.trim();
    const normalizedResponse = responseValue.trim();

    if (!normalizedTrigger || !normalizedResponse) {
      setErrorMessage("trigger 和 response 都不能为空");
      return;
    }

    setErrorMessage("");
    await onSave({
      trigger: normalizedTrigger,
      response: normalizedResponse,
    });
  }

  return (
    <form className="space-y-3 rounded-xl border border-primary/20 bg-white p-3" onSubmit={handleSubmit}>
      <label className="block space-y-1 text-sm text-gray-600">
        <span>来访者可能说</span>
        <textarea
          rows={2}
          value={triggerValue}
          className="w-full rounded-lg border border-primary/20 px-3 py-2 text-sm text-gray-800 outline-none ring-primary/20 focus:ring"
          onChange={(event) => setTriggerValue(event.target.value)}
        />
      </label>
      <label className="block space-y-1 text-sm text-gray-600">
        <span>回应话术</span>
        <textarea
          rows={3}
          value={responseValue}
          className="w-full rounded-lg border border-primary/20 px-3 py-2 text-sm text-gray-800 outline-none ring-primary/20 focus:ring"
          onChange={(event) => setResponseValue(event.target.value)}
        />
      </label>
      {errorMessage ? <p className="text-xs text-rose-600">{errorMessage}</p> : null}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-primary px-3 py-1.5 text-xs text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "保存中..." : "保存"}
        </button>
        <button
          type="button"
          disabled={saving}
          className="rounded-lg border border-primary/25 px-3 py-1.5 text-xs text-primary disabled:cursor-not-allowed disabled:opacity-50"
          onClick={onCancel}
        >
          取消
        </button>
      </div>
    </form>
  );
}
