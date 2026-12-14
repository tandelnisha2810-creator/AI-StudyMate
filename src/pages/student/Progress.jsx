import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { motion } from "framer-motion";
import {
  TrendingUp,
  Target,
  Clock3,
  BookOpen,
  FileText,
  MessageCircle,
  Mic,
  BriefcaseBusiness,
  CheckCircle2,
  Flame,
  Trophy,
  CalendarDays,
  ArrowUpRight,
  ArrowDownRight,
  Award,
  Brain,
  AlertTriangle,
  ChevronRight,
  BarChart3,
  Activity,
  Star,
  Zap,
  RefreshCw,
  LoaderCircle,
} from "lucide-react";
import { auth } from "../../config/firebase";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/+$/, "");

/* =====================================================
   MAIN COMPONENT
===================================================== */

function Progress() {
  const [period, setPeriod] = useState("Week");
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [apiError, setApiError] = useState("");
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState(auth?.currentUser || null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const loadDashboard = async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setApiError("");
    try {
      if (!currentUser) {
        setDashboard(null);
        setApiError("Please sign in to view your personal learning progress.");
        return;
      }
      const token = await currentUser.getIdToken();
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
      const response = await fetch(
        `${API_BASE_URL}/api/learning-analytics/dashboard?period=${encodeURIComponent(period)}&timezone=${encodeURIComponent(timeZone)}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) {
        throw new Error(result.message || `Progress API failed (${response.status}).`);
      }
      setDashboard(result);
    } catch (error) {
      console.error("Learning analytics error:", error);
      setApiError(error.message || "Unable to load progress. Check backend and Firebase authentication.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!authReady) return;
    if (!currentUser) {
      setDashboard(null);
      setApiError("Please sign in to view your personal learning progress.");
      setLoading(false);
      return;
    }
    loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, authReady, currentUser]);

  const stats = dashboard?.stats || {};
  const weeklyStudyData = (dashboard?.weeklyActivity || []).map((item, index) => ({
    key: item.key || item.date || `bucket-${index}`,
    date: item.date || item.key || "",
    day: item.label || item.date || `Day ${index + 1}`,
    summaryLabel: period === "Month" && item.date
      ? new Date(`${item.date}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })
      : (item.label || item.date || `Day ${index + 1}`),
    count: Math.max(0, Number(item.count || 0)),
  }));
  const subjects = dashboard?.subjects || [];
  const recentActivities = (dashboard?.recentActivities || []).map((item) => {
    const iconMap = {
      ai_chat: MessageCircle,
      note: BookOpen,
      voice_note: Mic,
      pdf_summary: FileText,
      planner: CalendarDays,
      placement: BriefcaseBusiness,
    };
    const typeLabels = {
      ai_chat: "AI Chat",
      note: "Notes",
      voice_note: "Voice Note",
      pdf_summary: "PDF Summary",
      planner: "Study Planner",
      placement: "Placement",
    };
    const date = item.occurredAt ? new Date(item.occurredAt) : null;
    const time = date && !Number.isNaN(date.getTime())
      ? date.toLocaleString()
      : "Date unavailable";
    return {
      ...item,
      icon: iconMap[item.type] || Activity,
      type: typeLabels[item.type] || item.type || "Activity",
      time,
    };
  });
  const achievements = [
    { icon: Flame, title: "Activity Starter", description: "Record your first learning activity", unlocked: Number(stats.totalActivities || 0) >= 1 },
    { icon: BookOpen, title: "Note Master", description: "Create 25 study notes", unlocked: Number(stats.notesCreated || 0) >= 25 },
    { icon: Brain, title: "AI Explorer", description: "Complete 50 AI conversations", unlocked: Number(stats.aiConversations || 0) >= 50 },
    { icon: Trophy, title: "Placement Ready", description: "Complete 100 placement activities", unlocked: Number(stats.placementActivities || 0) >= 100 },
  ];

  const moduleInsights = [
    {
      title: "Notes & Knowledge",
      icon: BookOpen,
      summary: "Saved study notes and their organization",
      metrics: [
        { label: "Notes saved", value: Number(stats.notesCreated || 0).toLocaleString() },
        { label: "Words saved", value: Number(stats.totalNoteWords || 0).toLocaleString() },
        { label: "Pinned notes", value: Number(stats.pinnedNotes || 0).toLocaleString() },
        { label: "Favourite notes", value: Number(stats.favoriteNotes || 0).toLocaleString() },
      ],
    },
    {
      title: "AI Chat",
      icon: MessageCircle,
      summary: "Conversation sessions and saved messages",
      metrics: [
        { label: "Conversations", value: Number(stats.aiConversations || 0).toLocaleString() },
        { label: "All messages", value: Number(stats.chatMessages || 0).toLocaleString() },
        { label: "Your messages", value: Number(stats.userMessages || 0).toLocaleString() },
        { label: "AI replies", value: Number(stats.assistantMessages || 0).toLocaleString() },
      ],
    },
    {
      title: "PDF Summary",
      icon: FileText,
      summary: "PDF processing and successfully summarized pages",
      metrics: [
        { label: "All PDFs", value: Number(stats.pdfSummaries || 0).toLocaleString() },
        { label: "Completed", value: Number(stats.completedPdfSummaries || 0).toLocaleString() },
        { label: "Processing / failed", value: `${Number(stats.processingPdfSummaries || 0)} / ${Number(stats.failedPdfSummaries || 0)}` },
        { label: "Completed PDF pages", value: Number(stats.totalPagesStudied || 0).toLocaleString() },
        { label: "Uploaded file size", value: `${Number(stats.pdfStorageMB || 0).toLocaleString()} MB` },
      ],
    },
    {
      title: "Voice Notes",
      icon: Mic,
      summary: "Recordings, transcripts, summaries and listening activity",
      metrics: [
        { label: "Recordings", value: Number(stats.voiceNotes || 0).toLocaleString() },
        { label: "Completed / failed", value: `${Number(stats.completedVoiceNotes || 0)} / ${Number(stats.failedVoiceNotes || 0)}` },
        { label: "With transcripts", value: Number(stats.voiceTranscripts || 0).toLocaleString() },
        { label: "With summaries", value: Number(stats.voiceSummaries || 0).toLocaleString() },
        { label: "Recorded / listened", value: `${Number(stats.voiceMinutesRecorded || 0)} / ${Number(stats.voiceMinutesListened || 0)} min` },
      ],
    },
    {
      title: "Study Planner",
      icon: CalendarDays,
      summary: "Task completion, planning time, priorities and upcoming work",
      metrics: [
        { label: "Completed / total", value: `${Number(stats.completedPlannerTasks || 0)} / ${Number(stats.plannerTasks || 0)}` },
        { label: "Pending / missed", value: `${Number(stats.pendingPlannerTasks || 0)} / ${Number(stats.missedPlannerTasks || 0)}` },
        { label: "Upcoming tasks", value: Number(stats.upcomingPlannerTasks || 0).toLocaleString() },
        { label: "Completion rate", value: `${Number(stats.plannerCompletionRate || 0)}%` },
        { label: "Scheduled / completed", value: `${Number(stats.scheduledStudyMinutes || 0)} / ${Number(stats.completedPlannedMinutes || 0)} min` },
        { label: "High / medium / low", value: `${Number(stats.highPriorityTasks || 0)} / ${Number(stats.mediumPriorityTasks || 0)} / ${Number(stats.lowPriorityTasks || 0)}` },
      ],
    },
    {
      title: "Placement Preparation",
      icon: BriefcaseBusiness,
      summary: "Resume analysis, tests, interview practice and recorded answers",
      metrics: [
        { label: "Placement records", value: Number(stats.placementActivities || 0).toLocaleString() },
        { label: "Resume records", value: Number(stats.resumesAnalyzed || 0).toLocaleString() },
        { label: "Tests completed", value: Number(stats.placementTestsCompleted || 0).toLocaleString() },
        { label: "Interviews completed", value: Number(stats.placementInterviewsCompleted || 0).toLocaleString() },
        { label: "Questions attempted", value: Number(stats.questionsAttempted || 0).toLocaleString() },
        { label: "Correct / wrong", value: `${Number(stats.correctAnswers || 0)} / ${Number(stats.wrongAnswers || 0)}` },
        { label: "Accuracy", value: Number(stats.questionsAttempted || 0) > 0 ? `${Number(stats.placementAccuracy || 0)}%` : "—" },
        { label: "Average test score", value: stats.averagePlacementScore == null ? "—" : `${Number(stats.averagePlacementScore)}%` },
        { label: "Average interview rating", value: stats.averageInterviewRating == null ? "—" : `${Number(stats.averageInterviewRating)}/10` },
      ],
    },
  ];

  const overallProgress = Number(stats.overallProgress || 0);

  const totalPeriodActivities = weeklyStudyData.reduce(
    (total, item) => total + item.count,
    0
  );
  const averageActivities = weeklyStudyData.length
    ? (totalPeriodActivities / weeklyStudyData.length).toFixed(1)
    : "0.0";
  const maxDailyActivities = Math.max(1, ...weeklyStudyData.map((item) => item.count));
  const highestStudyDay = totalPeriodActivities > 0
    ? weeklyStudyData.reduce((highest, current) => current.count > highest.count ? current : highest)
    : { day: "—", summaryLabel: "—", key: "—", count: 0 };

  const completedGoals = Number(stats.completedPlannerTasks || 0);
  const totalGoals = Number(stats.plannerTasks || 0);

  const goalProgress = totalGoals > 0
    ? Math.min(100, Math.round((completedGoals / totalGoals) * 100))
    : 0;

  const subjectMetric = (subject) => Number(subject?.score ?? subject?.progress ?? 0);
  const strongestSubject = useMemo(
    () => subjects.length
      ? subjects.reduce((best, current) => subjectMetric(current) > subjectMetric(best) ? current : best)
      : { name: "No subject data yet", subject: "No subject data yet", score: null, progress: 0 },
    [subjects]
  );
  const weakestSubject = useMemo(
    () => subjects.length
      ? subjects.reduce((weakest, current) => subjectMetric(current) < subjectMetric(weakest) ? current : weakest)
      : { name: "No subject data yet", subject: "No subject data yet", score: null, progress: 0 },
    [subjects]
  );
  const strongestMetric = subjectMetric(strongestSubject);
  const weakestMetric = subjectMetric(weakestSubject);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">

      {apiError && (
        <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <p className="font-bold">Progress data could not be loaded</p>
          <p className="mt-1">{apiError}</p>
          <p className="mt-1 text-xs">Check that the backend route is registered and you are signed in.</p>
        </div>
      )}

      {loading && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50 p-4 text-sm font-semibold text-indigo-700">
          <LoaderCircle size={18} className="animate-spin" /> Connecting to your account and loading saved progress...
        </div>
      )}

      {/* =================================================
          HEADER
      ================================================= */}

      <motion.div
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"
      >

        <div>

          <div className="flex items-center gap-2">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-md">

              <TrendingUp
                size={19}
              />

            </div>

            <p className="text-xs font-bold tracking-wider text-indigo-600">
              LEARNING ANALYTICS
            </p>

          </div>

          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Learning Progress
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
            Track your study activities, understand your
            performance, and improve your learning habits.
          </p>

        </div>

        {/* Period Selector */}

        <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">

          {[
            "Week",
            "Month",
            "Year",
          ].map((item) => (

            <button
              key={item}
              onClick={() =>
                setPeriod(item)
              }
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                period === item
                  ? "bg-indigo-600 text-white shadow-md"
                  : "text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
              }`}
            >
              {item}
            </button>

          ))}

        </div>
        <button
          onClick={() => loadDashboard(true)}
          disabled={loading || refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-600 shadow-sm transition hover:border-indigo-200 hover:text-indigo-600 disabled:opacity-50"
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          Refresh
        </button>

      </motion.div>

      {/* =================================================
          OVERALL PROGRESS
      ================================================= */}

      <motion.div
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          delay: 0.1,
        }}
        className="mt-7 overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-purple-600 p-6 text-white shadow-xl shadow-indigo-100"
      >

        <div className="grid gap-7 lg:grid-cols-3">

          {/* Progress */}

          <div className="lg:col-span-2">

            <div className="flex items-start justify-between">

              <div>

                <p className="text-sm font-medium text-indigo-100">
                  Study Planner Completion Rate
                </p>

                <div className="mt-1 flex items-end gap-2">

                  <h2 className="text-4xl font-black">
                    {overallProgress}%
                  </h2>

                  <span className="mb-1 flex items-center gap-1 text-xs font-bold text-emerald-200">
                    <ArrowUpRight
                      size={13}
                    />
                    Live
                  </span>

                </div>

              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">

                <TrendingUp
                  size={22}
                />

              </div>

            </div>

            <div className="mt-5 h-3 overflow-hidden rounded-full bg-white/20">

              <motion.div
                initial={{
                  width: 0,
                }}
                animate={{
                  width: `${overallProgress}%`,
                }}
                transition={{
                  duration: 1,
                }}
                className="h-full rounded-full bg-white"
              />

            </div>

            <p className="mt-3 text-xs text-indigo-100">
              This percentage is calculated from your saved study tasks marked Completed. Other learning modules are summarized separately below.
            </p>

          </div>

          {/* Goal */}

          <div className="rounded-2xl bg-white/10 p-5 backdrop-blur-sm">

            <div className="flex items-center justify-between">

              <div>

                <p className="text-xs text-indigo-100">
                  Study Planner
                </p>

                <p className="mt-1 text-xl font-black">
                  {completedGoals}/
                  {totalGoals}
                </p>

              </div>

              <Target
                size={21}
              />

            </div>

            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/20">

              <div
                style={{
                  width: `${goalProgress}%`,
                }}
                className="h-full rounded-full bg-white"
              />

            </div>

            <p className="mt-2 text-[10px] text-indigo-100">
              {goalProgress}% of all saved study tasks completed
            </p>

          </div>

        </div>

      </motion.div>

      {/* =================================================
          STAT CARDS
      ================================================= */}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ProgressStat icon={Clock3} title="Completed Planned Time" value={`${(Number(stats.completedPlannedMinutes || 0) / 60).toFixed(1)}h`} change="Completed planner slots" positive />
        <ProgressStat icon={BookOpen} title="Notes Created" value={stats.notesCreated || 0} change={`${stats.totalNoteWords || 0} saved words`} positive />
        <ProgressStat icon={MessageCircle} title="AI Conversations" value={stats.aiConversations || 0} change={`${stats.chatMessages || 0} saved messages`} positive />
        <ProgressStat icon={FileText} title="PDF Summaries" value={`${stats.completedPdfSummaries || 0}/${stats.pdfSummaries || 0}`} change={`${stats.totalPagesStudied || 0} pages processed`} positive />
        <ProgressStat icon={Mic} title="Voice Notes" value={stats.voiceNotes || 0} change={`${stats.voiceMinutesRecorded || 0} min recorded`} positive />
        <ProgressStat icon={CalendarDays} title="Planner Tasks" value={`${stats.completedPlannerTasks || 0}/${stats.plannerTasks || 0}`} change={`${stats.pendingPlannerTasks || 0} pending · ${stats.missedPlannerTasks || 0} missed`} positive />
        <ProgressStat icon={Target} title="Average Test Score" value={stats.averagePlacementScore == null ? "—" : `${stats.averagePlacementScore}%`} change={`${stats.placementTestsCompleted || 0} tests completed`} positive />
        <ProgressStat icon={CheckCircle2} title="Tasks Completion" value={`${stats.plannerCompletionRate || 0}%`} change={`${stats.upcomingPlannerTasks || 0} upcoming tasks`} positive />
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        The summary cards and module breakdown show all-time saved records. The Week / Month / Year selector changes the activity chart and selected-period summary.
      </p>

      {/* =================================================
          DETAILED MODULE BREAKDOWN
      ================================================= */}

      <motion.section
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <BarChart3 size={21} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">Database Overview</p>
            <h2 className="mt-1 text-xl font-black text-slate-900">Detailed Module Breakdown</h2>
            <p className="mt-1 text-sm text-slate-500">Counts and metrics are calculated from records belonging to your signed-in account.</p>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {moduleInsights.map((module) => {
            const Icon = module.icon;
            return (
              <div key={module.title} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                    <Icon size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-slate-800">{module.title}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{module.summary}</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  {module.metrics.map((metric) => (
                    <div key={metric.label} className="rounded-xl border border-slate-100 bg-white px-3 py-2.5">
                      <p className="text-[10px] font-semibold leading-4 text-slate-500">{metric.label}</p>
                      <p className="mt-1 break-words text-sm font-black tabular-nums text-slate-800">{metric.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </motion.section>

      {/* =================================================
          CHART + DAILY SUMMARY
      ================================================= */}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">

        {/* Weekly Chart */}

        <motion.section
          initial={{
            opacity: 0,
            x: -15,
          }}
          animate={{
            opacity: 1,
            x: 0,
          }}
          transition={{
            delay: 0.2,
          }}
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2"
        >

          <div className="flex items-center justify-between">

            <div>

              <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Learning Activity
              </p>

              <h2 className="mt-1 text-xl font-black text-slate-900">
                {period === "Week" ? "Daily activity · 7 days" : period === "Month" ? "Daily activity · 30 days" : "Monthly activity · 12 months"}
              </h2>

            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">

              <BarChart3
                size={19}
              />

            </div>

          </div>

          {/* Chart */}

          <div className="mt-8 flex h-64 items-end justify-between gap-2 sm:gap-4">

            {weeklyStudyData.map(
              (item, index) => {

                const height = item.count > 0
                  ? Math.max(4, (item.count / maxDailyActivities) * 100)
                  : 0;
                const isHighest = item.count > 0 && item.key === highestStudyDay.key && item.count === highestStudyDay.count;

                return (
                  <div
                    key={item.key}
                    className="flex h-full flex-1 flex-col items-center justify-end"
                  >

                    <div className="relative flex h-full w-full items-end justify-center">

                      {isHighest && (

                        <span className="absolute bottom-[calc(100%-30px)] mb-2 rounded-lg bg-slate-900 px-2 py-1 text-[9px] font-bold text-white">
                          {item.count} activities
                        </span>

                      )}

                      <motion.div
                        initial={{
                          height: 0,
                        }}
                        animate={{
                          height: `${height}%`,
                        }}
                        transition={{
                          duration: 0.7,
                          delay:
                            index *
                            0.05,
                        }}
                        className={`w-full max-w-[42px] rounded-t-xl transition ${
                          isHighest
                            ? "bg-gradient-to-t from-purple-600 to-indigo-500"
                            : "bg-indigo-100 hover:bg-indigo-300"
                        }`}
                      />

                    </div>

                    <span className="mt-3 text-[10px] font-bold text-slate-400">
                      {item.day}
                    </span>

                  </div>
                );
              }
            )}

          </div>

        </motion.section>

        {/* Study Summary */}

        <motion.section
          initial={{
            opacity: 0,
            x: 15,
          }}
          animate={{
            opacity: 1,
            x: 0,
          }}
          transition={{
            delay: 0.25,
          }}
          className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
        >

          <div className="flex items-center justify-between">

            <div>

              <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                Summary
              </p>

              <h2 className="mt-1 text-xl font-black text-slate-900">
                Your Selected Period
              </h2>

            </div>

            <Activity
              size={20}
              className="text-indigo-500"
            />

          </div>

          <div className="mt-6 space-y-5">

            <SummaryRow
              icon={Clock3}
              title={period === "Year" ? "Average monthly activity" : "Average daily activity"}
              value={`${averageActivities}`}
            />

            <SummaryRow
              icon={CalendarDays}
              title="Most active day"
              value={highestStudyDay.summaryLabel || highestStudyDay.day}
            />

            <SummaryRow
              icon={Flame}
              title="Current streak"
              value={`${stats.currentStreak || 0} days`}
            />

            <SummaryRow
              icon={Target}
              title="Goal completion"
              value={`${goalProgress}%`}
            />

          </div>

          <div className="mt-6 rounded-2xl bg-indigo-50 p-4">

            <div className="flex gap-3">

              <Zap
                size={18}
                className="shrink-0 text-indigo-600"
              />

              <div>

                <p className="text-xs font-bold text-indigo-700">
                  Keep Going!
                </p>

                <p className="mt-1 text-[10px] leading-5 text-indigo-600">
                  {highestStudyDay.day === "—"
                    ? "Your saved learning activities will appear here as you use AI Chat, Notes, PDFs, Voice Notes, Study Planner, and Placement."
                    : `Your highest recorded activity was ${period === "Year" ? "in" : "on"} ${highestStudyDay.summaryLabel || highestStudyDay.day}. Keep building a consistent learning habit.`}
                </p>

              </div>

            </div>

          </div>

        </motion.section>

      </div>

      {/* =================================================
          SUBJECT PERFORMANCE
      ================================================= */}

      <motion.section
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          delay: 0.3,
        }}
        className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
      >

        <div className="flex items-center justify-between">

          <div>

            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Performance
            </p>

            <h2 className="mt-1 text-xl font-black text-slate-900">
              Subject-wise Progress
            </h2>

          </div>

          <BarChart3
            size={21}
            className="text-indigo-500"
          />

        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

          {subjects.length ? subjects.map((subject) => (
            <SubjectCard key={subject.subject || subject.name} subject={{ ...subject, name: subject.subject || subject.name, questions: subject.questionsPracticed ?? subject.questions ?? 0 }} />
          )) : (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-400 sm:col-span-2 lg:col-span-3">
              No subject data yet. Create Study Planner tasks by subject, or save practice scores, to build subject-wise progress.
            </div>
          )}

        </div>

      </motion.section>

      {/* =================================================
          STRONG + WEAK AREAS
      ================================================= */}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">

        {/* Strongest */}

        <motion.section
          initial={{
            opacity: 0,
            x: -15,
          }}
          animate={{
            opacity: 1,
            x: 0,
          }}
          className="rounded-3xl border border-emerald-100 bg-emerald-50/50 p-5"
        >

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600">

              <Award
                size={21}
              />

            </div>

            <div>

              <p className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                Strongest Subject
              </p>

              <h2 className="mt-1 text-lg font-black text-slate-900">
                {strongestSubject.subject || strongestSubject.name}
              </h2>

            </div>

          </div>

          <div className="mt-5 flex items-end justify-between">

            <div>

              <p className="text-xs text-slate-500">
                {strongestSubject.score == null ? "Task completion" : "Saved practice score"}
              </p>

              <p className="mt-1 text-3xl font-black text-emerald-600">
                {Math.round(strongestMetric)}%
              </p>

            </div>

            <CheckCircle2
              size={38}
              className="text-emerald-400"
            />

          </div>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-emerald-100">

            <div
              style={{
                width: `${Math.max(0, Math.min(100, strongestMetric))}%`,
              }}
              className="h-full rounded-full bg-emerald-500"
            />

          </div>

        </motion.section>

        {/* Weakest */}

        <motion.section
          initial={{
            opacity: 0,
            x: 15,
          }}
          animate={{
            opacity: 1,
            x: 0,
          }}
          className="rounded-3xl border border-amber-100 bg-amber-50/50 p-5"
        >

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-600">

              <AlertTriangle
                size={21}
              />

            </div>

            <div>

              <p className="text-xs font-bold uppercase tracking-wider text-amber-600">
                Needs Improvement
              </p>

              <h2 className="mt-1 text-lg font-black text-slate-900">
                {weakestSubject.subject || weakestSubject.name}
              </h2>

            </div>

          </div>

          <div className="mt-5 flex items-end justify-between">

            <div>

              <p className="text-xs text-slate-500">
                {weakestSubject.score == null ? "Task completion" : "Saved practice score"}
              </p>

              <p className="mt-1 text-3xl font-black text-amber-600">
                {Math.round(weakestMetric)}%
              </p>

            </div>

            <AlertTriangle
              size={38}
              className="text-amber-400"
            />

          </div>

          <div className="mt-4 h-2 overflow-hidden rounded-full bg-amber-100">

            <div
              style={{
                width: `${Math.max(0, Math.min(100, weakestMetric))}%`,
              }}
              className="h-full rounded-full bg-amber-500"
            />

          </div>

          <p className="mt-3 text-[10px] text-amber-700">
            Spend more time on {weakestSubject.subject || weakestSubject.name}; this is your lowest recorded subject metric.
          </p>

        </motion.section>

      </div>

      {/* =================================================
          RECENT ACTIVITY
      ================================================= */}

      <motion.section
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          delay: 0.35,
        }}
        className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
      >

        <div className="flex items-center justify-between">

          <div>

            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Activity
            </p>

            <h2 className="mt-1 text-xl font-black text-slate-900">
              Recent Learning Activity
            </h2>

          </div>

          <button className="hidden items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 sm:flex">

            View All

            <ChevronRight
              size={14}
            />

          </button>

        </div>

        <div className="mt-5 divide-y divide-slate-100">

          {recentActivities.length ? recentActivities.map(
            (activity) => {

              const Icon =
                activity.icon;

              return (
                <div
                  key={activity.id || `${activity.type}-${activity.title}-${activity.time}`}
                  className="flex items-center gap-4 py-4 first:pt-0 last:pb-0"
                >

                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">

                    <Icon
                      size={17}
                    />

                  </div>

                  <div className="min-w-0 flex-1">

                    <p className="truncate text-sm font-bold text-slate-800">
                      {activity.title}
                    </p>

                    <p className="mt-1 truncate text-xs text-slate-400">
                      {activity.description}
                    </p>

                  </div>

                  <div className="hidden text-right sm:block">

                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[9px] font-bold text-slate-500">
                      {activity.type}
                    </span>

                    <p className="mt-1 text-[9px] text-slate-400">
                      {activity.time}
                    </p>

                  </div>

                </div>
              );
            }
          ) : (
            <div className="py-8 text-center text-sm text-slate-400">
              No recent activities found. Use your StudyMate modules and refresh this page.
            </div>
          )}

        </div>

      </motion.section>

      {/* =================================================
          ACHIEVEMENTS
      ================================================= */}

      <motion.section
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          delay: 0.4,
        }}
        className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
      >

        <div className="flex items-center justify-between">

          <div>

            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Achievements
            </p>

            <h2 className="mt-1 text-xl font-black text-slate-900">
              Your Learning Milestones
            </h2>

          </div>

          <Trophy
            size={21}
            className="text-indigo-500"
          />

        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

          {achievements.map(
            (achievement) => (
              <AchievementCard
                key={
                  achievement.title
                }
                achievement={
                  achievement
                }
              />
            )
          )}

        </div>

      </motion.section>

      {/* =================================================
          AI RECOMMENDATION
      ================================================= */}

      <motion.section
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          delay: 0.45,
        }}
        className="mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-50 via-white to-purple-50 p-6"
      >

        <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">

          <div className="flex gap-4">

            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-lg">

              <Brain
                size={22}
              />

            </div>

            <div>

              <div className="flex items-center gap-2">

                <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  AI StudyMate Recommendation
                </p>

                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[8px] font-bold text-purple-600">
                  AI
                </span>

              </div>

              <h2 className="mt-2 text-lg font-black text-slate-900">
                Focus more on {weakestSubject.subject || weakestSubject.name}
              </h2>

              <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">
                {subjects.length
                  ? `${weakestSubject.subject || weakestSubject.name} has the lowest recorded ${weakestSubject.score == null ? "task completion rate" : "practice score"} (${Math.round(weakestMetric)}%). Review pending tasks or practise this subject next.`
                  : "Create study tasks or complete placement practice to receive recommendations based on saved data."}
              </p>

            </div>

          </div>

          <button className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-semibold text-white shadow-md shadow-indigo-100 transition hover:bg-indigo-700">

            Create Study Plan

            <ArrowUpRight
              size={14}
            />

          </button>

        </div>

      </motion.section>

      {dashboard?.notice && (
        <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[11px] leading-5 text-slate-500">
          {dashboard.notice}
        </p>
      )}

    </div>
  );
}

/* =====================================================
   PROGRESS STAT
===================================================== */

function ProgressStat({
  icon: Icon,
  title,
  value,
  change,
  positive,
}) {
  return (
    <motion.div
      whileHover={{
        y: -3,
      }}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-100 hover:shadow-lg hover:shadow-indigo-100/30"
    >

      <div className="flex items-center justify-between">

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">

          <Icon size={18} />

        </div>

        <span
          className={`flex items-center gap-0.5 text-[10px] font-bold ${
            positive
              ? "text-emerald-600"
              : "text-red-500"
          }`}
        >

          {positive ? (
            <ArrowUpRight
              size={11}
            />
          ) : (
            <ArrowDownRight
              size={11}
            />
          )}

          {change}

        </span>

      </div>

      <p className="mt-4 text-xs text-slate-400">
        {title}
      </p>

      <p className="mt-1 text-2xl font-black text-slate-900">
        {value}
      </p>

    </motion.div>
  );
}

/* =====================================================
   SUMMARY ROW
===================================================== */

function SummaryRow({
  icon: Icon,
  title,
  value,
}) {
  return (
    <div className="flex items-center gap-3">

      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-indigo-600">

        <Icon size={16} />

      </div>

      <div className="flex-1">

        <p className="text-xs text-slate-500">
          {title}
        </p>

      </div>

      <p className="text-sm font-black text-slate-800">
        {value}
      </p>

    </div>
  );
}

/* =====================================================
   SUBJECT CARD
===================================================== */

function SubjectCard({
  subject,
}) {
  return (
    <motion.div
      whileHover={{
        y: -3,
      }}
      className="rounded-2xl border border-slate-100 bg-slate-50 p-4 transition hover:border-indigo-100 hover:bg-indigo-50/30"
    >

      <div className="flex items-center justify-between">

        <div>

          <h3 className="text-sm font-black text-slate-800">
            {subject.name}
          </h3>

          <p className="mt-1 text-[10px] text-slate-400">
            {subject.questions || 0} questions practiced{subject.totalTasks ? ` · ${subject.completedTasks || 0}/${subject.totalTasks} tasks done` : ""}
          </p>

        </div>

        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-50 text-xs font-black text-indigo-600">
          {subject.score == null ? `${Math.round(Number(subject.progress || 0))}%` : `${Math.round(Number(subject.score || 0))}%`}
        </div>

      </div>

      <div className="mt-4 flex items-center justify-between">

        <span className="text-[10px] font-semibold text-slate-400">
          {subject.score == null ? "Task completion" : "Task completion · score shown above"}
        </span>

        <span className="text-[10px] font-bold text-indigo-600">
          {subject.progress}%
        </span>

      </div>

      <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">

        <motion.div
          initial={{
            width: 0,
          }}
          whileInView={{
            width: `${subject.progress}%`,
          }}
          viewport={{
            once: true,
          }}
          transition={{
            duration: 0.7,
          }}
          className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-purple-600"
        />

      </div>

    </motion.div>
  );
}

/* =====================================================
   ACHIEVEMENT CARD
===================================================== */

function AchievementCard({
  achievement,
}) {
  const Icon =
    achievement.icon;

  return (
    <motion.div
      whileHover={{
        y: -3,
      }}
      className={`rounded-2xl border p-5 ${
        achievement.unlocked
          ? "border-indigo-100 bg-indigo-50/50"
          : "border-slate-200 bg-slate-50 opacity-60"
      }`}
    >

      <div className="flex items-center justify-between">

        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${
            achievement.unlocked
              ? "bg-indigo-100 text-indigo-600"
              : "bg-slate-200 text-slate-400"
          }`}
        >

          <Icon size={20} />

        </div>

        {achievement.unlocked && (

          <CheckCircle2
            size={17}
            className="text-emerald-500"
          />

        )}

      </div>

      <h3 className="mt-4 text-sm font-black text-slate-800">
        {achievement.title}
      </h3>

      <p className="mt-1 text-[10px] leading-5 text-slate-400">
        {achievement.description}
      </p>

    </motion.div>
  );
}

export default Progress;