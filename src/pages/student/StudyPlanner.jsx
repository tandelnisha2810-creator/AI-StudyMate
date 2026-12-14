import React, { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  CheckCircle2,
  Circle,
  Edit,
  Trash2,
  RefreshCw,
  Sparkles,
  Target,
  BookOpen,
  AlertCircle,
  X,
  Save,
  BarChart3,
} from "lucide-react";

import {
  getStudyTasks,
  createStudyTask,
  updateStudyTask,
  completeStudyTask,
  deleteStudyTask,
  rescheduleStudyTask,
  getStudyStats,
  generateAIStudyPlan,
} from "../../services/studyPlannerService";

// ============================================================
// HELPERS
// ============================================================

const today = () => {
  const d = new Date();

  return `${d.getFullYear()}-${String(
    d.getMonth() + 1
  ).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const formatDate = (date) => {
  if (!date) return "";

  return new Date(`${date}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
};

const formatDay = (date) => {
  if (!date) return "";

  return new Date(`${date}T00:00:00`).toLocaleDateString(
    "en-IN",
    {
      weekday: "long",
    }
  );
};

const getWeekDates = (selectedDate) => {
  const date = new Date(`${selectedDate}T00:00:00`);

  const day = date.getDay();

  const difference = day === 0 ? -6 : 1 - day;

  date.setDate(date.getDate() + difference);

  return Array.from({ length: 7 }, (_, index) => {
    const current = new Date(date);

    current.setDate(date.getDate() + index);

    return `${current.getFullYear()}-${String(
      current.getMonth() + 1
    ).padStart(2, "0")}-${String(
      current.getDate()
    ).padStart(2, "0")}`;
  });
};

const priorityStyle = (priority) => {
  if (priority === "High") {
    return "bg-red-50 text-red-600 border-red-200";
  }

  if (priority === "Medium") {
    return "bg-orange-50 text-orange-600 border-orange-200";
  }

  return "bg-green-50 text-green-600 border-green-200";
};

const statusStyle = (status) => {
  if (status === "Completed") {
    return "bg-green-50 text-green-600";
  }

  if (status === "Missed") {
    return "bg-red-50 text-red-600";
  }

  return "bg-blue-50 text-blue-600";
};

const initialForm = {
  title: "",
  subject: "",
  topic: "",
  date: today(),
  startTime: "09:00",
  endTime: "10:00",
  priority: "Medium",
  notes: "",
  examDate: "",
  deadline: "",
  reminderEnabled: true,
  emailReminder: true,
};

// ============================================================
// COMPONENT
// ============================================================

