import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  FileAudio2,
  LoaderCircle,
  Mic,
  RefreshCw,
  Search,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { auth } from "../../../config/firebase";

const CONFIGURED_API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const API_ORIGIN = CONFIGURED_API_URL.replace(/\/api\/?$/, "").replace(/\/$/, "");
const API_ROOT = `${API_ORIGIN}/api`;
const PAGE_SIZE = 8;
const EMPTY_STATS = {
  totalVoiceNotes: 0,
  totalDurationSeconds: 0,
  thisWeek: 0,
  completed: 0,
  processing: 0,
  failed: 0,
  activeWriters: 0,
  totalListeningSeconds: 0,
};

function numberText(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function formatDuration(seconds, compact = false) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const remainingSeconds = value % 60;
  if (compact) {
    if (hours > 0) return `${hours} hr${hours === 1 ? "" : "s"}${minutes ? ` ${minutes} min` : ""}`;
    if (minutes > 0) return `${minutes} min`;
    return `${remainingSeconds} sec`;
  }
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

function dateText(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return `Today · ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
  if (date.toDateString() === yesterday.toDateString()) return `Yesterday · ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function audioSource(audioUrl) {
  if (!audioUrl) return "";
  if (/^https?:\/\//i.test(audioUrl)) return audioUrl;
  return `${API_ORIGIN}${audioUrl.startsWith("/") ? "" : "/"}${audioUrl}`;
}

function statusStyle(status) {
  const normalized = String(status || "processing").toLowerCase();
  if (normalized === "completed") return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (normalized === "failed") return "bg-rose-50 text-rose-700 ring-rose-200";
  return "bg-amber-50 text-amber-700 ring-amber-200";
}

function StatCard({ title, value, subtitle, icon: Icon, tone = "violet" }) {
  const tones = {
    violet: "bg-violet-50 text-violet-600",
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        </div>
        <span className={`rounded-lg p-2 ${tones[tone] || tones.violet}`}><Icon size={19} /></span>
      </div>
    </div>
  );
}

function ErrorNotice({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">
      <AlertCircle size={20} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Voice Notes data load nahi hua</p>
        <p className="mt-1 break-words text-sm">{message}</p>
      </div>
      <button onClick={onRetry} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-sm font-semibold hover:bg-rose-100">Retry</button>
    </div>
  );
}

function DetailModal({ voiceNote, loading, error, onClose, onExport }) {
  if (!voiceNote) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="max-h-[88vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 p-5">
          <div className="flex min-w-0 items-start gap-3">
            <div className="rounded-xl bg-violet-50 p-3 text-violet-600"><Mic size={22} /></div>
            <div className="min-w-0">
              <h2 className="break-words text-lg font-bold text-slate-900">{voiceNote.title || "Untitled recording"}</h2>
              <p className="mt-1 text-sm text-slate-500">{voiceNote.studentName || "Unknown student"} · {voiceNote.category || "Other"}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close details"><X size={19} /></button>
        </div>
        <div className="max-h-[calc(88vh-82px)] space-y-5 overflow-y-auto p-5">
          {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-slate-500"><LoaderCircle size={20} className="animate-spin" /> Loading transcript and summary…</div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Status</p><p className="mt-1 font-semibold capitalize text-slate-800">{voiceNote.status || "processing"}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Recording duration</p><p className="mt-1 font-semibold text-slate-800">{formatDuration(voiceNote.durationSeconds)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Created</p><p className="mt-1 font-semibold text-slate-800">{dateText(voiceNote.createdAt)}</p></div>
              </div>
              {voiceNote.audioUrl && <div><h3 className="mb-2 text-sm font-semibold text-slate-800">Recording</h3><audio controls preload="none" className="w-full" src={audioSource(voiceNote.audioUrl)}>Audio playback is not supported by this browser.</audio></div>}
              {voiceNote.errorMessage && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{voiceNote.errorMessage}</p>}
              <section><h3 className="mb-2 text-sm font-semibold text-slate-800">AI summary / answer</h3><div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700">{voiceNote.summary || "No summary saved for this recording."}</div></section>
              {Array.isArray(voiceNote.keyPoints) && voiceNote.keyPoints.length > 0 && <section><h3 className="mb-2 text-sm font-semibold text-slate-800">Key points</h3><ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{voiceNote.keyPoints.map((point, index) => <li key={`${index}-${point}`}>{point}</li>)}</ul></section>}
              <section><h3 className="mb-2 text-sm font-semibold text-slate-800">Transcript</h3><div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-6 text-slate-700">{voiceNote.transcript || "No transcript saved for this recording."}</div></section>
              <div className="flex flex-wrap justify-end gap-2"><button onClick={onExport} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"><Download size={16} /> Export details (.txt)</button><button onClick={onClose} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">Close</button></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AdminVoiceNotes() {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [voiceNotes, setVoiceNotes] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedVoiceNote, setSelectedVoiceNote] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => onAuthStateChanged(auth, (user) => { setFirebaseUser(user || null); setAuthReady(true); }), []);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); setSearch(searchInput.trim()); }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(async (isRefresh = false) => {
    if (!firebaseUser) return;
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError("");
    setNotice("");
    try {
      const token = await firebaseUser.getIdToken();
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), search, status });
      const response = await fetch(`${API_ROOT}/admin/voice-notes?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || `Request failed (${response.status})`);
      setVoiceNotes(Array.isArray(body.voiceNotes) ? body.voiceNotes : []);
      setStats({ ...EMPTY_STATS, ...(body.stats || {}) });
      setPagination(body.pagination || { page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
    } catch (requestError) {
      setError(requestError.message || "Failed to load voice notes.");
      setVoiceNotes([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [firebaseUser, page, search, status, refreshKey]);

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) { setLoading(false); setError("Admin Portal mein login karein, phir Voice Notes data load hoga."); return; }
    loadData(false);
  }, [authReady, firebaseUser, loadData]);

  const getAuthorizedJson = useCallback(async (url, options = {}) => {
    if (!firebaseUser) throw new Error("Please sign in again.");
    const token = await firebaseUser.getIdToken();
    const response = await fetch(`${API_ROOT}${url}`, {
      ...options,
      headers: { Authorization: `Bearer ${token}`, ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) },
      cache: "no-store",
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || `Request failed (${response.status})`);
    return body;
  }, [firebaseUser]);

  const openDetails = useCallback(async (voiceNote) => {
    setSelectedVoiceNote({ ...voiceNote, transcript: "", summary: "", keyPoints: [] });
    setDetailLoading(true);
    setDetailError("");
    try {
      const body = await getAuthorizedJson(`/admin/voice-notes/${encodeURIComponent(voiceNote.id)}`);
      setSelectedVoiceNote(body.voiceNote || null);
      if (!body.voiceNote) setDetailError("Voice-note detail response empty hai.");
    } catch (requestError) {
      setDetailError(requestError.message || "Could not load voice-note details.");
    } finally {
      setDetailLoading(false);
    }
  }, [getAuthorizedJson]);

  const deleteVoiceNote = useCallback(async (voiceNote) => {
    const confirmed = window.confirm(`Delete recording "${voiceNote.title}"? This removes the saved voice-note record and its audio file, if present.`);
    if (!confirmed) return;
    setDeletingId(voiceNote.id);
    setError("");
    setNotice("");
    try {
      const body = await getAuthorizedJson(`/admin/voice-notes/${encodeURIComponent(voiceNote.id)}`, { method: "DELETE" });
      setNotice(body.message || "Voice note deleted successfully.");
      if (selectedVoiceNote?.id === voiceNote.id) setSelectedVoiceNote(null);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setError(requestError.message || "Could not delete voice note.");
    } finally {
      setDeletingId("");
    }
  }, [getAuthorizedJson, selectedVoiceNote]);

  const exportDetails = useCallback(() => {
    if (!selectedVoiceNote) return;
    const content = [
      selectedVoiceNote.title || "Untitled recording",
      `Student: ${selectedVoiceNote.studentName || "Unknown"}`,
      `Student email: ${selectedVoiceNote.studentEmail || ""}`,
      `Category: ${selectedVoiceNote.category || "Other"}`,
      `Status: ${selectedVoiceNote.status || "unknown"}`,
      `Duration: ${formatDuration(selectedVoiceNote.durationSeconds)}`,
      `Created: ${dateText(selectedVoiceNote.createdAt)}`,
      "",
      "SUMMARY",
      selectedVoiceNote.summary || "No summary saved.",
      "",
      "KEY POINTS",
      ...(selectedVoiceNote.keyPoints || []).map((point) => `- ${point}`),
      "",
      "TRANSCRIPT",
      selectedVoiceNote.transcript || "No transcript saved.",
    ].join("\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${String(selectedVoiceNote.title || "voice-note").replace(/[^a-z0-9-_]+/gi, "_").slice(0, 80)}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [selectedVoiceNote]);

  const rangeText = useMemo(() => {
    if (!pagination.total) return "No voice notes found";
    const start = (page - 1) * PAGE_SIZE + 1;
    const end = Math.min(page * PAGE_SIZE, pagination.total);
    return `Showing ${numberText(start)}–${numberText(end)} of ${numberText(pagination.total)} recordings`;
  }, [page, pagination.total]);

  return (
    <div className="min-h-full bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-violet-50 p-3 text-violet-600"><Mic size={22} /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.22em] text-violet-600">AI StudyMate Admin Portal</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Voice Notes</h1>
              <p className="mt-1 text-sm text-slate-500">Monitor student voice recordings, transcripts and revision material.</p>
            </div>
          </div>
          <button onClick={() => { setRefreshKey((value) => value + 1); }} disabled={refreshing} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> Refresh data
          </button>
        </div>

        <ErrorNotice message={error} onRetry={() => { setRefreshKey((value) => value + 1); }} />
        {notice && <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss notice"><X size={16} /></button></div>}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard title="Voice Notes" value={loading ? "—" : numberText(stats.totalVoiceNotes)} subtitle={`${numberText(stats.completed)} completed · ${numberText(stats.processing)} processing · ${numberText(stats.failed)} failed`} icon={Mic} tone="violet" />
          <StatCard title="Total Duration" value={loading ? "—" : formatDuration(stats.totalDurationSeconds, true)} subtitle={`${formatDuration(stats.totalListeningSeconds, true)} total listening time logged`} icon={Clock3} tone="blue" />
          <StatCard title="This Week" value={loading ? "—" : numberText(stats.thisWeek)} subtitle={`${numberText(stats.activeWriters)} students recorded in the last 30 days`} icon={CalendarDays} tone="green" />
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search student, recording, category..." className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
            </div>
            <select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-violet-400">
              <option value="all">All Status</option><option value="completed">Completed</option><option value="processing">Processing</option><option value="failed">Failed</option>
            </select>
          </div>

          <div className="border-b border-slate-100 px-4 py-3"><h2 className="font-semibold text-slate-900">Recent Voice Notes</h2><p className="mt-1 text-xs text-slate-500">Latest recordings saved by students</p></div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><LoaderCircle size={20} className="animate-spin" /> Loading voice notes from MongoDB…</div>
          ) : voiceNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="rounded-2xl bg-slate-100 p-4 text-slate-400"><FileAudio2 size={26} /></div>
              <h3 className="mt-4 font-semibold text-slate-900">No voice notes found</h3>
              <p className="mt-1 max-w-md text-sm text-slate-500">Database mein matching recording nahi mili. Search clear karein ya status filter badlein.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {voiceNotes.map((note) => (
                <div key={note.id} className="flex flex-col gap-3 p-4 transition hover:bg-slate-50/70 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <div className="rounded-xl bg-purple-50 p-3 text-purple-600"><Mic size={19} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><h3 className="break-words font-semibold text-slate-900">{note.title || "Untitled recording"}</h3><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ring-inset ${statusStyle(note.status)}`}>{note.status || "processing"}</span></div>
                      <p className="mt-1 text-sm text-slate-500">{note.studentName || "User record not found"}{note.studentEmail ? ` · ${note.studentEmail}` : ""}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500"><span>{note.category || "Other"}</span>{note.originalName && <span className="max-w-56 truncate">{note.originalName}</span>}<span>{dateText(note.createdAt)}</span>{note.fileSize > 0 && <span>{(note.fileSize / (1024 * 1024)).toFixed(2)} MB</span>}</div>
                      {note.audioUrl ? <div className="mt-3 max-w-xl"><audio controls preload="none" className="h-9 w-full" src={audioSource(note.audioUrl)}>Audio playback is not supported by this browser.</audio></div> : <p className="mt-2 text-xs text-amber-700">Audio file URL is missing.</p>}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 lg:justify-end">
                    <span className="min-w-16 text-right text-xs text-slate-500">{formatDuration(note.durationSeconds)}</span>
                    <button onClick={() => openDetails(note)} title="View transcript and summary" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-violet-50 hover:text-violet-700"><Eye size={17} /></button>
                    <button onClick={() => deleteVoiceNote(note)} disabled={deletingId === note.id} title="Delete recording" className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50">{deletingId === note.id ? <LoaderCircle size={17} className="animate-spin" /> : <Trash2 size={17} />}</button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center">
            <span>{rangeText}</span>
            <div className="flex items-center gap-2"><button onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={!pagination.hasPreviousPage || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={15} /> Previous</button><span>Page {pagination.page || page} / {pagination.pages || 1}</span><button onClick={() => setPage((value) => value + 1)} disabled={!pagination.hasNextPage || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight size={15} /></button></div>
          </div>
        </div>
      </div>
      <DetailModal voiceNote={selectedVoiceNote} loading={detailLoading} error={detailError} onClose={() => setSelectedVoiceNote(null)} onExport={exportDetails} />
    </div>
  );
}
