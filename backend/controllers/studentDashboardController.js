import User from "../models/User.js";
import Note from "../models/Note.js";
import Chat from "../models/Chat.js";
import PdfSummary from "../models/PdfSummary.js";
import VoiceNote from "../models/VoiceNote.js";
import StudyTask from "../models/StudyTask.js";
import Placement from "../models/Placement.js";

function safeTimezone(value) {
  try {
    const zone = String(value || "Asia/Kolkata");
    new Intl.DateTimeFormat("en-US", { timeZone: zone }).format(new Date());
    return zone;
  } catch {
    return "Asia/Kolkata";
  }
}

function dateKeyInTimezone(value, timezone) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function addDays(dateKey, amount) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + amount));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

function zonedMidnightToUtc(dateKey, timezone) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const targetWallTime = Date.UTC(year, month - 1, day, 0, 0, 0);
  let guess = targetWallTime;

  // Iteratively account for the requested timezone's UTC offset.
  for (let i = 0; i < 4; i += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(guess));
    const get = (type) => Number(parts.find((part) => part.type === type)?.value || 0);
    const representedWallTime = Date.UTC(
      get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")
    );
    guess += targetWallTime - representedWallTime;
  }
  return new Date(guess);
}

function taskDurationMinutes(task) {
  const [startHour, startMinute] = String(task.startTime || "").split(":").map(Number);
  const [endHour, endMinute] = String(task.endTime || "").split(":").map(Number);
  if ([startHour, startMinute, endHour, endMinute].some((value) => !Number.isFinite(value))) return 0;
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  return end > start ? end - start : 0;
}

function getCompletedTaskActivityDay(task, timezone) {
  if (task.completedAt) return dateKeyInTimezone(task.completedAt, timezone);
  if (task.status === "Completed" && /^\d{4}-\d{2}-\d{2}$/.test(task.date || "")) return task.date;
  return null;
}