const StudyPlanner = () => {
  const [tasks, setTasks] = useState([]);

  const [stats, setStats] = useState({
    totalTasks: 0,
    completedTasks: 0,
    pendingTasks: 0,
    missedTasks: 0,
    completionPercentage: 0,
    totalStudyHours: 0,
    completedStudyHours: 0,
  });

  const [selectedDate, setSelectedDate] = useState(today());

  const [view, setView] = useState("daily");

  const [showModal, setShowModal] = useState(false);

  const [showAIModal, setShowAIModal] = useState(false);

  const [editingTask, setEditingTask] = useState(null);

  const [form, setForm] = useState(initialForm);

  const [aiForm, setAiForm] = useState({
    examDate: "",
    subjects: "",
    dailyHours: 3,
    difficultSubjects: "",
  });

  const [aiPlan, setAiPlan] = useState([]);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  // ==========================================================
  // LOAD DATA
  // ==========================================================

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [taskResponse, statsResponse] =
        await Promise.all([
          getStudyTasks(),
          getStudyStats(),
        ]);

      setTasks(
        taskResponse?.tasks ||
          taskResponse?.data?.tasks ||
          []
      );

      setStats(
        statsResponse?.stats ||
          statsResponse?.data?.stats ||
          {}
      );
    } catch (err) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load Study Planner."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ==========================================================
  // DAILY / WEEKLY TASKS
  // ==========================================================

  const weekDates = useMemo(
    () => getWeekDates(selectedDate),
    [selectedDate]
  );

  const dailyTasks = useMemo(() => {
    return tasks
      .filter((task) => task.date === selectedDate)
      .sort((a, b) =>
        String(a.startTime).localeCompare(
          String(b.startTime)
        )
      );
  }, [tasks, selectedDate]);

  const weeklyTasks = useMemo(() => {
    return tasks
      .filter((task) => weekDates.includes(task.date))
      .sort((a, b) => {
        if (a.date !== b.date) {
          return a.date.localeCompare(b.date);
        }

        return String(a.startTime).localeCompare(
          String(b.startTime)
        );
      });
  }, [tasks, weekDates]);

  // ==========================================================
  // FORM
  // ==========================================================

  const changeForm = (e) => {
    const { name, value, type, checked } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const openCreate = () => {
    setEditingTask(null);

    setForm({
      ...initialForm,
      date: selectedDate,
    });

    setError("");

    setShowModal(true);
  };

  const openEdit = (task) => {
    setEditingTask(task);

    setForm({
      title: task.title || "",
      subject: task.subject || "",
      topic: task.topic || "",
      date: task.date || today(),
      startTime: task.startTime || "09:00",
      endTime: task.endTime || "10:00",
      priority: task.priority || "Medium",
      notes: task.notes || "",
      examDate: task.examDate || "",
      deadline: task.deadline || "",
      reminderEnabled: task.reminderEnabled !== false,
      emailReminder: task.emailReminder !== false,
    });

    setShowModal(true);
  };

  // ==========================================================
  // SAVE TASK
  // ==========================================================

  const saveTask = async (e) => {
    e.preventDefault();

    if (!form.title.trim()) {
      setError("Task title is required.");
      return;
    }

    if (!form.subject.trim()) {
      setError("Subject is required.");
      return;
    }

    if (form.endTime <= form.startTime) {
      setError("End time must be after start time.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      if (editingTask) {
        await updateStudyTask(
          editingTask._id,
          form
        );

        setMessage("Study task updated successfully.");
      } else {
        await createStudyTask(form);

        setMessage("Study task created successfully.");
      }

      setShowModal(false);

      setEditingTask(null);

      setForm(initialForm);

      await loadData();
    } catch (err) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to save task."
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // COMPLETE
  // ==========================================================

  const completeTask = async (task) => {
    try {
      await completeStudyTask(task._id);

      setMessage("Task completed successfully.");

      await loadData();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Unable to complete task."
      );
    }
  };

  // ==========================================================
  // DELETE
  // ==========================================================

  const removeTask = async (task) => {
    const confirmDelete = window.confirm(
      `Delete "${task.title}"?`
    );

    if (!confirmDelete) return;

    try {
      await deleteStudyTask(task._id);

      setMessage("Task deleted successfully.");

      await loadData();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Unable to delete task."
      );
    }
  };

  // ==========================================================
  // RESCHEDULE
  // ==========================================================

  const rescheduleTask = async (task) => {
    const newDate = window.prompt(
      "Enter new date (YYYY-MM-DD):",
      today()
    );

    if (!newDate) return;

    try {
      await rescheduleStudyTask(
        task._id,
        newDate
      );

      setMessage("Task rescheduled successfully.");

      await loadData();
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Unable to reschedule task."
      );
    }
  };

  // ==========================================================
  // DATE NAVIGATION
  // ==========================================================

  const changeDate = (amount) => {
    const date = new Date(
      `${selectedDate}T00:00:00`
    );

    date.setDate(date.getDate() + amount);

    setSelectedDate(
      `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}-${String(
        date.getDate()
      ).padStart(2, "0")}`
    );
  };

  // ==========================================================
  // AI FORM
  // ==========================================================

  const changeAIForm = (e) => {
    setAiForm({
      ...aiForm,
      [e.target.name]: e.target.value,
    });
  };

  // ==========================================================
  // AI PLAN
  // ==========================================================

  const createAIPlan = async (e) => {
    e.preventDefault();

    const subjects = aiForm.subjects
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const difficultSubjects =
      aiForm.difficultSubjects
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);

    if (!aiForm.examDate) {
      setError("Please select exam date.");
      return;
    }

    if (!subjects.length) {
      setError("Please enter subjects.");
      return;
    }

    try {
      setSaving(true);
      setError("");

      const response =
        await generateAIStudyPlan({
          examDate: aiForm.examDate,
          subjects,
          dailyHours: Number(
            aiForm.dailyHours
          ),
          difficultSubjects,
        });

      setAiPlan(
        response?.plan ||
          response?.data?.plan ||
          []
      );

      setMessage("AI study plan generated.");
    } catch (err) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          "AI plan generation failed."
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // SAVE AI PLAN
  // ==========================================================

  const saveAIPlan = async () => {
    try {
      setSaving(true);

      let count = 0;

      for (const item of aiPlan) {
        await createStudyTask({
          title: item.title,
          subject: item.subject,
          topic: item.topic || "",
          date: item.date,
          startTime: item.startTime,
          endTime: item.endTime,
          priority:
            item.priority || "Medium",
          notes: item.notes || "",
          examDate: aiForm.examDate,
          reminderEnabled: true,
          emailReminder: true,
        });

        count++;
      }

      setMessage(
        `${count} AI study sessions saved.`
      );

      setAiPlan([]);

      setShowAIModal(false);

      await loadData();
    } catch (err) {
      console.error(err);

      setError(
        err?.response?.data?.message ||
          "Unable to save AI plan."
      );
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================
  // TASK CARD
  // ==========================================================

  const TaskCard = ({ task }) => {
    const completed =
      task.status === "Completed";

    const missed =
      task.status === "Missed";

    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
        <div className="flex gap-4">
          <div className="pt-1">
            {completed ? (
              <CheckCircle2 className="h-6 w-6 text-green-500" />
            ) : missed ? (
              <AlertCircle className="h-6 w-6 text-red-500" />
            ) : (
              <Circle className="h-6 w-6 text-gray-300" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h3
                  className={`text-lg font-semibold ${
                    completed
                      ? "text-gray-400 line-through"
                      : "text-gray-800"
                  }`}
                >
                  {task.title}
                </h3>

                <div className="mt-1 flex flex-wrap gap-2 text-sm text-gray-500">
                  <span>
                    {task.subject}
                  </span>

                  {task.topic && (
                    <>
                      <span>•</span>
                      <span>
                        {task.topic}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex gap-2">
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${priorityStyle(
                    task.priority
                  )}`}
                >
                  {task.priority}
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyle(
                    task.status
                  )}`}
                >
                  {task.status}
                </span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-5 text-sm text-gray-500">
              <span className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-blue-500" />

                {task.startTime} -{" "}
                {task.endTime}
              </span>

              {view === "weekly" && (
                <span className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-purple-500" />

                  {formatDate(task.date)}
                </span>
              )}
            </div>

            {task.notes && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3 text-sm text-gray-500">
                {task.notes}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {!completed && (
                <button
                  onClick={() =>
                    completeTask(task)
                  }
                  className="flex items-center gap-1.5 rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-600 hover:bg-green-100"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Complete
                </button>
              )}

              {missed && (
                <button
                  onClick={() =>
                    rescheduleTask(task)
                  }
                  className="flex items-center gap-1.5 rounded-lg bg-orange-50 px-3 py-2 text-xs font-medium text-orange-600 hover:bg-orange-100"
                >
                  <RefreshCw className="h-4 w-4" />
                  Reschedule
                </button>
              )}

              <button
                onClick={() =>
                  openEdit(task)
                }
                className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-3 py-2 text-xs font-medium text-blue-600 hover:bg-blue-100"
              >
                <Edit className="h-4 w-4" />
                Edit
              </button>

              <button
                onClick={() =>
                  removeTask(task)
                }
                className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-100"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================
  // STAT CARD
  // ==========================================================

  const StatCard = ({
    title,
    value,
    subtitle,
    icon: Icon,
    iconBg,
    iconColor,
  }) => {
    return (
      <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-500">
              {title}
            </p>

            <h3 className="mt-2 text-2xl font-bold text-gray-800">
              {value}
            </h3>

            <p className="mt-1 text-xs text-gray-400">
              {subtitle}
            </p>
          </div>

          <div
            className={`rounded-xl p-3 ${iconBg} ${iconColor}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
      </div>
    );
  };

  // ==========================================================
  // RETURN
  // ==========================================================

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl">

        {/* ================================================== */}
        {/* HEADER */}
        {/* ================================================== */}

        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-800 md:text-3xl">
              Study Planner
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Organize your study schedule and
              track your academic progress.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={openCreate}
              className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Add Study Task
            </button>
          </div>
        </div>

        {/* ================================================== */}
        {/* ALERT */}
        {/* ================================================== */}

        {message && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            <span>{error}</span>

            <button
              onClick={() =>
                setError("")
              }
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ================================================== */}
        {/* STATISTICS */}
        {/* ================================================== */}

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Tasks"
            value={stats.totalTasks || 0}
            subtitle={`${stats.totalStudyHours || 0} total hours`}
            icon={Target}
            iconBg="bg-blue-50"
            iconColor="text-blue-600"
          />

          <StatCard
            title="Completed"
            value={stats.completedTasks || 0}
            subtitle={`${stats.completedStudyHours || 0} hours completed`}
            icon={CheckCircle2}
            iconBg="bg-green-50"
            iconColor="text-green-600"
          />

          <StatCard
            title="Pending"
            value={stats.pendingTasks || 0}
            subtitle="Tasks remaining"
            icon={Clock}
            iconBg="bg-orange-50"
            iconColor="text-orange-600"
          />

          <StatCard
            title="Completion Rate"
            value={`${stats.completionPercentage || 0}%`}
            subtitle={`${stats.missedTasks || 0} missed sessions`}
            icon={BarChart3}
            iconBg="bg-purple-50"
            iconColor="text-purple-600"
          />
        </div>

        {/* ================================================== */}
        {/* PROGRESS */}
        {/* ================================================== */}

        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-gray-800">
                Overall Study Progress
              </h2>

              <p className="text-sm text-gray-500">
                Track your planned study sessions.
              </p>
            </div>

            <span className="font-bold text-blue-600">
              {stats.completionPercentage || 0}%
            </span>
          </div>

          <div className="h-3 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{
                width: `${Math.min(
                  stats.completionPercentage || 0,
                  100
                )}%`,
              }}
            />
          </div>
        </div>

        {/* ================================================== */}
        {/* PLANNER CARD */}
        {/* ================================================== */}

        <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">

          {/* TOOLBAR */}

          <div className="flex flex-col gap-4 border-b border-gray-100 p-5 lg:flex-row lg:items-center lg:justify-between">

            <div className="flex items-center gap-2">
              <button
                onClick={() =>
                  changeDate(-1)
                }
                className="rounded-lg border border-gray-200 p-2 text-gray-500 hover:bg-gray-50"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <button
                onClick={() =>
                  setSelectedDate(today())
                }
                className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Today
              </button>

              <button
                onClick={() =>
                  changeDate(1)
                }
                className="rounded-lg border border-gray-200 p-2 text-gray-500 hover:bg-gray-50"
              >
                <ChevronRight className="h-5 w-5" />
              </button>

              <div className="ml-2">
                <p className="font-semibold text-gray-800">
                  {formatDate(selectedDate)}
                </p>

                <p className="text-xs text-gray-400">
                  {formatDay(selectedDate)}
                </p>
              </div>
            </div>

            <div className="flex rounded-lg border border-gray-200 bg-gray-50 p-1">
              <button
                onClick={() =>
                  setView("daily")
                }
                className={`rounded-md px-4 py-2 text-sm font-medium ${
                  view === "daily"
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-gray-500"
                }`}
              >
                Daily
              </button>

              <button
                onClick={() =>
                  setView("weekly")
                }
                className={`rounded-md px-4 py-2 text-sm font-medium ${
                  view === "weekly"
                    ? "bg-white text-blue-600 shadow-sm"
                    : "text-gray-500"
                }`}
              >
                Weekly
              </button>
            </div>
          </div>

          {/* WEEK */}
          {view === "weekly" && (
            <div className="grid grid-cols-2 gap-3 border-b border-gray-100 p-5 sm:grid-cols-4 lg:grid-cols-7">
              {weekDates.map((date) => {
                const count = tasks.filter(
                  (task) =>
                    task.date === date
                ).length;

                return (
                  <button
                    key={date}
                    onClick={() =>
                      setSelectedDate(date)
                    }
                    className={`rounded-xl border p-3 text-left ${
                      date === selectedDate
                        ? "border-blue-300 bg-blue-50"
                        : "border-gray-200 bg-gray-50"
                    }`}
                  >
                    <p className="text-xs text-gray-400">
                      {new Date(
                        `${date}T00:00:00`
                      ).toLocaleDateString(
                        "en-IN",
                        {
                          weekday:
                            "short",
                        }
                      )}
                    </p>

                    <p className="mt-1 font-semibold text-gray-800">
                      {new Date(
                        `${date}T00:00:00`
                      ).getDate()}
                    </p>

                    <p className="mt-1 text-xs text-gray-400">
                      {count} tasks
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* TASK LIST */}

          <div className="p-5">
            {loading ? (
              <div className="flex min-h-[250px] items-center justify-center">
                <RefreshCw className="mr-2 h-5 w-5 animate-spin text-blue-600" />
                <span className="text-gray-500">
                  Loading planner...
                </span>
              </div>
            ) : view === "daily" ? (
              dailyTasks.length === 0 ? (
                <EmptyState
                  onAdd={openCreate}
                />
              ) : (
                <div className="space-y-4">
                  {dailyTasks.map(
                    (task) => (
                      <TaskCard
                        key={
                          task._id
                        }
                        task={task}
                      />
                    )
                  )}
                </div>
              )
            ) : weeklyTasks.length === 0 ? (
              <EmptyState
                onAdd={openCreate}
              />
            ) : (
              <div className="space-y-6">
                {weekDates.map(
                  (date) => {
                    const items =
                      weeklyTasks.filter(
                        (task) =>
                          task.date ===
                          date
                      );

                    if (!items.length)
                      return null;

                    return (
                      <div
                        key={date}
                      >
                        <div className="mb-3 flex items-center gap-3">
                          <div className="h-px flex-1 bg-gray-200" />

                          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                            {formatDate(
                              date
                            )}
                          </span>

                          <div className="h-px flex-1 bg-gray-200" />
                        </div>

                        <div className="space-y-4">
                          {items.map(
                            (task) => (
                              <TaskCard
                                key={
                                  task._id
                                }
                                task={
                                  task
                                }
                              />
                            )
                          )}
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ====================================================== */}
      {/* CREATE / EDIT MODAL */}
      {/* ====================================================== */}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl">

            <div className="flex items-center justify-between border-b border-gray-100 p-5">
              <div>
                <h2 className="text-xl font-bold text-gray-800">
                  {editingTask
                    ? "Edit Study Task"
                    : "Add Study Task"}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Create your study session.
                </p>
              </div>

              <button
                onClick={() =>
                  setShowModal(false)
                }
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={saveTask}
              className="p-5"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

                <Input
                  label="Task Title *"
                  name="title"
                  value={form.title}
                  onChange={changeForm}
                  placeholder="e.g. Learn React Hooks"
                  full
                />

                <Input
                  label="Subject *"
                  name="subject"
                  value={form.subject}
                  onChange={changeForm}
                  placeholder="e.g. Web Development"
                />

                <Input
                  label="Topic"
                  name="topic"
                  value={form.topic}
                  onChange={changeForm}
                  placeholder="e.g. useEffect"
                />

                <Input
                  label="Study Date *"
                  type="date"
                  name="date"
                  value={form.date}
                  onChange={changeForm}
                />

                <Input
                  label="Start Time *"
                  type="time"
                  name="startTime"
                  value={form.startTime}
                  onChange={changeForm}
                />

                <Input
                  label="End Time *"
                  type="time"
                  name="endTime"
                  value={form.endTime}
                  onChange={changeForm}
                />

                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Priority
                  </label>

                  <select
                    name="priority"
                    value={form.priority}
                    onChange={changeForm}
                    className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500"
                  >
                    <option>
                      Low
                    </option>

                    <option>
                      Medium
                    </option>

                    <option>
                      High
                    </option>
                  </select>
                </div>

                <Input
                  label="Exam Date"
                  type="date"
                  name="examDate"
                  value={form.examDate}
                  onChange={changeForm}
                />

                <Input
                  label="Deadline"
                  type="date"
                  name="deadline"
                  value={form.deadline}
                  onChange={changeForm}
                />

                {/* EMAIL REMINDER SETTINGS */}
                <div className="md:col-span-2 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                  <h3 className="text-sm font-semibold text-gray-800">
                    Study Reminders
                  </h3>
                  <p className="mt-1 text-xs text-gray-500">
                    Choose whether AI StudyMate should remind you about this session.
                  </p>

                  <label className="mt-4 flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      name="reminderEnabled"
                      checked={Boolean(form.reminderEnabled)}
                      onChange={changeForm}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>
                      <span className="block text-sm font-medium text-gray-700">Enable study reminders</span>
                      <span className="mt-0.5 block text-xs text-gray-500">Turn reminders on or off for this task.</span>
                    </span>
                  </label>

                  <label className="mt-3 flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      name="emailReminder"
                      checked={Boolean(form.emailReminder)}
                      onChange={changeForm}
                      disabled={!form.reminderEnabled}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed"
                    />
                    <span>
                      <span className={`block text-sm font-medium ${form.reminderEnabled ? "text-gray-700" : "text-gray-400"}`}>Email reminder</span>
                      <span className="mt-0.5 block text-xs text-gray-500">Send an email at the study start time. Your backend must be running.</span>
                    </span>
                  </label>
                </div>

                <div className="md:col-span-2">
                  <label className="mb-2 block text-sm font-medium text-gray-700">
                    Notes
                  </label>

                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={changeForm}
                    rows="4"
                    placeholder="Add study notes..."
                    className="w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3 border-t border-gray-100 pt-5">
                <button
                  type="button"
                  onClick={() =>
                    setShowModal(false)
                  }
                  className="rounded-xl border border-gray-200 px-5 py-2.5 text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />

                  {saving
                    ? "Saving..."
                    : editingTask
                    ? "Update Task"
                    : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* AI MODAL */}
      {/* ====================================================== */}

      {showAIModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl">

            <div className="flex items-center justify-between border-b border-gray-100 p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-purple-50 p-3">
                  <Sparkles className="h-6 w-6 text-purple-600" />
                </div>

                <div>
                  <h2 className="text-xl font-bold text-gray-800">
                    AI Study Planner
                  </h2>

                  <p className="text-sm text-gray-500">
                    Generate a personalized study schedule.
                  </p>
                </div>
              </div>

              <button
                onClick={() =>
                  setShowAIModal(false)
                }
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={createAIPlan}
              className="space-y-5 p-5"
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

                <Input
                  label="Exam Date *"
                  type="date"
                  name="examDate"
                  value={
                    aiForm.examDate
                  }
                  onChange={
                    changeAIForm
                  }
                />

                <Input
                  label="Study Hours Per Day"
                  type="number"
                  min="1"
                  max="12"
                  step="0.5"
                  name="dailyHours"
                  value={
                    aiForm.dailyHours
                  }
                  onChange={
                    changeAIForm
                  }
                />

                <Input
                  label="Subjects *"
                  name="subjects"
                  value={
                    aiForm.subjects
                  }
                  onChange={
                    changeAIForm
                  }
                  placeholder="Java, DBMS, React, AI"
                  full
                />

                <Input
                  label="Difficult Subjects"
                  name="difficultSubjects"
                  value={
                    aiForm.difficultSubjects
                  }
                  onChange={
                    changeAIForm
                  }
                  placeholder="DBMS, Machine Learning"
                  full
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />

                {saving
                  ? "Generating..."
                  : "Generate AI Study Plan"}
              </button>
            </form>

            {aiPlan.length > 0 && (
              <div className="border-t border-gray-100 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      Generated Plan
                    </h3>

                    <p className="text-sm text-gray-500">
                      {aiPlan.length} study sessions
                    </p>
                  </div>

                  <button
                    onClick={saveAIPlan}
                    disabled={saving}
                    className="flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700"
                  >
                    <Save className="h-4 w-4" />
                    Save All
                  </button>
                </div>

                <div className="max-h-[400px] space-y-3 overflow-y-auto">
                  {aiPlan.map(
                    (item, index) => (
                      <div
                        key={index}
                        className="rounded-xl border border-gray-200 bg-gray-50 p-4"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="font-semibold text-gray-800">
                              {item.title}
                            </h4>

                            <p className="mt-1 text-sm text-gray-500">
                              {item.subject}

                              {item.topic &&
                                ` • ${item.topic}`}
                            </p>
                          </div>

                          <span
                            className={`rounded-full border px-3 py-1 text-xs ${priorityStyle(
                              item.priority
                            )}`}
                          >
                            {item.priority}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-500">
                          <span>
                            📅{" "}
                            {formatDate(
                              item.date
                            )}
                          </span>

                          <span>
                            🕐{" "}
                            {item.startTime}{" "}
                            -{" "}
                            {item.endTime}
                          </span>
                        </div>

                        {item.notes && (
                          <p className="mt-3 text-xs text-gray-500">
                            {item.notes}
                          </p>
                        )}
                      </div>
                    )
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================
// INPUT COMPONENT
// ============================================================

const Input = ({
  label,
  name,
  value,
  onChange,
  placeholder,
  type = "text",
  min,
  max,
  step,
  full = false,
}) => {
  return (
    <div
      className={
        full ? "md:col-span-2" : ""
      }
    >
      <label className="mb-2 block text-sm font-medium text-gray-700">
        {label}
      </label>

      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none transition placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      />
    </div>
  );
};

// ============================================================
// EMPTY STATE
// ============================================================

const EmptyState = ({ onAdd }) => {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-gray-50 text-center">
      <div className="rounded-2xl bg-blue-50 p-4">
        <BookOpen className="h-8 w-8 text-blue-600" />
      </div>

      <h3 className="mt-4 text-lg font-semibold text-gray-800">
        No study sessions
      </h3>

      <p className="mt-1 max-w-md text-sm text-gray-500">
        You don't have any study tasks planned for
        this date.
      </p>

      <button
        onClick={onAdd}
        className="mt-5 flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
      >
        <Plus className="h-4 w-4" />
        Add Study Task
      </button>
    </div>
  );
};

export default StudyPlanner;