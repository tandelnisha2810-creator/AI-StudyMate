import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { motion } from "framer-motion";
import {
  Activity,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  MessageCircle,
  Mic,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  UserRoundCheck,
  BriefcaseBusiness,
  Clock3,
  NotebookPen,
} from "lucide-react";
import { auth } from "../../config/firebase";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const numberFormat = new Intl.NumberFormat("en-IN");
const formatNumber = (value) => numberFormat.format(Number(value) || 0);

function formatDate(value) {
  if (!value) return "Date not available";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not available";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StatCard({ title, value, subtitle, icon: Icon, accent = "indigo" }) {
  const colors = {
    indigo: "bg-indigo-50 text-indigo-600 ring-indigo-100",
    emerald: "bg-emerald-50 text-emerald-600 ring-emerald-100",
    blue: "bg-blue-50 text-blue-600 ring-blue-100",
    violet: "bg-violet-50 text-violet-600 ring-violet-100",
    rose: "bg-rose-50 text-rose-600 ring-rose-100",
    amber: "bg-amber-50 text-amber-700 ring-amber-100",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{value}</p>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ring-1 ${colors[accent] || colors.indigo}`}>
          <Icon size={21} />
        </div>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">{subtitle}</p>
    </motion.div>
  );
}

function Panel({ title, subtitle, action, children, className = "" }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold text-slate-900">{title}</h2>
          {subtitle ? <p className="mt-1 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

const moduleIcon = {
  Notes: NotebookPen,
  "AI Chat": MessageCircle,
  "PDF Summary": FileText,
  "Voice Notes": Mic,
  "Study Planner": CalendarCheck,
  Placement: BriefcaseBusiness,
  Students: Users,
};

function EmptyState({ message }) {
  return <div className="flex min-h-36 flex-col items-center justify-center gap-2 text-center text-sm text-slate-400"><Activity size={24} /><p>{message}</p></div>;
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (currentUser = auth.currentUser, isRefresh = false) => {
    try {
      setError("");
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      if (!currentUser) {
        throw new Error("Admin session nahi mili. Please sign in again.");
      }

      const token = await currentUser.getIdToken();
      const response = await fetch(`${API_BASE_URL}/api/admin/dashboard`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) {
        if (response.status === 403) {
          throw new Error("Admin access denied. Check ADMIN_EMAILS in backend .env.");
        }
        if (response.status === 401) {
          throw new Error("Your session expired. Please sign in again.");
        }
        throw new Error(result.message || `Dashboard load failed (HTTP ${response.status}).`);
      }
      setData(result);
    } catch (err) {
      console.error("Admin dashboard fetch failed:", err);
      setError(err?.message || "Could not load admin dashboard data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        loadDashboard(currentUser);
      } else {
        setData(null);
        setError("Admin session nahi mili. Please sign in again.");
        setLoading(false);
      }
    });
    return unsubscribe;
  }, [loadDashboard]);

  const stats = data?.stats || {};
  const registrations = data?.studentRegistrations || [];
  const activities = data?.recentActivities || [];
  const topStudents = data?.topStudents || [];
  const categories = data?.categoryPerformance || [];

  const maxRegistrations = useMemo(
    () => Math.max(1, ...registrations.map((item) => Number(item.count) || 0)),
    [registrations]
  );

  const statCards = [
    { title: "Total Students", value: formatNumber(stats.totalStudents), subtitle: "Registered student accounts", icon: Users, accent: "indigo" },
    { title: "Recently Active", value: formatNumber(stats.recentlyActiveStudents), subtitle: `Logged in within the last ${data?.activeLookbackDays || 30} days`, icon: UserRoundCheck, accent: "emerald" },
    { title: "Test Attempts", value: formatNumber(stats.testAttempts), subtitle: `${formatNumber(stats.completedTestAttempts)} aptitude/technical tests completed`, icon: ClipboardCheck, accent: "blue" },
    { title: "Average Test Score", value: stats.averageTestScore == null ? "—" : `${stats.averageTestScore}%`, subtitle: "Completed aptitude and technical tests only", icon: Target, accent: "amber" },
    { title: "AI Conversations", value: formatNumber(stats.aiConversations), subtitle: `${formatNumber(stats.aiMessages)} saved messages across all chats`, icon: MessageCircle, accent: "violet" },
    { title: "PDF Summaries", value: formatNumber(stats.pdfSummaries), subtitle: `${formatNumber(stats.completedPdfSummaries)} processed successfully`, icon: FileText, accent: "rose" },
  ];

  const usageTiles = [
    { title: "Notes", value: stats.notes, icon: NotebookPen, color: "text-indigo-600 bg-indigo-50" },
    { title: "Voice Notes", value: stats.voiceNotes, icon: Mic, color: "text-violet-600 bg-violet-50" },
    { title: "Study Tasks", value: stats.studyTasks, icon: CalendarCheck, color: "text-blue-600 bg-blue-50" },
    { title: "Tasks Completed", value: stats.completedStudyTasks, icon: CheckCircle2, color: "text-emerald-600 bg-emerald-50" },
    { title: "Pending Tasks", value: stats.pendingStudyTasks, icon: Clock3, color: "text-amber-700 bg-amber-50" },
    { title: "Missed Tasks", value: stats.missedStudyTasks, icon: ShieldAlert, color: "text-rose-600 bg-rose-50" },
    { title: "Resume Analyses", value: stats.resumesAnalyzed, icon: FileText, color: "text-sky-600 bg-sky-50" },
    { title: "Interviews Completed", value: stats.completedInterviews, icon: BriefcaseBusiness, color: "text-fuchsia-600 bg-fuchsia-50" },
  ];

  return (
    <div className="min-h-full w-full bg-slate-50/70 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px] space-y-6">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><Sparkles size={24} /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">AI StudyMate Admin Portal</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Dashboard</h1>
              <p className="mt-1 text-sm text-slate-500">Monitor student registrations and learning activity across all modules.</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {data?.generatedAt ? <span className="hidden text-xs text-slate-500 md:block">Updated {formatDate(data.generatedAt)}</span> : null}
            <button type="button" onClick={() => loadDashboard(auth.currentUser, true)} disabled={loading || refreshing} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60">
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} /> {refreshing ? "Refreshing..." : "Refresh data"}
            </button>
          </div>
        </motion.div>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-800">
            <div className="flex items-start gap-3"><ShieldAlert className="mt-0.5 shrink-0" size={21} /><div className="flex-1"><p className="font-semibold">Dashboard data load nahi hua</p><p className="mt-1 text-sm">{error}</p><p className="mt-2 text-xs text-rose-700">Backend route: GET /api/admin/dashboard. Make sure backend is running and your email is included in ADMIN_EMAILS.</p></div><button onClick={() => loadDashboard(auth.currentUser, true)} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-semibold">Retry</button></div>
          </div>
        ) : null}

        {loading && !data ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div>
        ) : null}

        {data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {statCards.map((card) => <StatCard key={card.title} {...card} />)}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {usageTiles.map((tile) => {
                const Icon = tile.icon;
                return <div key={tile.title} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"><div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tile.color}`}><Icon size={19} /></div><div className="min-w-0"><p className="text-xs text-slate-500">{tile.title}</p><p className="mt-0.5 text-xl font-bold text-slate-900">{formatNumber(tile.value)}</p></div></div>;
              })}
            </div>

            <div className="grid gap-5 xl:grid-cols-[1.8fr_1fr]">
              <Panel title="Student Registration" subtitle="New student accounts by month · last 6 months">
                {registrations.some((item) => item.count > 0) ? (
                  <div className="flex h-64 items-end justify-around gap-3 pt-3">
                    {registrations.map((item) => {
                      const count = Number(item.count) || 0;
                      const height = Math.max(count > 0 ? 8 : 3, (count / maxRegistrations) * 190);
                      return <div key={item.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2"><span className="text-xs font-semibold text-slate-600">{count ? formatNumber(count) : ""}</span><div title={`${item.label}: ${count} students`} className={`w-full max-w-14 rounded-t-xl transition-all ${count ? "bg-gradient-to-t from-indigo-600 to-violet-500" : "bg-slate-100"}`} style={{ height: `${height}px` }} /><span className="text-xs text-slate-500">{item.label}</span></div>;
                    })}
                  </div>
                ) : <EmptyState message="Registration history nahi mila. New registrations hone par chart update hoga." />}
              </Panel>

              <Panel title="Placement Performance" subtitle="Actual results from completed placement activities">
                <div className="space-y-5">
                  {categories.map((category) => {
                    const isInterview = category.metric === "rating";
                    const hasScore = category.value !== null && category.value !== undefined;
                    const width = hasScore ? Math.min(100, Math.max(0, isInterview ? Number(category.value) * 10 : Number(category.value))) : 0;
                    const displayValue = hasScore ? (isInterview ? `${Number(category.value).toFixed(1)}/10` : `${category.value}%`) : `${formatNumber(category.attempts)} records`;
                    return <div key={category.type}>
                      <div className="mb-2 flex items-center justify-between gap-3"><span className="text-sm font-medium text-slate-700">{category.label}</span><span className="text-sm font-bold text-slate-900">{displayValue}</span></div>
                      {hasScore ? <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-violet-500" style={{ width: `${width}%` }} /></div> : null}
                      <p className="mt-1.5 text-xs text-slate-400">{formatNumber(category.completed)} completed · {formatNumber(category.attempts)} total records{isInterview ? " · rating out of 10" : category.metric === "score" ? " · average test percentage" : ""}</p>
                    </div>;
                  })}
                  {stats.averageTestScore == null ? <p className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">Test score tab dikhega jab students Aptitude ya Technical test complete karenge.</p> : null}
                </div>
              </Panel>
            </div>

            <Panel title="All Module Usage" subtitle="Live totals from the existing MongoDB collections">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {[
                  { label: "AI Chat Sessions", value: stats.aiConversations, icon: MessageCircle },
                  { label: "Saved AI Messages", value: stats.aiMessages, icon: MessageCircle },
                  { label: "Notes", value: stats.notes, icon: BookOpen },
                  { label: "PDF Summaries", value: stats.pdfSummaries, icon: FileText },
                  { label: "Voice Notes", value: stats.voiceNotes, icon: Mic },
                  { label: "Study Tasks", value: stats.studyTasks, icon: CalendarCheck },
                ].map((item) => { const Icon = item.icon; return <div key={item.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"><Icon size={18} className="text-indigo-600" /><p className="mt-3 text-xs text-slate-500">{item.label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{formatNumber(item.value)}</p></div>; })}
              </div>
            </Panel>

            <div className="grid gap-5 xl:grid-cols-[1.25fr_1fr]">
              <Panel title="Recent Student Activity" subtitle="Latest saved actions across all modules">
                {activities.length ? <div className="divide-y divide-slate-100">{activities.map((item) => {
                  const Icon = moduleIcon[item.module] || Activity;
                  return <div key={`${item.module}-${item.id}`} className="flex gap-3 py-4 first:pt-0 last:pb-0"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Icon size={18} /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-x-2 gap-y-1"><p className="text-sm font-semibold text-slate-900">{item.studentName}</p><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{item.module}</span></div><p className="mt-1 text-sm text-slate-700">{item.action}: <span className="font-medium">{item.title}</span></p>{item.detail ? <p className="mt-0.5 truncate text-xs text-slate-500">{item.detail}</p> : null}<p className="mt-1 text-[11px] text-slate-400">{item.studentEmail ? `${item.studentEmail} · ` : ""}{formatDate(item.date)}</p></div></div>;
                })}</div> : <EmptyState message="Abhi user activity records nahi mile." />}
              </Panel>

              <Panel title="Top Performing Students" subtitle="Ranked by average score in completed Aptitude and Technical tests">
                {topStudents.length ? <div className="space-y-3">{topStudents.map((student) => <div key={student.firebaseUID} className="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:bg-slate-50"><div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xs font-bold text-slate-600">#{student.rank}</div>{student.photoURL ? <img src={student.photoURL} alt="" className="h-10 w-10 rounded-full object-cover" /> : <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-600">{(student.name || "S").charAt(0).toUpperCase()}</div>}<div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{student.name}</p><p className="truncate text-xs text-slate-500">{student.email}</p><p className="mt-1 text-[11px] text-slate-400">{formatNumber(student.attempts)} completed tests</p></div><div className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-sm font-bold text-emerald-700">{Number(student.averageScore).toFixed(1)}%</div></div>)}</div> : <EmptyState message="Leaderboard tab banega jab students Aptitude ya Technical tests complete karenge." />}
              </Panel>
            </div>

            <div className="flex flex-col gap-2 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 sm:flex-row sm:items-start"><TrendingUp size={19} className="mt-0.5 shrink-0 text-indigo-600" /><div><p className="text-sm font-semibold text-indigo-950">How these numbers are calculated</p><p className="mt-1 text-xs leading-5 text-indigo-900/75">Dashboard values come from existing MongoDB records. Recently Active means a student account with a recorded login in the last 30 days. Test scores use completed Aptitude/Technical results only; interview ratings remain out of 10 and are not averaged into test percentages. Resume analysis is shown as a count because the current schema does not save a numeric resume score.</p></div></div>
          </>
        ) : null}
      </div>
    </div>
  );
}
