'use client'
import Image from "next/image";
import { useState } from "react";
import { TestApi } from "../../service/testApi";

const toDisplayText = (value) => {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (Array.isArray(value)) {
    const joined = value
      .map((item) => (typeof item === "object" && item && "text" in item ? item.text : toDisplayText(item)))
      .filter(Boolean)
      .join("\n");
    return joined || JSON.stringify(value);
  }
  if (typeof value === "object") {
    if (typeof value.text === "string") return value.text;
    if (typeof value.message === "string") return value.message;
    return JSON.stringify(value);
  }
  return String(value);
};

export default function Home() {
  const [data, setdata] = useState({ provider: "lmstudio", taskMode: "json", useAi: false });
  const [activeAction, setActiveAction] = useState(null);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const loading = activeAction !== null;
  const isJsonMode = (data.taskMode || "json") === "json";

  const runWithProgress = async (actionName, apiFn, extraPayload = {}) => {
    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    setActiveAction(actionName);
    setError("");
    setResult(null);
    setProgress({ percent: 0, message: "Starting...", state: "running" });

    try {
      const startRes = await apiFn({ ...data, ...extraPayload, jobId, async: true });
      if (!startRes?.async) {
        setResult(startRes);
        setProgress({ percent: 100, message: "Completed", state: "done" });
        return;
      }

      let consecutiveFailures = 0;
      while (true) {
        await new Promise((r) => setTimeout(r, 600));
        try {
          const status = await TestApi.getProgress(jobId);
          consecutiveFailures = 0;
          setProgress((prev) => ({
            ...status,
            percent:
              status.state === "failed"
                ? status.percent
                : Math.max(prev?.percent ?? 0, status.percent ?? 0),
          }));
          if (status.state === "done") {
            if (status.result) setResult(status.result);
            break;
          }
          if (status.state === "failed") {
            setError(toDisplayText(status.error || status.message || "Job failed"));
            break;
          }
        } catch (pollErr) {
          const pollData = pollErr?.response?.data;
          if (pollData?.state === "failed") {
            setProgress(pollData);
            setError(toDisplayText(pollData.error || pollData.message || "Job failed"));
            break;
          }
          consecutiveFailures++;
          if (consecutiveFailures >= 8) {
            const msg = "Lost connection to backend while checking progress.";
            setError(msg);
            setProgress((prev) => ({ ...(prev || {}), state: "failed", message: msg }));
            break;
          }
        }
      }
    } catch (err) {
      const msg = toDisplayText(err?.response?.data?.error || err.message);
      setError(msg);
      setProgress({ percent: 100, message: `Failed: ${msg}`, state: "failed" });
    } finally {
      setActiveAction(null);
    }
  };

  const handleSubmit = () => runWithProgress("test", TestApi.post);
  const handleExportFormJson = () =>
    runWithProgress("export-form", TestApi.exportJson, {
      includeBackOffice: false,
      useAi: data.useAi === true || data.useAi === "true",
    });
  const handleExportFullJson = () =>
    runWithProgress("export-full", TestApi.exportJson, {
      includeBackOffice: true,
      useAi: data.useAi === true || data.useAi === "true",
    });

  const handleDownloadJson = () => {
    if (!result?.workflowJson) return;
    const blob = new Blob([JSON.stringify(result.workflowJson, null, 4)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const baseName = (data.permitName || "workflow").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `${baseName}${result?.meta?.backOfficeIncluded ? "-full" : ""}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const OnchngeFn = (e) => {
    setdata({
      ...data, [e.target.name]: e.target.value
    });
  };

  return (
    <div className="flex flex-col flex-1 items-center justify-center gap-3 p-6 bg-zinc-50 font-sans dark:bg-black">
      <select name="taskMode" value={data.taskMode || "json"} onChange={OnchngeFn} className="border border-zinc-200 rounded-md p-2 w-80">
        <option value="json">Mode: Create JSON</option>
        <option value="other">Mode: Other</option>
      </select>
      <select name="provider" value={data.provider} onChange={OnchngeFn} className="border border-zinc-200 rounded-md p-2 w-80">
        <option value="lmstudio">LM Studio (Local)</option>
        <option value="cloudflare">Cloudflare Workers AI (@cf/qwen/qwen3-30b-a3b-fp8)</option>
        <option value="groq">Groq (openai/gpt-oss-120b)</option>
        <option value="gemini">Gemini</option>
      </select>
      <input type="text" onChange={OnchngeFn} name="url" placeholder="Enter URL (optional)" className="border border-zinc-200 rounded-md p-2 w-80" />
      <input
        type="text"
        value={data.username || ""}
        onChange={OnchngeFn}
        name="username"
        placeholder="PermitEyes Username (optional, default: fct)"
        className="border border-zinc-200 rounded-md p-2 w-80"
      />
      <input
        type="password"
        value={data.password || ""}
        onChange={OnchngeFn}
        name="password"
        placeholder="PermitEyes Password (optional)"
        className="border border-zinc-200 rounded-md p-2 w-80"
      />
      {isJsonMode && (
        <>
          <input type="text" onChange={OnchngeFn} name="permitName" placeholder="Permit Name for JSON (e.g. Sign)" className="border border-zinc-200 rounded-md p-2 w-80" />
          <select name="useAi" value={String(data.useAi === true || data.useAi === "true")} onChange={(e) => setdata({ ...data, useAi: e.target.value === "true" })} className="border border-zinc-200 rounded-md p-2 w-80">
            <option value="false">Export Engine: Fast (No AI - Recommended)</option>
            <option value="true">Export Engine: Use AI (Custom Prompt)</option>
          </select>
          <select name="appStatus" value={data.appStatus || ""} onChange={OnchngeFn} className="border border-zinc-200 rounded-md p-2 w-80">
            <option value="">Appl. Status: Auto (Permit Issued first)</option>
            <option value="Permit Issued">Permit Issued</option>
            <option value="Pending">Pending</option>
            <option value="Fee Paid">Fee Paid</option>
            <option value="Ready For Payment">Ready For Payment</option>
            <option value="Waiting for Signoff">Waiting for Signoff</option>
            <option value="Waiting for Additional Info">Waiting for Additional Info</option>
            <option value="Need CSL email Response">Need CSL email Response</option>
            <option value="Need Owners email Response">Need Owners email Response</option>
            <option value="Need Owner and CSL email Responses">Need Owner and CSL email Responses</option>
            <option value="Final Inspection">Final Inspection</option>
            <option value="Complete">Complete</option>
            <option value="CO Issued">CO Issued</option>
            <option value="Certificate Issued">Certificate Issued</option>
            <option value="Permit Denied">Permit Denied</option>
            <option value="Reopened">Reopened</option>
            <option value="Expired">Expired</option>
            <option value="Due for Renewal">Due for Renewal</option>
            <option value="All">All (Any Status)</option>
          </select>
        </>
      )}
      <input
        type="text"
        onChange={OnchngeFn}
        name="prompt"
        placeholder={isJsonMode ? "Enter JSON prompt / instructions (optional)" : "Enter AI prompt (automation or general task)"}
        className="border border-zinc-200 rounded-md p-2 w-80"
      />

      <div className="flex flex-wrap justify-center gap-2">
        <button onClick={handleSubmit} disabled={loading} className="border border-zinc-300 rounded-md px-4 py-2">
          {activeAction === "test" ? "Running..." : isJsonMode ? "Test AI (JSON)" : "Test AI (Other)"}
        </button>
        {isJsonMode && (
          <>
            <button onClick={handleExportFormJson} disabled={loading} className="border border-zinc-300 rounded-md px-4 py-2">
              {activeAction === "export-form" ? "Exporting Form..." : "Export Form JSON"}
            </button>
            <button onClick={handleExportFullJson} disabled={loading} className="border border-zinc-300 rounded-md px-4 py-2">
              {activeAction === "export-full" ? "Exporting Full..." : "Export Full JSON (With Transaction)"}
            </button>
          </>
        )}
      </div>

      {progress && (
        <div className="w-80 flex flex-col gap-1">
          <div className="flex justify-between text-xs">
            <span>{toDisplayText(progress.message)}</span>
            <span className="font-semibold">{progress.percent}%</span>
          </div>
          <div className="w-full h-2 bg-zinc-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${progress.state === "failed" ? "bg-red-500" : "bg-blue-600"}`}
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {error && <p className="text-red-500 text-sm">{toDisplayText(error)}</p>}

      {result?.aiSummary && (
        <div className="w-full max-w-3xl border border-zinc-200 rounded-md p-3 text-sm bg-white dark:bg-zinc-900 whitespace-pre-wrap">
          {toDisplayText(result.aiSummary)}
        </div>
      )}

      {result?.workflowJson && (
        <div className="w-full max-w-3xl flex flex-col gap-2 mt-4">
          <div className="flex items-center justify-between text-sm">
            <span>
              Saved: {toDisplayText(result.filePath || result.exportedFilePath)}
              {result.meta
                ? ` (${result.meta.sectionCount} sections, ${result.meta.fieldCount} fields, ${result.meta.generatedBy}${result.meta.backOfficeIncluded ? ", with transactions" : ", form only"})`
                : ""}
            </span>
            <button onClick={handleDownloadJson} className="border border-zinc-300 rounded-md px-3 py-1">
              Download JSON
            </button>
          </div>
          <pre className="max-h-96 overflow-auto border border-zinc-200 rounded-md p-3 text-xs bg-white dark:bg-zinc-900">
            {JSON.stringify(result.workflowJson, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