function currentActivityStreak(activityDays, todayKey) {
  const yesterdayKey = addDays(todayKey, -1);
  let cursor = activityDays.has(todayKey) ? todayKey : activityDays.has(yesterdayKey) ? yesterdayKey : null;
  let streak = 0;
  while (cursor && activityDays.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

function formatDuration(minutes) {
  const value = Math.max(0, Number(minutes) || 0);
  if (value < 60) return `${value} min`;
  const hours = Math.floor(value / 60);
  const remainder = value % 60;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
}

export async function getStudentDashboard(req, res) {
  try {
    const firebaseUID = String(req.user?.uid || "").trim();
    if (!firebaseUID) {
      return res.status(401).json({ success: false, message: "Please sign in to view your dashboard." });
    }

    const timezone = safeTimezone(req.query.timezone);
    const now = new Date();
    const todayKey = dateKeyInTimezone(now, timezone);
    const tomorrowKey = addDays(todayKey, 1);
    const weekday = new Date(`${todayKey}T00:00:00Z`).getUTCDay();
    const mondayOffset = (weekday + 6) % 7;
    const weekStartKey = addDays(todayKey, -mondayOffset);
    const monthStartKey = `${todayKey.slice(0, 7)}-01`;
    const nextMonthKey = (() => {
      const [year, month] = todayKey.slice(0, 7).split("-").map(Number);
      const date = new Date(Date.UTC(year, month, 1));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
    })();
    const yearStartKey = addDays(todayKey, -365);
    const weekStartUtc = zonedMidnightToUtc(weekStartKey, timezone);
    const tomorrowUtc = zonedMidnightToUtc(tomorrowKey, timezone);
    const monthStartUtc = zonedMidnightToUtc(monthStartKey, timezone);
    const nextMonthUtc = zonedMidnightToUtc(nextMonthKey, timezone);
    const yearStartUtc = zonedMidnightToUtc(yearStartKey, timezone);

    const [profile, todayTasks, pendingTasks, completedThisWeek, completedThisMonthCount, activityRecords] = await Promise.all([
      User.findOne({ firebaseUID }).select("firebaseUID name email photoURL role isActive").lean(),
      StudyTask.find({ userId: firebaseUID, date: todayKey })
        .select("title subject topic date startTime endTime priority status completedAt createdAt updatedAt")
        .sort({ startTime: 1 })
        .limit(100)
        .lean(),
      StudyTask.find({ userId: firebaseUID, status: "Pending", date: { $gte: todayKey } })
        .select("title subject topic date startTime endTime priority status")
        .sort({ date: 1, startTime: 1 })
        .limit(100)
        .lean(),
      StudyTask.find({
        userId: firebaseUID,
        status: "Completed",
        $or: [
          { completedAt: { $gte: weekStartUtc, $lt: tomorrowUtc } },
          { completedAt: null, date: { $gte: weekStartKey, $lte: todayKey } },
        ],
      }).select("title subject topic date startTime endTime status completedAt createdAt updatedAt").limit(1000).lean(),
      StudyTask.countDocuments({
        userId: firebaseUID,
        status: "Completed",
        $or: [
          { completedAt: { $gte: monthStartUtc, $lt: nextMonthUtc } },
          { completedAt: null, date: { $gte: monthStartKey, $lt: nextMonthKey } },
        ],
      }),
      Promise.all([
        Note.find({ userId: firebaseUID }).select("createdAt updatedAt").sort({ updatedAt: -1 }).limit(500).lean(),
        Chat.find({ userId: firebaseUID }).select("createdAt updatedAt messages.createdAt").sort({ updatedAt: -1 }).limit(500).lean(),
        PdfSummary.find({ userId: firebaseUID }).select("createdAt updatedAt").sort({ updatedAt: -1 }).limit(500).lean(),
        VoiceNote.find({ userId: firebaseUID }).select("createdAt updatedAt").sort({ updatedAt: -1 }).limit(500).lean(),
        StudyTask.find({
          userId: firebaseUID,
          status: "Completed",
          $or: [
            { completedAt: { $gte: yearStartUtc, $lt: tomorrowUtc } },
            { completedAt: null, date: { $gte: yearStartKey, $lte: todayKey } },
          ],
        }).select("date completedAt createdAt updatedAt status").sort({ completedAt: -1, date: -1 }).limit(1000).lean(),
        Placement.find({ firebaseUID }).select("type score totalQuestions completedAt createdAt updatedAt").sort({ updatedAt: -1 }).limit(500).lean(),
      ]),
    ]);

    const [notes, chats, pdfs, voiceNotes, completedTaskActivityRecords, placementRecords] = activityRecords;

    // The profile is linked by the verified Firebase UID. Prefer the Firebase display name
    // when it is a real display name; otherwise use the matching MongoDB profile.
    const authName = String(req.user?.name || "").trim();
    const email = String(req.user?.email || profile?.email || "").trim();
    const emailPrefix = email.includes("@") ? email.split("@")[0] : "";
    const authNameLooksLikeEmailFallback = !authName || authName.toLowerCase() === emailPrefix.toLowerCase() || authName === "Student";
    const name = (!authNameLooksLikeEmailFallback ? authName : "") || String(profile?.name || "").trim() || authName || emailPrefix || "Student";
    const photoURL = String(req.user?.picture || profile?.photoURL || "").trim();

    const todayCompletedTasks = todayTasks.filter((task) => task.status === "Completed").length;
    const todayProgressPercent = todayTasks.length ? Math.round((todayCompletedTasks / todayTasks.length) * 100) : 0;

    const completedMinutesThisWeek = completedThisWeek.reduce((sum, task) => {
      const activityDay = getCompletedTaskActivityDay(task, timezone) || task.date;
      if (!activityDay || activityDay < weekStartKey || activityDay > todayKey) return sum;
      return sum + taskDurationMinutes(task);
    }, 0);

    const scoredTests = placementRecords.filter((record) =>
      ["aptitude", "technical"].includes(record.type) &&
      record.completedAt &&
      Number(record.totalQuestions) > 0 &&
      Number.isFinite(Number(record.score))
    );
    const scoredQuestionTotal = scoredTests.reduce((sum, record) => sum + Number(record.totalQuestions || 0), 0);
    const correctAnswerTotal = scoredTests.reduce((sum, record) => sum + Number(record.score || 0), 0);
    const placementScore = scoredQuestionTotal > 0
      ? Math.max(0, Math.min(100, Math.round((correctAnswerTotal / scoredQuestionTotal) * 100)))
      : null;

    const activityDays = new Set();
    const addActivityDate = (value) => {
      const key = dateKeyInTimezone(value, timezone);
      if (key && key >= yearStartKey && key <= todayKey) activityDays.add(key);
    };
    for (const record of [...notes, ...pdfs, ...voiceNotes]) {
      addActivityDate(record.createdAt);
      addActivityDate(record.updatedAt);
    }
    for (const chat of chats) {
      addActivityDate(chat.createdAt);
      addActivityDate(chat.updatedAt);
      for (const message of chat.messages || []) addActivityDate(message.createdAt);
    }
    for (const record of placementRecords) {
      addActivityDate(record.createdAt);
      addActivityDate(record.completedAt);
    }
    for (const task of completedTaskActivityRecords) {
      addActivityDate(task.completedAt || task.date);
    }
    const learningStreak = currentActivityStreak(activityDays, todayKey);

    const mappedTodayTasks = todayTasks.map((task) => {
      const durationMinutes = taskDurationMinutes(task);
      return {
        id: String(task._id),
        title: task.title,
        subject: task.subject,
        topic: task.topic || "",
        date: task.date,
        startTime: task.startTime,
        endTime: task.endTime,
        durationMinutes,
        duration: formatDuration(durationMinutes),
        priority: task.priority,
        status: task.status,
      };
    });

    const nextTask = pendingTasks
      .slice()
      .sort((a, b) => {
        const priorityWeight = { High: 0, Medium: 1, Low: 2 };
        if (a.date === b.date) {
          const priorityDifference = (priorityWeight[a.priority] ?? 1) - (priorityWeight[b.priority] ?? 1);
          return priorityDifference || String(a.startTime).localeCompare(String(b.startTime));
        }
        return String(a.date).localeCompare(String(b.date));
      })[0];

    const recommendation = nextTask
      ? {
          title: nextTask.title || "Continue your study plan",
          subject: nextTask.subject || "Study Planner",
          description: `${nextTask.subject || "Your next topic"}${nextTask.topic ? ` • ${nextTask.topic}` : ""} is your next pending task scheduled for ${nextTask.date} at ${nextTask.startTime}.`,
          durationMinutes: taskDurationMinutes(nextTask),
          date: nextTask.date,
          priority: nextTask.priority,
        }
      : {
          title: "Plan your next study session",
          subject: "Study Planner",
          description: "You have no pending future tasks saved. Add a study task in the Planner to get a recommendation based on your own schedule.",
          durationMinutes: 0,
          date: "",
          priority: "Medium",
        };

    return res.status(200).json({
      success: true,
      user: {
        name,
        email,
        photoURL,
      },
      stats: {
        completedPlanHoursThisWeek: Math.round((completedMinutesThisWeek / 60) * 10) / 10,
        completedTasksThisMonth: completedThisMonthCount,
        learningStreak,
        placementScore,
        placementTestsCount: scoredTests.length,
      },
      todayProgress: {
        percentage: todayProgressPercent,
        completedTasks: todayCompletedTasks,
        totalTasks: todayTasks.length,
        completedMinutes: todayTasks.filter((task) => task.status === "Completed").reduce((sum, task) => sum + taskDurationMinutes(task), 0),
        plannedMinutes: todayTasks.reduce((sum, task) => sum + taskDurationMinutes(task), 0),
      },
      todayTasks: mappedTodayTasks,
      recommendation,
      methodology: {
        completedPlanHours: "Scheduled duration of tasks marked Completed during this week; the app does not currently record actual study timer minutes.",
        learningStreak: "Consecutive local calendar days with saved module activity (notes, chat messages, PDF/voice records, placement records or completed study tasks).",
        placementScore: "Correct answers divided by total questions across completed Aptitude and Technical attempts. Interview ratings are not mixed into the percentage.",
      },
    });
  } catch (error) {
    console.error("[Student Dashboard] Failed to load dashboard:", error);
    return res.status(500).json({ success: false, message: "Could not load your dashboard data." });
  }
}
