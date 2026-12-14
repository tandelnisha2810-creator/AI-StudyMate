import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Heart,
  LoaderCircle,
  NotebookPen,
  Pin,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
  Download,
} from "lucide-react";
import { auth } from "../../../config/firebase";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");
const PAGE_SIZE = 9;
const EMPTY_STATS = { totalNotes: 0, createdThisWeek: 0, activeWriters: 0, totalWords: 0 };

function numberText(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function dateText(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function initials(name = "") {
  return String(name).trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase() || "").join("") || "U";
}

function StatCard({ title, value, subtitle, icon: Icon, tone = "violet" }) {
  const tones = {
    violet: "bg-violet-50 text-violet-600",
    green: "bg-emerald-50 text-emerald-600",
    purple: "bg-purple-50 text-purple-600",
    blue: "bg-blue-50 text-blue-600",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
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
        <p className="font-semibold">Notes data load nahi hua</p>
        <p className="mt-1 text-sm">{message}</p>
      </div>
      {onRetry && <button onClick={onRetry} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-sm font-semibold hover:bg-rose-100">Retry</button>}
    </div>
  );
}

export default function AdminNotes() {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [notes, setNotes] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedNote, setSelectedNote] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [notice, setNotice] = useState("");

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
      const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), search });
      const response = await fetch(`${API_BASE_URL}/api/admin/notes?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || `Request failed (${response.status})`);
      setNotes(Array.isArray(body.notes) ? body.notes : []);
      setStats({ ...EMPTY_STATS, ...(body.stats || {}) });
      setPagination(body.pagination || { page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
    } catch (requestError) {
      setError(requestError.message || "Failed to load notes.");
      setNotes([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [firebaseUser, page, search, refreshKey]);

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      setLoading(false);
      setError("Admin Portal mein login karein, phir Notes data load hoga.");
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

  const openNote = useCallback(async (note) => {
    setSelectedNote({ ...note, content: "" });
    setDetailLoading(true);
    setDetailError("");
    try {
      const body = await getAuthorizedJson(`/api/admin/notes/${encodeURIComponent(note.id)}`);
      setSelectedNote(body.note || null);
      if (!body.note) setDetailError("Note detail response empty hai.");
    } catch (requestError) {
      setDetailError(requestError.message || "Could not load note details.");
    } finally {
      setDetailLoading(false);
    }
  }, [getAuthorizedJson]);

  const deleteNote = useCallback(async (note) => {
    const confirmed = window.confirm(`Delete note "${note.title}"? This removes the saved note record from MongoDB.`);
    if (!confirmed) return;
    setDeletingId(note.id);
    setError("");
    setNotice("");
    try {
      const body = await getAuthorizedJson(`/api/admin/notes/${encodeURIComponent(note.id)}`, { method: "DELETE" });
      setNotice(body.message || "Note deleted successfully.");
      if (selectedNote?.id === note.id) setSelectedNote(null);
      setRefreshKey((key) => key + 1);
    } catch (requestError) {
      setError(requestError.message || "Could not delete note.");
    } finally {
      setDeletingId("");
    }
  }, [getAuthorizedJson, selectedNote]);

  const exportNote = useCallback(() => {
    if (!selectedNote) return;
    const text = [
      selectedNote.title || "Untitled note",
      `Student: ${selectedNote.studentName || "Unknown"}`,
      `Category: ${selectedNote.category || "Other"}`,
      `Topic: ${selectedNote.topic || ""}`,
      `Language: ${selectedNote.language || "English"}`,
      "",
      selectedNote.content || "",
    ].join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${String(selectedNote.title || "note").replace(/[^a-z0-9-_]+/gi, "_").slice(0, 80)}.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }, [selectedNote]);

  const rangeText = useMemo(() => {
    if (!pagination.total) return "No notes found";
    const start = (page - 1) * PAGE_SIZE + 1;
    const end = Math.min(page * PAGE_SIZE, pagination.total);
    return `Showing ${start}–${end} of ${numberText(pagination.total)} notes`;
  }, [page, pagination.total]);

  return (
    <div className="min-h-full bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-violet-50 p-3 text-violet-600"><NotebookPen size={22} /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-600">AI StudyMate Admin Portal</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">Notes</h1>
              <p className="mt-1 text-sm text-slate-500">Manage student-created study notes and saved learning material.</p>
            </div>
          </div>
          <button onClick={() => setRefreshKey((key) => key + 1)} disabled={refreshing || loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> Refresh data
          </button>
        </div>

        <ErrorNotice message={error} onRetry={() => setRefreshKey((key) => key + 1)} />
        {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard title="Total Notes" value={loading ? "—" : numberText(stats.totalNotes)} subtitle="All saved note records" icon={NotebookPen} tone="violet" />
          <StatCard title="Created This Week" value={loading ? "—" : numberText(stats.createdThisWeek)} subtitle="Since the start of this week" icon={CalendarDays} tone="green" />
          <StatCard title="Active Writers" value={loading ? "—" : numberText(stats.activeWriters)} subtitle="Students with notes in the last 30 days" icon={Users} tone="purple" />
          <StatCard title="Saved Words" value={loading ? "—" : numberText(stats.totalWords)} subtitle="Sum of saved wordCount fields" icon={FileText} tone="blue" />
        </div>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-4">
            <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 focus-within:border-violet-300 focus-within:ring-2 focus-within:ring-violet-100">
              <Search size={17} className="shrink-0 text-slate-400" />
              <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search notes, topic, category or student..." className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400" />
              {searchInput && <button onClick={() => setSearchInput("")} aria-label="Clear search" className="text-slate-400 hover:text-slate-700"><X size={16} /></button>}
            </label>
          </div>

          {loading ? (
            <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-500"><LoaderCircle size={20} className="animate-spin" /> Loading notes from MongoDB...</div>
          ) : notes.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
              <div className="rounded-full bg-slate-100 p-4 text-slate-400"><NotebookPen size={25} /></div>
              <p className="mt-3 font-semibold text-slate-800">No notes found</p>
              <p className="mt-1 max-w-md text-sm text-slate-500">Database mein matching note nahi mila. Search clear karke dobara try karein.</p>
            </div>
          ) : (
            <div className="p-4">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {notes.map((note) => (
                  <article key={note.id} className="flex min-h-52 flex-col rounded-xl border border-slate-200 bg-white p-4 transition hover:border-violet-200 hover:shadow-sm">
                    <div className="flex items-start justify-between gap-2">
                      <div className="rounded-lg bg-violet-50 p-2 text-violet-600"><NotebookPen size={18} /></div>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <span className="max-w-28 truncate rounded-full bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700">{note.category || "Other"}</span>
                        {note.isPinned && <span title="Pinned" className="rounded-full bg-amber-50 p-1.5 text-amber-600"><Pin size={13} /></span>}
                        {note.isFavorite && <span title="Favorite" className="rounded-full bg-rose-50 p-1.5 text-rose-600"><Heart size={13} /></span>}
                      </div>
                    </div>
                    <h2 className="mt-3 line-clamp-2 text-base font-semibold text-slate-900" title={note.title}>{note.title || "Untitled note"}</h2>
                    <p className="mt-1 truncate text-xs text-slate-500">{note.topic || "No topic"}</p>
                    <div className="mt-3 flex items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-500 text-[10px] font-bold text-white">{initials(note.studentName)}</div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-700">{note.studentName || "Unknown student"}</p>
                        <p className="truncate text-xs text-slate-400">{note.studentEmail || "Student record not found"}</p>
                      </div>
                    </div>
                    <div className="mt-auto flex items-end justify-between gap-3 border-t border-slate-100 pt-3 mt-4">
                      <div className="text-xs text-slate-500">
                        <p>Updated</p>
                        <p className="mt-0.5 font-medium text-slate-700">{dateText(note.updatedAt || note.createdAt)}</p>
                        <p className="mt-1">{numberText(note.wordCount)} words · {note.language || "English"}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button onClick={() => openNote(note)} title="View note" aria-label={`View ${note.title}`} className="rounded-lg p-2 text-slate-400 hover:bg-violet-50 hover:text-violet-600"><Eye size={17} /></button>
                        <button onClick={() => deleteNote(note)} disabled={deletingId === note.id} title="Delete note" aria-label={`Delete ${note.title}`} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50">{deletingId === note.id ? <LoaderCircle size={17} className="animate-spin" /> : <Trash2 size={17} />}</button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">{rangeText}</p>
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <button onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1 || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={15} /> Previous</button>
              <span className="min-w-16 text-center text-xs text-slate-500">Page {page} / {Math.max(1, pagination.pages || 1)}</span>
              <button onClick={() => setPage((value) => Math.min(pagination.pages || 1, value + 1))} disabled={page >= (pagination.pages || 1) || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight size={15} /></button>
            </div>
          </div>
        </section>
      </div>

      {selectedNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Note details" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedNote(null); }}>
          <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5">
              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap gap-2"><span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700">{selectedNote.category || "Other"}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">{selectedNote.language || "English"}</span></div>
                <h2 className="text-xl font-bold text-slate-900">{selectedNote.title || "Untitled note"}</h2>
                <p className="mt-1 text-sm text-slate-500">{selectedNote.studentName || "Unknown student"}{selectedNote.studentEmail ? ` · ${selectedNote.studentEmail}` : ""}</p>
              </div>
              <button onClick={() => setSelectedNote(null)} aria-label="Close note details" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={19} /></button>
            </div>
            <div className="overflow-y-auto p-5">
              {detailLoading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><LoaderCircle className="animate-spin" size={19} /> Loading note content...</div> : detailError ? <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{detailError}</div> : (
                <>
                  {selectedNote.topic && <p className="mb-4 text-sm text-slate-500">Topic: <span className="font-medium text-slate-700">{selectedNote.topic}</span></p>}
                  <div className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 text-sm leading-7 text-slate-700">{selectedNote.content || "This note has no saved content."}</div>
                  {Array.isArray(selectedNote.tags) && selectedNote.tags.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{selectedNote.tags.map((tag) => <span key={tag} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">#{tag}</span>)}</div>}
                </>
              )}
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-100 p-4 sm:flex-row sm:justify-between">
              <p className="self-center text-xs text-slate-400">{numberText(selectedNote.wordCount)} words · Updated {dateText(selectedNote.updatedAt || selectedNote.createdAt)}</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setSelectedNote(null)} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">Close</button>
                <button onClick={exportNote} disabled={detailLoading || Boolean(detailError)} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50"><Download size={16} /> Export TXT</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
