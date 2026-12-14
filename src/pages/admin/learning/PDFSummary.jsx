import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileText,
  FileWarning,
  LoaderCircle,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { auth } from "../../../config/firebase";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");
const PAGE_SIZE = 10;

function formatBytes(value = 0) {
  const bytes = Number(value) || 0;
  if (bytes < 1) return "—";
  const units = ["B", "KB", "MB", "GB"];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay) return `Today, ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday, ${date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  return date.toLocaleString([], { year: "numeric", month: "short", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function StatusPill({ status }) {
  const normalized = String(status || "processing").toLowerCase();
  const styles = {
    completed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    processing: "bg-amber-50 text-amber-700 ring-amber-200",
    failed: "bg-rose-50 text-rose-700 ring-rose-200",
  };
  const label = normalized.charAt(0).toUpperCase() + normalized.slice(1);
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[normalized] || styles.processing}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{label}</span>;
}

function StatCard({ title, value, subtitle, icon: Icon, tone = "blue" }) {
  const tones = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    rose: "bg-rose-50 text-rose-600",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        <span className={`rounded-lg p-2 ${tones[tone] || tones.blue}`}><Icon size={19} /></span>
      </div>
    </div>
  );
}

export default function PDFSummary() {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [summaries, setSummaries] = useState([]);
  const [stats, setStats] = useState({ totalSummaries: 0, completed: 0, processing: 0, failed: 0, completedPages: 0, totalStorageBytes: 0 });
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedSummary, setSelectedSummary] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [deletingId, setDeletingId] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user || null);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(async (isRefresh = false) => {
    if (!firebaseUser) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    setNotice("");

    try {
      const token = await firebaseUser.getIdToken();
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), search, status });
      const response = await fetch(`${API_BASE_URL}/api/admin/pdf-summaries?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || `Request failed (${response.status})`);
      setSummaries(Array.isArray(body.summaries) ? body.summaries : []);
      setStats(body.stats || { totalSummaries: 0, completed: 0, processing: 0, failed: 0, completedPages: 0, totalStorageBytes: 0 });
      setPagination(body.pagination || { page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
    } catch (e) {
      setError(e.message || "PDF Summary data load nahi hua.");
      setSummaries([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [firebaseUser, page, search, status, refreshKey]);

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      setLoading(false);
      setError("Admin portal mein login karein, phir PDF Summary data load hoga.");
      return;
    }
    loadData(false);
  }, [authReady, firebaseUser, loadData]);

  const getAuthorizedJson = useCallback(async (url, options = {}) => {
    if (!firebaseUser) throw new Error("Please sign in again.");
    const token = await firebaseUser.getIdToken();
    const response = await fetch(`${API_BASE_URL}${url}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {}),
      },
      cache: "no-store",
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || `Request failed (${response.status})`);
    return body;
  }, [firebaseUser]);

  const openSummary = async (row) => {
    setSelectedSummary(null);
    setDetailError("");
    setDetailLoading(true);
    try {
      const body = await getAuthorizedJson(`/api/admin/pdf-summaries/${encodeURIComponent(row.id)}`);
      setSelectedSummary(body.summary || null);
    } catch (e) {
      setDetailError(e.message || "Summary details load nahi hue.");
    } finally {
      setDetailLoading(false);
    }
  };

  const downloadSummary = async (row) => {
    setNotice("");
    setError("");
    try {
      const body = await getAuthorizedJson(`/api/admin/pdf-summaries/${encodeURIComponent(row.id)}`);
      const item = body.summary;
      if (!item || !String(item.summary || "").trim()) {
        throw new Error(item?.status === "processing" ? "PDF abhi process ho raha hai; summary ready hone par download karein." : "Is record ke liye generated summary available nahi hai.");
      }
      const text = [
        `AI StudyMate — PDF Summary`,
        `File: ${item.originalName || "Untitled PDF"}`,
        `Student: ${item.studentName || "Unknown user"} ${item.studentEmail ? `(${item.studentEmail})` : ""}`,
        `Status: ${item.status || "unknown"}`,
        `Pages: ${item.pages || 0}`,
        `Created: ${formatDate(item.createdAt)}`,
        "",
        "SUMMARY",
        String(item.summary || ""),
        "",
        "KEY TOPICS",
        ...(Array.isArray(item.keyTopics) && item.keyTopics.length ? item.keyTopics.map((topic, i) => `${i + 1}. ${topic}`) : ["No key topics recorded."]),
        "",
        "IMPORTANT POINTS",
        ...(Array.isArray(item.importantPoints) && item.importantPoints.length ? item.importantPoints.map((point, i) => `${i + 1}. ${point}`) : ["No important points recorded."]),
      ].join("\n");
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `${String(item.originalName || "pdf-summary").replace(/\.pdf$/i, "")}.summary.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      setNotice("Generated summary TXT file download ho gaya. Original uploaded PDF database schema mein stored nahi hai.");
    } catch (e) {
      setError(e.message || "Summary download nahi ho saka.");
    }
  };

  const deleteSummary = async (row) => {
    const ok = window.confirm(`Delete saved summary record for “${row.originalName}”? The existing schema stores the summary record, not the uploaded original PDF file.`);
    if (!ok) return;
    setDeletingId(row.id);
    setError("");
    setNotice("");
    try {
      await getAuthorizedJson(`/api/admin/pdf-summaries/${encodeURIComponent(row.id)}`, { method: "DELETE" });
      setNotice("PDF summary record deleted successfully.");
      setRefreshKey((v) => v + 1);
    } catch (e) {
      setError(e.message || "Record delete nahi hua.");
    } finally {
      setDeletingId("");
    }
  };

  const retry = () => {
    if (loading || refreshing) return;
    loadData(true);
  };

  return (
    <div className="min-h-full bg-slate-50/70 px-4 py-6 md:px-7 lg:px-10">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-indigo-50 p-3 text-indigo-600"><FileText size={23} /></div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">Learning management</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">PDF Summary</h1>
              <p className="mt-1 text-sm text-slate-500">Monitor generated PDF summaries and processing activity.</p>
            </div>
          </div>
          <button onClick={retry} disabled={loading || refreshing} className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> Refresh data
          </button>
        </div>

        {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1"><p className="font-semibold">PDF Summary data load nahi hua</p><p className="mt-1 text-sm">{error}</p><p className="mt-2 break-all text-xs text-rose-700">API: {API_BASE_URL}/api/admin/pdf-summaries</p></div>
          <button onClick={retry} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-sm font-medium">Retry</button>
        </div>}
        {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={18} className="shrink-0" />{notice}</div>}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="Total Summaries" value={loading ? "—" : Number(stats.totalSummaries || 0).toLocaleString()} subtitle="All saved PDF records" icon={FileText} tone="blue" />
          <StatCard title="Completed" value={loading ? "—" : Number(stats.completed || 0).toLocaleString()} subtitle={`${Number(stats.completedPages || 0).toLocaleString()} processed pages`} icon={CheckCircle2} tone="green" />
          <StatCard title="Processing" value={loading ? "—" : Number(stats.processing || 0).toLocaleString()} subtitle="Currently processing" icon={Clock3} tone="amber" />
          <StatCard title="Failed" value={loading ? "—" : Number(stats.failed || 0).toLocaleString()} subtitle={`Stored size: ${formatBytes(stats.totalStorageBytes)}`} icon={FileWarning} tone="rose" />
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 md:flex-row md:items-center md:justify-between">
            <label className="relative block w-full md:max-w-md">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search student or file..." className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter PDF summary status" className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-indigo-400">
                <option value="all">All Status</option><option value="completed">Completed</option><option value="processing">Processing</option><option value="failed">Failed</option>
              </select>
              <button onClick={() => { setSearchInput(""); setSearch(""); setStatus("all"); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50">Reset</button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Student</th><th className="px-5 py-3">File</th><th className="px-5 py-3">Pages</th><th className="px-5 py-3">Size</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Created</th><th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && <tr><td colSpan={7} className="px-5 py-14 text-center text-slate-500"><span className="inline-flex items-center gap-2"><LoaderCircle size={18} className="animate-spin" />Loading real PDF records...</span></td></tr>}
                {!loading && summaries.map((row) => (
                  <tr key={row.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-4"><div className="font-semibold text-slate-800">{row.studentName || "Unknown user"}</div><div className="mt-1 text-xs text-slate-500">{row.studentEmail || row.userId || "No linked user record"}</div></td>
                    <td className="px-5 py-4"><div className="flex max-w-[320px] items-center gap-2.5"><span className="rounded-lg bg-blue-50 p-2 text-blue-600"><FileText size={17} /></span><div className="min-w-0"><p className="truncate font-medium text-slate-700" title={row.originalName}>{row.originalName}</p>{row.errorMessage && <p className="mt-1 max-w-[260px] truncate text-xs text-rose-600" title={row.errorMessage}>{row.errorMessage}</p>}</div></div></td>
                    <td className="px-5 py-4 text-slate-600">{Number(row.pages || 0).toLocaleString()}</td>
                    <td className="px-5 py-4 text-slate-600">{formatBytes(row.fileSize)}</td>
                    <td className="px-5 py-4"><StatusPill status={row.status} /></td>
                    <td className="px-5 py-4 text-slate-600">{formatDate(row.createdAt)}</td>
                    <td className="px-5 py-4"><div className="flex justify-end gap-1.5">
                      <button onClick={() => openSummary(row)} title="View generated summary" aria-label={`View ${row.originalName}`} className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"><Eye size={17} /></button>
                      <button onClick={() => downloadSummary(row)} disabled={!row.hasSummary || row.status !== "completed"} title="Download generated summary as TXT (not original PDF)" aria-label={`Download summary for ${row.originalName}`} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-30"><Download size={17} /></button>
                      <button onClick={() => deleteSummary(row)} disabled={deletingId === row.id} title="Delete summary record" aria-label={`Delete ${row.originalName}`} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40">{deletingId === row.id ? <LoaderCircle size={17} className="animate-spin" /> : <Trash2 size={17} />}</button>
                    </div></td>
                  </tr>
                ))}
                {!loading && summaries.length === 0 && <tr><td colSpan={7} className="px-5 py-14 text-center"><div className="mx-auto flex max-w-md flex-col items-center"><span className="rounded-full bg-slate-100 p-3 text-slate-500"><FileText size={22} /></span><p className="mt-3 font-semibold text-slate-800">No PDF summary records found</p><p className="mt-1 text-sm text-slate-500">Search/filter change karein ya student side se PDF summary generate karne ke baad refresh karein.</p></div></td></tr>}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>{loading ? "Loading records..." : `Showing ${summaries.length ? (page - 1) * PAGE_SIZE + 1 : 0}–${(page - 1) * PAGE_SIZE + summaries.length} of ${Number(pagination.total || 0).toLocaleString()} records`}</p>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button disabled={loading || page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} /> Previous</button>
              <span className="min-w-16 text-center text-xs">Page {page} / {Math.max(1, pagination.pages || 1)}</span>
              <button disabled={loading || !pagination.hasNextPage} onClick={() => setPage((p) => p + 1)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight size={16} /></button>
            </div>
          </div>
        </div>
        <p className="flex items-start gap-2 text-xs text-slate-500"><CalendarClock size={15} className="mt-0.5 shrink-0" />Data is read from MongoDB. The existing PdfSummary schema stores metadata and generated summary text, but does not save the original uploaded PDF path; Download exports the generated summary as a TXT file.</p>
      </div>

      {(detailLoading || selectedSummary || detailError) && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" role="dialog" aria-modal="true" aria-label="PDF summary details">
        <div className="max-h-[88vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
            <div className="flex items-start gap-3"><span className="rounded-lg bg-blue-50 p-2 text-blue-600"><FileText size={19} /></span><div><h2 className="font-bold text-slate-900">Generated PDF Summary</h2><p className="mt-1 text-sm text-slate-500">{selectedSummary?.originalName || "Loading details..."}</p></div></div>
            <button onClick={() => { setSelectedSummary(null); setDetailError(""); }} aria-label="Close summary details" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19} /></button>
          </div>
          <div className="max-h-[calc(88vh-76px)] overflow-y-auto px-5 py-5">
            {detailLoading && <div className="flex items-center justify-center gap-2 py-14 text-slate-500"><LoaderCircle size={20} className="animate-spin" />Loading summary...</div>}
            {!detailLoading && detailError && <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{detailError}</div>}
            {!detailLoading && selectedSummary && <div className="space-y-5">
              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3"><div><p className="text-xs text-slate-500">Student</p><p className="mt-1 font-semibold text-slate-800">{selectedSummary.studentName}</p><p className="text-xs text-slate-500">{selectedSummary.studentEmail}</p></div><div><p className="text-xs text-slate-500">Status</p><div className="mt-1"><StatusPill status={selectedSummary.status} /></div></div><div><p className="text-xs text-slate-500">Pages / file size</p><p className="mt-1 font-semibold text-slate-800">{selectedSummary.pages} pages · {formatBytes(selectedSummary.fileSize)}</p><p className="text-xs text-slate-500">{formatDate(selectedSummary.createdAt)}</p></div></div>
              <section><h3 className="font-semibold text-slate-900">Summary</h3><div className="mt-2 whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">{selectedSummary.summary || (selectedSummary.status === "processing" ? "Summary is still processing." : "No generated summary is saved for this record.")}</div></section>
              <section><h3 className="font-semibold text-slate-900">Key Topics</h3>{selectedSummary.keyTopics?.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{selectedSummary.keyTopics.map((topic, i) => <li key={`${i}-${topic}`}>{topic}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No key topics saved.</p>}</section>
              <section><h3 className="font-semibold text-slate-900">Important Points</h3>{selectedSummary.importantPoints?.length ? <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">{selectedSummary.importantPoints.map((point, i) => <li key={`${i}-${point}`}>{point}</li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No important points saved.</p>}</section>
              {selectedSummary.errorMessage && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">Processing error: {selectedSummary.errorMessage}</div>}
            </div>}
          </div>
        </div>
      </div>}
    </div>
  );
}
