import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { motion } from "framer-motion";
import {
  Activity,
  Award,
  BarChart3,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  RefreshCw,
  Search,
  ShieldAlert,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { auth } from "../../../config/firebase";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const formatNumber = (value) => new Intl.NumberFormat("en-IN").format(Number(value) || 0);
const formatPercent = (value) => value == null ? "—" : `${Number(value).toFixed(1).replace(/\.0$/, "")}%`;

function StatCard({ title, value, subtitle, icon: Icon, accent }) {
  const color = {
    indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-700",
  }[accent] || "bg-indigo-50 text-indigo-600";
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{value}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}><Icon size={20} /></div>
      </div>
      <p className="mt-3 text-xs leading-5 text-slate-500">{subtitle}</p>
    </motion.div>
  );
}

function Panel({ title, subtitle, children, className = "" }) {
  return (
    <section className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-1 text-xs text-slate-500">{subtitle}</p> : null}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function EmptyState({ text }) {
  return <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-center text-sm text-slate-400"><Activity size={25} /><p>{text}</p></div>;
}

function getBandStyle(band) {
  if (band === "Excellent") return "bg-emerald-50 text-emerald-700";
  if (band === "Good") return "bg-blue-50 text-blue-700";
  if (band === "Average") return "bg-amber-50 text-amber-700";
  return "bg-rose-50 text-rose-700";
}

export default function AdminProgress() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const loadProgress = useCallback(async (currentUser = auth.currentUser, isRefresh = false) => {
    try {
      setError("");
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      if (!currentUser) throw new Error("Admin session nahi mili. Please sign in again.");

      const token = await currentUser.getIdToken();
      const query = new URLSearchParams({ page: String(page), limit: "10", search });
      const response = await fetch(`${API_BASE_URL}/api/admin/progress?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) {
        if (response.status === 401) throw new Error("Session expired. Please sign in again.");
        if (response.status === 403) throw new Error("Admin access denied. Check ADMIN_EMAILS in backend .env.");
        if (response.status === 404) throw new Error("Route not found: GET /api/admin/progress. Add the route to backend/routes/adminRoutes.js and restart backend.");
        throw new Error(result.message || `Progress data load failed (HTTP ${response.status}).`);
      }
      setData(result);
    } catch (err) {
      console.error("Admin progress fetch failed:", err);
      setData(null);
      setError(err?.message || "Could not load student progress.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, search]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) loadProgress(currentUser);
      else {
        setData(null);
        setError("Admin session nahi mili. Please sign in again.");
        setLoading(false);
      }
    });
    return unsubscribe;
  }, [loadProgress]);

  const stats = data?.stats || {};
  const categories = data?.categoryProgress || [];
  const distribution = data?.performanceDistribution || [];
  const students = data?.studentPerformance || [];
  const maxDistribution = useMemo(() => Math.max(1, ...distribution.map((item) => Number(item.count) || 0)), [distribution]);

  const statCards = [
    { title: "Active Learners", value: formatNumber(stats.activeLearners), subtitle: `Saved module activity in the last ${data?.activeLookbackDays || 30} days`, icon: Users, accent: "indigo" },
    { title: "Avg. Test Score", value: formatPercent(stats.averageTestScore), subtitle: `${formatNumber(stats.scoredTestAttempts)} completed Aptitude/Technical results with valid scores`, icon: TrendingUp, accent: "emerald" },
    { title: "Tests Completed", value: formatNumber(stats.completedTests), subtitle: `Across ${formatNumber(stats.testAttempts)} Aptitude/Technical attempts`, icon: ClipboardCheck, accent: "blue" },
    { title: "High Performers", value: formatNumber(stats.highPerformers), subtitle: `Students averaging at least ${data?.highPerformerThresholdPercent || 80}%`, icon: Award, accent: "amber" },
  ];

  return (
    <div className="min-h-full w-full bg-slate-50/70 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px] space-y-5">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><TrendingUp size={24} /></div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600">AI StudyMate Admin Portal</p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Student Progress</h1>
              <p className="mt-1 text-sm text-slate-500">Track real learning activity and placement performance across StudyMate.</p>
            </div>
          </div>
          <button type="button" onClick={() => loadProgress(auth.currentUser, true)} disabled={loading || refreshing} className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />{refreshing ? "Refreshing..." : "Refresh data"}
          </button>
        </motion.div>

        {error ? <div className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-800 sm:flex-row sm:items-start"><ShieldAlert size={21} className="mt-0.5 shrink-0" /><div className="flex-1"><p className="font-semibold">Progress data load nahi hua</p><p className="mt-1 text-sm">{error}</p><p className="mt-2 text-xs">Required endpoint: GET /api/admin/progress</p></div><button onClick={() => loadProgress(auth.currentUser, true)} className="rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm font-semibold">Retry</button></div> : null}

        {loading && !data ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div> : null}

        {data ? <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{statCards.map((card) => <StatCard key={card.title} {...card} />)}</div>

          <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
            <Panel title="Category Progress" subtitle="Average score from completed, valid placement results">
              <div className="space-y-5">
                {categories.map((category) => {
                  const scored = category.value !== null && category.value !== undefined;
                  const isRating = category.metric === "rating";
                  const isCount = category.metric === "count";
                  const numeric = Number(category.value) || 0;
                  const width = isRating ? Math.min(100, Math.max(0, numeric * 10)) : Math.min(100, Math.max(0, numeric));
                  return <div key={category.type}>
                    <div className="mb-2 flex items-center justify-between gap-3"><span className="text-sm font-medium text-slate-700">{category.label}</span><span className="text-sm font-bold text-slate-900">{isCount ? `${formatNumber(category.completed)} analyses` : scored ? (isRating ? `${numeric.toFixed(1)}/10` : formatPercent(numeric)) : "No scored data"}</span></div>
                    {scored && !isCount ? <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${width}%` }} /></div> : null}
                    <p className="mt-1.5 text-xs text-slate-400">{formatNumber(category.completed)} completed · {formatNumber(category.attempts)} records{isRating ? " · rating out of 10" : category.metric === "percentage" ? " · average percentage" : ""}</p>
                  </div>;
                })}
                {!categories.length ? <EmptyState text="Category records nahi mile." /> : null}
              </div>
            </Panel>

            <Panel title="Performance Distribution" subtitle="Students grouped by average completed Aptitude/Technical score">
              <div className="space-y-5">
                {distribution.map((item) => {
                  const barColors = { excellent: "bg-emerald-500", good: "bg-blue-500", average: "bg-amber-500", needsAttention: "bg-rose-500" };
                  return <div key={item.key}>
                    <div className="mb-2 flex items-start justify-between gap-3"><div><span className="text-sm font-medium text-slate-700">{item.label}</span><p className="mt-0.5 text-xs text-slate-400">{item.description}</p></div><span className="text-sm font-bold text-slate-900">{formatNumber(item.count)}</span></div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${barColors[item.key] || "bg-indigo-500"}`} style={{ width: `${Math.min(100, (Number(item.count || 0) / maxDistribution) * 100)}%` }} /></div>
                  </div>;
                })}
                {!distribution.some((item) => Number(item.count) > 0) ? <EmptyState text="Students ke completed scored tests aane par distribution dikhega." /> : null}
              </div>
            </Panel>
          </div>

          <Panel title="Student Performance" subtitle={`Completed Aptitude and Technical tests · pass threshold ≥ ${data.passThresholdPercent || 60}%`}>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-md"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search student name or email..." className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100" /></div>
              <p className="text-xs text-slate-500">{formatNumber(data.pagination?.total)} students with scored tests</p>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3 font-semibold">Student</th><th className="px-4 py-3 font-semibold">Tests</th><th className="px-4 py-3 font-semibold">Passed (≥60%)</th><th className="px-4 py-3 font-semibold">Average</th><th className="px-4 py-3 font-semibold">Highest</th><th className="px-4 py-3 font-semibold">Performance</th></tr></thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {students.map((student) => <tr key={student.firebaseUID} className="hover:bg-slate-50/70"><td className="px-4 py-3"><div className="flex items-center gap-3">{student.photoURL ? <img src={student.photoURL} alt="" className="h-9 w-9 rounded-full object-cover" /> : <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-600">{(student.name || "S").charAt(0).toUpperCase()}</div>}<div className="min-w-0"><p className="font-semibold text-slate-900">{student.name}</p><p className="text-xs text-slate-500">{student.email || "Email not available"}</p></div></div></td><td className="px-4 py-3 font-medium text-slate-700">{formatNumber(student.tests)}</td><td className="px-4 py-3 font-semibold text-emerald-700">{formatNumber(student.passed)}</td><td className="px-4 py-3 font-semibold text-slate-900">{formatPercent(student.average)}</td><td className="px-4 py-3 font-semibold text-indigo-600">{formatPercent(student.highest)}</td><td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getBandStyle(student.performance)}`}>{student.performance}</span></td></tr>)}
                  {!students.length ? <tr><td colSpan={6} className="px-4 py-12"><EmptyState text="Is search ke liye scored test records nahi mile." /></td></tr> : null}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-slate-500">Page {data.pagination?.page || 1} of {data.pagination?.pages || 1}</p><div className="flex items-center gap-2"><button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={!data.pagination?.hasPreviousPage || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40"><ChevronLeft size={16} />Previous</button><button type="button" onClick={() => setPage((value) => value + 1)} disabled={!data.pagination?.hasNextPage || loading} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40">Next<ChevronRight size={16} /></button></div></div>
          </Panel>

          <div className="flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4"><Target size={19} className="mt-0.5 shrink-0 text-indigo-600" /><div><p className="text-sm font-semibold text-indigo-950">How these metrics are calculated</p><p className="mt-1 text-xs leading-5 text-indigo-900/80">Active Learners means registered students with at least one saved module record updated in the last {data.activeLookbackDays || 30} days. Test percentages use score ÷ totalQuestions for completed Aptitude/Technical attempts with valid scores. Passed means ≥ {data.passThresholdPercent || 60}%; High Performer means average ≥ {data.highPerformerThresholdPercent || 80}%. Interview ratings remain out of 10. Resume progress is a count because the current schema does not save a numeric resume score.</p></div></div>
        </> : null}
      </div>
    </div>
  );
}
