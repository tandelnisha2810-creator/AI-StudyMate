import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  ListTodo,
  RefreshCw,
  Search,
  Timer,
  X,
} from "lucide-react";
import { auth } from "../../../config/firebase";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");
const PAGE_SIZE = 6;
const EMPTY_STATS = {
  totalTasks: 0,
  activePlans: 0,
  completedTasks: 0,
  pendingTasks: 0,
  missedTasks: 0,
  overduePendingTasks: 0,
  needsAttention: 0,
  upcomingTasks: 0,
  completionRate: 0,
  totalPlannedMinutes: 0,
  completedPlannedMinutes: 0,
  priorityCounts: { high: 0, medium: 0, low: 0 },
};

function numberText(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function formatDuration(minutes) {
  const total = Math.max(0, Number(minutes || 0));
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours && mins) return `${hours}h ${mins}m`;
  if (hours) return `${hours}h`;
  return `${mins}m`;
}

function formatDate(value) {
  if (!value) return "No date";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function StatCard({ title, value, subtitle, icon: Icon, tone = "violet" }) {
  const tones = {
    violet: "bg-violet-50 text-violet-600",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    blue: "bg-blue-50 text-blue-600",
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
      <AlertCircle className="mt-0.5 shrink-0" size={20} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Study Planner data load nahi hua</p>
        <p className="mt-1 text-sm">{message}</p>
      </div>
      <button onClick={onRetry} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-sm font-semibold hover:bg-rose-100">Retry</button>
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    Completed: "bg-emerald-50 text-emerald-700",
    Pending: "bg-blue-50 text-blue-700",
    Missed: "bg-rose-50 text-rose-700",
  };
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[status] || "bg-slate-100 text-slate-700"}`}>{status || "Unknown"}</span>;
}

function PriorityBadge({ priority }) {
  const styles = {
    High: "bg-rose-50 text-rose-700",
    Medium: "bg-amber-50 text-amber-700",
    Low: "bg-slate-100 text-slate-600",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${styles[priority] || styles.Medium}`}><Flag size={12} />{priority || "Medium"}</span>;
}

export default function AdminStudyPlanner() {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [tasks, setTasks] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedTask, setSelectedTask] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user || null);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(async (signal) => {
    if (!firebaseUser) {
      setTasks([]);
      setSubjects([]);
      setStats(EMPTY_STATS);
      setError("Admin login session nahi mila. Logout karke dobara login karein.");
      setLoading(false);
      setRefreshing(false);
      return;
    }

    setError("");
    try {
      const token = await firebaseUser.getIdToken();
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        search,
        status: statusFilter,
        priority: priorityFilter,
      });
      const response = await fetch(`${API_BASE_URL}/api/admin/study-planner?${params.toString()}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
        signal,
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message || `Request failed (${response.status}).`);
      }
      setTasks(Array.isArray(payload.tasks) ? payload.tasks : []);
      setSubjects(Array.isArray(payload.subjects) ? payload.subjects : []);
      setStats({ ...EMPTY_STATS, ...(payload.stats || {}), priorityCounts: { ...EMPTY_STATS.priorityCounts, ...(payload.stats?.priorityCounts || {}) } });
      setPagination(payload.pagination || { page: 1, limit: PAGE_SIZE, total: 0, pages: 1, hasPreviousPage: false, hasNextPage: false });
    } catch (fetchError) {
      if (fetchError.name !== "AbortError") {
        setError(fetchError.message || "Study Planner data fetch failed.");
        setTasks([]);
        setSubjects([]);
        setStats(EMPTY_STATS);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [firebaseUser, page, search, statusFilter, priorityFilter]);

  useEffect(() => {
    if (!authReady) return undefined;
    const controller = new AbortController();
    setLoading(true);
    loadData(controller.signal);
    return () => controller.abort();
  }, [authReady, loadData, refreshKey]);

  const refresh = () => {
    setRefreshing(true);
    setRefreshKey((value) => value + 1);
  };

  const openTask = async (task) => {
    setSelectedTask(task);
    setDetailLoading(true);
    try {
      if (!firebaseUser) return;
      const token = await firebaseUser.getIdToken();
      const response = await fetch(`${API_BASE_URL}/api/admin/study-planner/${encodeURIComponent(task.id)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || `Request failed (${response.status}).`);
      if (payload.task) setSelectedTask(payload.task);
    } catch (detailError) {
      setError(detailError.message || "Task details load nahi hue.");
    } finally {
      setDetailLoading(false);
    }
  };

  const showingFrom = pagination.total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const showingTo = Math.min(page * PAGE_SIZE, pagination.total || 0);
  const completionLabel = `${Number(stats.completionRate || 0)}%`;

  const subjectRows = useMemo(() => subjects.slice(0, 6), [subjects]);

  return (
    <div className="min-h-full bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-violet-100 p-3 text-violet-600"><CalendarDays size={23} /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-violet-600">AI StudyMate Admin Portal</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">Study Planner</h1>
              <p className="mt-1 text-sm text-slate-500">Monitor real student tasks, completion status and deadlines.</p>
            </div>
          </div>
          <button onClick={refresh} disabled={refreshing} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />Refresh data
          </button>
        </div>

        <ErrorNotice message={error} onRetry={refresh} />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard title="Active Plans" value={numberText(stats.activePlans)} subtitle={`${numberText(stats.pendingTasks)} pending tasks`} icon={CalendarDays} tone="violet" />
          <StatCard title="Completion Rate" value={completionLabel} subtitle={`${numberText(stats.completedTasks)} of ${numberText(stats.totalTasks)} total tasks completed`} icon={CheckCircle2} tone="green" />
          <StatCard title="Needs Attention" value={numberText(stats.needsAttention)} subtitle={`${numberText(stats.missedTasks)} missed · ${numberText(stats.overduePendingTasks)} overdue pending`} icon={CalendarClock} tone="amber" />
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,0.8fr)]">
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                <div>
                  <h2 className="font-semibold text-slate-900">Student Study Tasks</h2>
                  <p className="mt-1 text-xs text-slate-500">Actual tasks saved by students in MongoDB</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <label className="relative block min-w-0 sm:w-64">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search student, subject, topic..." className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100" />
                  </label>
                  <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-400">
                    <option value="all">All statuses</option><option value="Pending">Pending</option><option value="Completed">Completed</option><option value="Missed">Missed</option>
                  </select>
                  <select value={priorityFilter} onChange={(event) => { setPriorityFilter(event.target.value); setPage(1); }} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-violet-400">
                    <option value="all">All priorities</option><option value="High">High</option><option value="Medium">Medium</option><option value="Low">Low</option>
                  </select>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="grid min-h-52 place-items-center text-sm text-slate-500"><span className="inline-flex items-center gap-2"><RefreshCw size={17} className="animate-spin" />Loading study tasks...</span></div>
            ) : tasks.length === 0 ? (
              <div className="grid min-h-56 place-items-center px-6 text-center">
                <div><div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-slate-100 text-slate-400"><ListTodo size={22} /></div><h3 className="mt-3 font-semibold text-slate-900">No study tasks found</h3><p className="mt-1 max-w-md text-sm text-slate-500">Database mein matching records nahi mile. Search clear karein ya students se Study Planner tasks create karwayein.</p></div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-2">
                {tasks.map((task) => (
                  <article key={task.id} className="rounded-xl border border-slate-200 p-4 transition hover:border-violet-200 hover:shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-500">{task.studentName}{task.studentEmail ? ` · ${task.studentEmail}` : ""}</p>
                        <h3 className="mt-1 line-clamp-2 font-semibold text-slate-900">{task.title}</h3>
                        <p className="mt-1 text-sm text-violet-700">{task.subject}{task.topic ? ` · ${task.topic}` : ""}</p>
                      </div>
                      <StatusBadge status={task.status} />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Scheduled date</p><p className="mt-1 text-sm font-semibold text-slate-800">{formatDate(task.date)}</p></div>
                      <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Scheduled time</p><p className="mt-1 text-sm font-semibold text-slate-800">{task.startTime || "—"}–{task.endTime || "—"}</p><p className="mt-0.5 text-xs text-slate-500">{formatDuration(task.scheduledMinutes)}</p></div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <PriorityBadge priority={task.priority} />
                      {task.deadline && <span className="text-xs text-slate-500">Deadline: {formatDate(task.deadline)}</span>}
                      <button onClick={() => openTask(task)} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">View details</button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
              <p>Showing {showingFrom}–{showingTo} of {numberText(pagination.total)} tasks</p>
              <div className="flex items-center gap-2">
                <button onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={!pagination.hasPreviousPage || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40"><ChevronLeft size={14} />Previous</button>
                <span>Page {pagination.page || page} / {pagination.pages || 1}</span>
                <button onClick={() => setPage((value) => value + 1)} disabled={!pagination.hasNextPage || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 disabled:opacity-40">Next<ChevronRight size={14} /></button>
              </div>
            </div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-semibold text-slate-900">Planner Overview</h2>
              <p className="mt-1 text-xs text-slate-500">System-wide task statuses</p>
              <div className="mt-4 space-y-4">
                {[{ label: "Completed", value: stats.completedTasks, color: "bg-emerald-500" }, { label: "Pending", value: stats.pendingTasks, color: "bg-blue-500" }, { label: "Missed", value: stats.missedTasks, color: "bg-rose-500" }].map((item) => {
                  const percentage = stats.totalTasks ? Math.round((Number(item.value || 0) / stats.totalTasks) * 100) : 0;
                  return <div key={item.label}><div className="mb-1 flex items-center justify-between text-sm"><span className="text-slate-600">{item.label}</span><span className="font-semibold text-slate-900">{numberText(item.value)} <span className="font-normal text-slate-400">({percentage}%)</span></span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${item.color}`} style={{ width: `${percentage}%` }} /></div></div>;
                })}
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-slate-50 p-3"><Clock3 size={17} className="text-violet-600" /><p className="mt-2 text-xs text-slate-500">Planned duration</p><p className="mt-1 font-bold text-slate-900">{formatDuration(stats.totalPlannedMinutes)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><CheckCircle2 size={17} className="text-emerald-600" /><p className="mt-2 text-xs text-slate-500">Completed slots</p><p className="mt-1 font-bold text-slate-900">{formatDuration(stats.completedPlannedMinutes)}</p></div>
              </div>
              <p className="mt-3 text-xs leading-5 text-slate-500">Durations are calculated from scheduled start/end times; they are not timer-measured study time.</p>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center gap-2"><BookOpen size={18} className="text-violet-600" /><h2 className="font-semibold text-slate-900">Subject Overview</h2></div>
              <p className="mt-1 text-xs text-slate-500">Top subjects by saved task count</p>
              {subjectRows.length ? <div className="mt-4 space-y-4">{subjectRows.map((subject) => <div key={subject.subject}><div className="mb-1 flex items-start justify-between gap-3"><span className="min-w-0 truncate text-sm text-slate-700">{subject.subject}</span><span className="shrink-0 text-xs font-semibold text-slate-600">{subject.completedTasks}/{subject.totalTasks}</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-violet-500" style={{ width: `${subject.completionRate}%` }} /></div><p className="mt-1 text-xs text-slate-400">{subject.completionRate}% complete</p></div>)}</div> : <p className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">No subject records found.</p>}
            </section>
          </aside>
        </div>
      </div>

      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedTask(null); }}>
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 p-5"><div><p className="text-xs font-bold uppercase tracking-wide text-violet-600">Study task details</p><h2 className="mt-1 text-lg font-bold text-slate-900">{selectedTask.title}</h2><p className="mt-1 text-sm text-slate-500">{selectedTask.studentName} {selectedTask.studentEmail ? `· ${selectedTask.studentEmail}` : ""}</p></div><button onClick={() => setSelectedTask(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close details"><X size={18} /></button></div>
            <div className="space-y-4 p-5">
              {detailLoading && <p className="inline-flex items-center gap-2 text-sm text-slate-500"><RefreshCw size={15} className="animate-spin" />Loading full details...</p>}
              <div className="flex flex-wrap gap-2"><StatusBadge status={selectedTask.status} /><PriorityBadge priority={selectedTask.priority} /></div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Subject / Topic</p><p className="mt-1 font-medium text-slate-900">{selectedTask.subject || "—"}</p><p className="text-sm text-slate-600">{selectedTask.topic || "No topic"}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-500">Schedule</p><p className="mt-1 font-medium text-slate-900">{formatDate(selectedTask.date)}</p><p className="text-sm text-slate-600">{selectedTask.startTime}–{selectedTask.endTime} · {formatDuration(selectedTask.scheduledMinutes)}</p></div>
              </div>
              {selectedTask.examDate && <p className="text-sm"><span className="text-slate-500">Exam date: </span><span className="font-medium text-slate-800">{formatDate(selectedTask.examDate)}</span></p>}
              {selectedTask.deadline && <p className="text-sm"><span className="text-slate-500">Deadline: </span><span className="font-medium text-slate-800">{formatDate(selectedTask.deadline)}</span></p>}
              {selectedTask.notes && <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notes</p><p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm leading-6 text-slate-700">{selectedTask.notes}</p></div>}
              <div className="rounded-lg border border-slate-100 p-3 text-xs text-slate-500"><p>Reminder enabled: {selectedTask.reminderEnabled ? "Yes" : "No"}</p><p className="mt-1">Email reminder: {selectedTask.emailReminder ? "Yes" : "No"}</p><p className="mt-1">Reminder sent: {selectedTask.reminderSent ? "Yes" : "No"}</p><p className="mt-1">Created: {selectedTask.createdAt ? new Date(selectedTask.createdAt).toLocaleString("en-IN") : "—"}</p><p className="mt-1">Completed at: {selectedTask.completedAt ? new Date(selectedTask.completedAt).toLocaleString("en-IN") : "—"}</p></div>
            </div>
            <div className="flex justify-end border-t border-slate-100 p-4"><button onClick={() => setSelectedTask(null)} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">Close</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
