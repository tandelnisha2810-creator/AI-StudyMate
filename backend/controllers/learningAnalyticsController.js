import Note from "../models/Note.js";
import StudyTask from "../models/StudyTask.js";
import VoiceNote from "../models/VoiceNote.js";
import PdfSummary from "../models/PdfSummary.js";
import Chat from "../models/Chat.js";
import Placement from "../models/Placement.js";
import User from "../models/User.js";
import LearningActivity from "../models/LearningActivity.js";
import SubjectProgress from "../models/SubjectProgress.js";

const MODULE_TYPES = [
  "ai_chat",
  "note",
  "voice_note",
  "pdf_summary",
  "planner",
  "placement",
  "study",
  "other",
];

function getUid(req) {
  return String(req.user?.uid || req.user?.firebaseUID || "").trim();
}

function asNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function validTimeZone(value) {
  const candidate = String(value || "UTC").trim() || "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return "UTC";
  }
}

function timeZoneParts(value, timeZone = "UTC") {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;
  return { year: Number(get("year")), month: Number(get("month")), day: Number(get("day")) };
}

// Calendar dates are stored as UTC-midnight date objects internally so that
// date arithmetic is independent of the server's operating-system timezone.
function calendarDateKey(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

function dateKeyInTimeZone(value, timeZone = "UTC") {
  const parts = timeZoneParts(value, timeZone);
  if (!parts) return null;
  return `${String(parts.year).padStart(4, "0")}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

function startOfCalendarDayInTimeZone(date, timeZone = "UTC") {
  const parts = timeZoneParts(date, timeZone);
  if (!parts) return new Date(Date.UTC(1970, 0, 1));
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
}

function dateTimeFor(type, doc) {
  // For planner tasks, use completion or creation time. Automated status updates
  // (for example, marking a task missed) should not create a fake study streak.
  if (type === "planner") return doc.completedAt || doc.createdAt || null;
  if (type === "placement") return doc.completedAt || doc.updatedAt || doc.createdAt || null;
  if (type === "ai_chat") return doc.updatedAt || doc.createdAt || null;
  if (type === "activity") return doc.occurredAt || doc.createdAt || null;
  if (type === "note" || type === "voice_note" || type === "pdf_summary") return doc.updatedAt || doc.createdAt || null;
  return doc.createdAt || doc.updatedAt || null;
}

function taskDurationMinutes(task) {
  if (!task.startTime || !task.endTime) return 0;
  const parse = (value) => {
    const match = /^(\d{2}):(\d{2})$/.exec(String(value));
    return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  };
  const start = parse(task.startTime);
  const end = parse(task.endTime);
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? end - start : 0;
}

function safeDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function addRecent(target, type, doc, overrides = {}) {
  const when = safeDate(overrides.occurredAt || dateTimeFor(type, doc));
  const defaultLabels = {
    ai_chat: "AI Chat Session",
    note: "Study Note",
    voice_note: "Voice Note",
    pdf_summary: "PDF Summary",
    planner: "Study Plan",
    placement: "Placement Practice",
    study: "Study Activity",
    other: "Learning Activity",
    activity: "Learning Activity",
  };
  let description = "";
  if (type === "ai_chat") {
    description = `${Array.isArray(doc.messages) ? doc.messages.length : asNumber(doc.messageCount)} messages`;
  } else if (type === "note") {
    description = [doc.category, doc.topic, doc.wordCount ? `${doc.wordCount} words` : ""]
      .filter(Boolean).join(" · ");
  } else if (type === "voice_note") {
    const seconds = asNumber(doc.duration);
    description = [doc.status, seconds ? `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s recorded` : ""].filter(Boolean).join(" · ");
  } else if (type === "pdf_summary") {
    description = [doc.status, doc.pages ? `${doc.pages} pages` : ""].filter(Boolean).join(" · ");
  } else if (type === "planner") {
    description = [doc.subject, doc.status, doc.priority ? `${doc.priority} priority` : ""].filter(Boolean).join(" · ");
  } else if (type === "placement") {
    const label = doc.type ? String(doc.type).replace(/_/g, " ") : "practice";
    let scoreLabel = "";
    if (doc.score !== null && doc.score !== undefined) {
      if (doc.type === "interview") {
        scoreLabel = `Interview rating: ${doc.score}/10`;
      } else if (doc.type === "aptitude" || doc.type === "technical") {
        const total = asNumber(doc.totalQuestions) || (Array.isArray(doc.questions) ? doc.questions.length : 0);
        scoreLabel = total > 0 ? `Score: ${doc.score}/${total}` : `Score: ${doc.score}`;
      }
    }
    description = [label, doc.completedAt ? "Completed" : "In progress", scoreLabel].filter(Boolean).join(" · ");
  } else if (type === "activity" || type === "study" || type === "other") {
    description = doc.description || doc.subject || doc.type || "";
  }

  target.push({
    id: String(doc._id || `${type}-${when?.getTime() || Date.now()}`),
    type: type === "activity" ? (MODULE_TYPES.includes(doc.type) ? doc.type : "other") : type,
    title: String(overrides.title || doc.title || defaultLabels[type] || "Learning Activity"),
    description: String(overrides.description ?? description ?? ""),
    occurredAt: when,
  });
}

function getPeriodBuckets(period, now, timeZone = "UTC") {
  const today = startOfCalendarDayInTimeZone(now, timeZone);
  if (period === "Year") {
    const buckets = [];
    for (let offset = 11; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - offset, 1));
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      buckets.push({ key, label: date.toLocaleString("en", { month: "short", timeZone: "UTC" }), count: 0, date: key });
    }
    return buckets;
  }

  const totalDays = period === "Month" ? 30 : 7;
  const buckets = [];
  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - offset);
    const key = calendarDateKey(date);
    buckets.push({
      key,
      label: period === "Week"
        ? date.toLocaleString("en", { weekday: "short", timeZone: "UTC" })
        : String(date.getUTCDate()),
      count: 0,
      date: key,
    });
  }
  return buckets;
}

function applyEventToBuckets(buckets, type, doc, timeZone = "UTC") {
  const when = safeDate(dateTimeFor(type, doc));
  if (!when) return;
  const eventDayKey = dateKeyInTimeZone(when, timeZone);
  if (!eventDayKey) return;
  const key = buckets.length && buckets[0].key.length === 7
    ? eventDayKey.slice(0, 7)
    : eventDayKey;
  const bucket = buckets.find((item) => item.key === key);
  if (bucket) bucket.count += 1;
}

function calculateStreaks(dates, now, timeZone = "UTC") {
  const unique = new Set(dates.filter(Boolean));
  const todayKey = dateKeyInTimeZone(now, timeZone);
  const yesterday = startOfCalendarDayInTimeZone(now, timeZone);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yesterdayKey = calendarDateKey(yesterday);
  let cursorKey = unique.has(todayKey) ? todayKey : yesterdayKey;
  let currentStreak = 0;
  while (unique.has(cursorKey)) {
    currentStreak += 1;
    const cursor = new Date(`${cursorKey}T00:00:00.000Z`);
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    cursorKey = calendarDateKey(cursor);
  }

  const sorted = [...unique].sort();
  let longestStreak = 0;
  let run = 0;
  let previous = null;
  for (const key of sorted) {
    const current = new Date(`${key}T00:00:00.000Z`);
    if (previous) {
      const dayGap = Math.round((current.getTime() - previous.getTime()) / 86400000);
      run = dayGap === 1 ? run + 1 : 1;
    } else {
      run = 1;
    }
    longestStreak = Math.max(longestStreak, run);
    previous = current;
  }
  return { currentStreak, longestStreak, activeDays: unique.size };
}

function aggregatePlacement(records) {
  const result = {
    total: records.length,
    completed: 0,
    resumesAnalyzed: 0,
    testsStarted: 0,
    testsCompleted: 0,
    interviewsStarted: 0,
    interviewsCompleted: 0,
    questionsGenerated: 0,
    questionsAttempted: 0,
    correctAnswers: 0,
    wrongAnswers: 0,
    accuracy: 0,
    averagePlacementScore: null,
    averageInterviewRating: null,
  };
  const testPercentages = [];
  const interviewRatings = [];

  for (const record of records) {
    const type = record.type;
    const completed = Boolean(record.completedAt);
    if (completed) result.completed += 1;
    if (type === "resume") result.resumesAnalyzed += 1;

    if (type === "interview") {
      result.interviewsStarted += 1;
      if (completed) {
        result.interviewsCompleted += 1;
        const rating = Number(record.score);
        if (record.score !== null && record.score !== undefined && Number.isFinite(rating) && rating >= 1 && rating <= 10) {
          interviewRatings.push(rating);
        }
      }
    }

    if (type === "aptitude" || type === "technical") {
      result.testsStarted += 1;
      const questionCount = asNumber(record.totalQuestions) || (Array.isArray(record.questions) ? record.questions.length : 0);
      result.questionsGenerated += questionCount;
      if (!completed) continue;
      result.testsCompleted += 1;
      const answered = Array.isArray(record.answers)
        ? record.answers.filter((answer) => answer !== null && answer !== undefined && answer !== "").length
        : 0;
      result.questionsAttempted += answered;
      if (questionCount > 0 && record.score !== null && record.score !== undefined) {
        const correct = Math.max(0, Math.min(questionCount, asNumber(record.score)));
        result.correctAnswers += correct;
        testPercentages.push((correct / questionCount) * 100);
      }
    }
  }

  result.wrongAnswers = Math.max(0, result.questionsAttempted - result.correctAnswers);
  result.accuracy = result.questionsAttempted
    ? Math.round((result.correctAnswers / result.questionsAttempted) * 100)
    : 0;
  result.averagePlacementScore = testPercentages.length
    ? Math.round(testPercentages.reduce((sum, score) => sum + score, 0) / testPercentages.length)
    : null;
  result.averageInterviewRating = interviewRatings.length
    ? Math.round((interviewRatings.reduce((sum, score) => sum + score, 0) / interviewRatings.length) * 10) / 10
    : null;
  return result;
}

export async function getLearningDashboard(req, res) {
  try {
    const userId = getUid(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: "Could not identify the signed-in user." });
    }

    const period = ["Week", "Month", "Year"].includes(req.query.period) ? req.query.period : "Week";
    const timeZone = validTimeZone(req.query.timezone);
    const now = new Date();
    const today = startOfCalendarDayInTimeZone(now, timeZone);
    // The Year chart shows 12 calendar-month buckets in the browser's timezone.
    const yearStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1));
    const yearStartKey = calendarDateKey(yearStart);
    // Streak metrics cover the trailing 365 calendar days in the user's timezone.
    const streakStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 364));
    const streakStartKey = calendarDateKey(streakStart);
    // Query one day earlier to include events near midnight at positive UTC offsets;
    // then filter all event dates by local calendar key below.
    const historyQueryStart = new Date(yearStart.getTime() - 86400000);
    const buckets = getPeriodBuckets(period, now, timeZone);

    const taskSelect = "title subject topic date startTime endTime priority notes status completedAt createdAt updatedAt";
    const placementSelect = "type title score totalQuestions answers questions completedAt createdAt updatedAt";

    const [
      user,
      noteStatsRows,
      allTasks,
      voiceStatsRows,
      pdfStatsRows,
      chatStatsRows,
      placementRecords,
      savedSubjects,
      manualActivityCount,
      recentNotes,
      recentChats,
      recentVoiceNotes,
      recentPdfs,
      recentTasks,
      recentPlacements,
      recentManualActivities,
      historyNotes,
      historyChats,
      historyVoiceNotes,
      historyPdfs,
      historyManualActivities,
    ] = await Promise.all([
      User.findOne({ firebaseUID: userId }).select("name email photoURL role createdAt lastLogin").lean(),
      Note.aggregate([
        { $match: { userId } },
        { $group: {
          _id: null,
          total: { $sum: 1 },
          totalWords: { $sum: { $ifNull: ["$wordCount", 0] } },
          pinned: { $sum: { $cond: ["$isPinned", 1, 0] } },
          favorites: { $sum: { $cond: ["$isFavorite", 1, 0] } },
        } },
      ]),
      StudyTask.find({ userId }).select(taskSelect).lean(),
      VoiceNote.aggregate([
        { $match: { userId } },
        { $group: {
          _id: null,
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
          processing: { $sum: { $cond: [{ $eq: ["$status", "processing"] }, 1, 0] } },
          totalDurationSeconds: { $sum: { $ifNull: ["$duration", 0] } },
          totalListeningSeconds: { $sum: { $ifNull: ["$listeningSeconds", 0] } },
          transcriptCount: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$transcript", ""] } }, 0] }, 1, 0] } },
          summaryCount: { $sum: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$summary", ""] } }, 0] }, 1, 0] } },
          favorites: { $sum: { $cond: ["$isFavorite", 1, 0] } },
          pinned: { $sum: { $cond: ["$isPinned", 1, 0] } },
        } },
      ]),
      PdfSummary.aggregate([
        { $match: { userId } },
        { $group: {
          _id: null,
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] } },
          failed: { $sum: { $cond: [{ $eq: ["$status", "failed"] }, 1, 0] } },
          processing: { $sum: { $cond: [{ $eq: ["$status", "processing"] }, 1, 0] } },
          completedPages: { $sum: { $cond: [{ $eq: ["$status", "completed"] }, { $ifNull: ["$pages", 0] }, 0] } },
          totalFileBytes: { $sum: { $ifNull: ["$fileSize", 0] } },
        } },
      ]),
      Chat.aggregate([
        { $match: { userId } },
        { $project: {
          messageCount: { $size: { $ifNull: ["$messages", []] } },
          userMessageCount: { $size: { $filter: { input: { $ifNull: ["$messages", []] }, as: "message", cond: { $eq: ["$$message.role", "user"] } } } },
          assistantMessageCount: { $size: { $filter: { input: { $ifNull: ["$messages", []] }, as: "message", cond: { $eq: ["$$message.role", "assistant"] } } } },
        } },
        { $group: {
          _id: null,
          total: { $sum: 1 },
          totalMessages: { $sum: "$messageCount" },
          userMessages: { $sum: "$userMessageCount" },
          assistantMessages: { $sum: "$assistantMessageCount" },
        } },
      ]),
      Placement.find({ firebaseUID: userId }).select(placementSelect).lean(),
      SubjectProgress.find({ userId }).select("subject questionsPracticed score progress lastPracticedAt updatedAt").sort({ lastPracticedAt: -1 }).lean(),
      LearningActivity.countDocuments({ userId }),
      Note.find({ userId }).select("title category topic wordCount createdAt updatedAt").sort({ updatedAt: -1, createdAt: -1 }).limit(8).lean(),
      Chat.find({ userId }).select("title messages createdAt updatedAt").sort({ updatedAt: -1 }).limit(8).lean(),
      VoiceNote.find({ userId }).select("title status duration createdAt updatedAt").sort({ updatedAt: -1, createdAt: -1 }).limit(8).lean(),
      PdfSummary.find({ userId }).select("originalName status pages createdAt updatedAt").sort({ updatedAt: -1, createdAt: -1 }).limit(8).lean(),
      StudyTask.find({ userId }).select(taskSelect).sort({ updatedAt: -1, createdAt: -1 }).limit(8).lean(),
      Placement.find({ firebaseUID: userId }).select("type title score totalQuestions completedAt createdAt updatedAt").sort({ updatedAt: -1, createdAt: -1 }).limit(8).lean(),
      LearningActivity.find({ userId }).select("type title description subject durationMinutes score occurredAt createdAt").sort({ occurredAt: -1 }).limit(8).lean(),
      Note.find({ userId, $or: [{ createdAt: { $gte: historyQueryStart } }, { updatedAt: { $gte: historyQueryStart } }] }).select("title category topic wordCount createdAt updatedAt").sort({ updatedAt: -1, createdAt: -1 }).lean(),
      Chat.find({ userId, updatedAt: { $gte: historyQueryStart } }).select("title createdAt updatedAt").sort({ updatedAt: -1 }).lean(),
      VoiceNote.find({ userId, $or: [{ createdAt: { $gte: historyQueryStart } }, { updatedAt: { $gte: historyQueryStart } }] }).select("title status duration createdAt updatedAt").sort({ updatedAt: -1, createdAt: -1 }).lean(),
      PdfSummary.find({ userId, $or: [{ createdAt: { $gte: historyQueryStart } }, { updatedAt: { $gte: historyQueryStart } }] }).select("originalName status pages createdAt updatedAt").sort({ updatedAt: -1, createdAt: -1 }).lean(),
      LearningActivity.find({ userId, $or: [{ occurredAt: { $gte: historyQueryStart } }, { createdAt: { $gte: historyQueryStart } }] }).select("type title description subject durationMinutes score occurredAt createdAt").sort({ occurredAt: -1, createdAt: -1 }).lean(),
    ]);

    const noteStats = noteStatsRows[0] || { total: 0, totalWords: 0, pinned: 0, favorites: 0 };
    const voiceStats = voiceStatsRows[0] || { total: 0, completed: 0, failed: 0, processing: 0, totalDurationSeconds: 0, totalListeningSeconds: 0, transcriptCount: 0, summaryCount: 0, favorites: 0, pinned: 0 };
    const pdfStats = pdfStatsRows[0] || { total: 0, completed: 0, failed: 0, processing: 0, completedPages: 0, totalFileBytes: 0 };
    const chatStats = chatStatsRows[0] || { total: 0, totalMessages: 0, userMessages: 0, assistantMessages: 0 };
    const placement = aggregatePlacement(placementRecords);

    const totalTasks = allTasks.length;
    const completedTasks = allTasks.filter((task) => task.status === "Completed").length;
    const pendingTasks = allTasks.filter((task) => task.status === "Pending").length;
    const missedTasks = allTasks.filter((task) => task.status === "Missed").length;
    const scheduledMinutes = allTasks.reduce((sum, task) => sum + taskDurationMinutes(task), 0);
    const completedPlannedMinutes = allTasks
      .filter((task) => task.status === "Completed")
      .reduce((sum, task) => sum + taskDurationMinutes(task), 0);
    const completedPlannerTasks = allTasks.filter((task) => task.status === "Completed").length;
    const plannerCompletionRate = totalTasks ? Math.round((completedPlannerTasks / totalTasks) * 100) : 0;
    const priorityCounts = {
      high: allTasks.filter((task) => task.priority === "High").length,
      medium: allTasks.filter((task) => task.priority === "Medium").length,
      low: allTasks.filter((task) => task.priority === "Low").length,
    };
    const todayKey = calendarDateKey(today);
    const upcomingTasks = allTasks.filter((task) => task.status === "Pending" && task.date >= todayKey).length;

    const subjectMap = new Map();
    for (const task of allTasks) {
      const name = String(task.subject || "Other").trim() || "Other";
      if (!subjectMap.has(name)) subjectMap.set(name, { subject: name, totalTasks: 0, completedTasks: 0, pendingTasks: 0, missedTasks: 0, questionsPracticed: 0, score: null, progress: 0, lastPracticedAt: null });
      const entry = subjectMap.get(name);
      entry.totalTasks += 1;
      if (task.status === "Completed") entry.completedTasks += 1;
      else if (task.status === "Missed") entry.missedTasks += 1;
      else entry.pendingTasks += 1;
      const activityDate = safeDate(task.completedAt || task.updatedAt || task.createdAt);
      if (activityDate && (!entry.lastPracticedAt || activityDate > new Date(entry.lastPracticedAt))) entry.lastPracticedAt = activityDate;
    }
    for (const saved of savedSubjects) {
      const name = String(saved.subject || "Other").trim() || "Other";
      const existing = subjectMap.get(name) || { subject: name, totalTasks: 0, completedTasks: 0, pendingTasks: 0, missedTasks: 0, questionsPracticed: 0, score: null, progress: 0, lastPracticedAt: null };
      existing.questionsPracticed = asNumber(saved.questionsPracticed);
      // SubjectProgress has schema defaults of zero. Do not present a default zero as a real
      // practice score unless the student actually recorded practice/questions or a positive score.
      const hasSavedScore = existing.questionsPracticed > 0 || asNumber(saved.score) > 0;
      existing.score = hasSavedScore ? Math.round(asNumber(saved.score)) : null;
      const derivedTaskProgress = existing.totalTasks
        ? Math.round((existing.completedTasks / existing.totalTasks) * 100)
        : 0;
      existing.progress = asNumber(saved.progress) > 0 || existing.totalTasks === 0
        ? Math.round(asNumber(saved.progress))
        : derivedTaskProgress;
      existing.lastPracticedAt = saved.lastPracticedAt || existing.lastPracticedAt;
      subjectMap.set(name, existing);
    }
    const subjects = [...subjectMap.values()].map((subject) => ({
      ...subject,
      progress: Math.max(0, Math.min(100, subject.progress || (subject.totalTasks ? Math.round((subject.completedTasks / subject.totalTasks) * 100) : 0))),
      metric: subject.score === null ? "task completion" : "saved practice score",
    })).sort((a, b) => (b.totalTasks - a.totalTasks) || (b.progress - a.progress)).slice(0, 24);

    const historyByModule = [
      ["note", historyNotes],
      ["ai_chat", historyChats],
      ["voice_note", historyVoiceNotes],
      ["pdf_summary", historyPdfs],
      ["activity", historyManualActivities],
    ];
    const chartEvents = [];
    const activityDayKeys = [];
    for (const [type, records] of historyByModule) {
      for (const doc of records) {
        const when = safeDate(dateTimeFor(type, doc));
        const localKey = when ? dateKeyInTimeZone(when, timeZone) : null;
        if (!when || !localKey || localKey < yearStartKey) continue;
        chartEvents.push({ type, doc, occurredAt: when });
        activityDayKeys.push(localKey);
      }
    }

    // Use the full all-time task and placement query for the chart as well,
    // avoiding a separate capped history query that could silently omit data.
    for (const [type, records] of [["planner", allTasks], ["placement", placementRecords]]) {
      for (const doc of records) {
        const when = safeDate(dateTimeFor(type, doc));
        const localKey = when ? dateKeyInTimeZone(when, timeZone) : null;
        if (!when || !localKey || localKey < yearStartKey) continue;
        chartEvents.push({ type, doc, occurredAt: when });
        activityDayKeys.push(localKey);
      }
    }

    for (const event of chartEvents) {
      applyEventToBuckets(buckets, event.type, { ...event.doc, ...(event.type === "activity" ? { occurredAt: event.occurredAt } : {}) }, timeZone);
    }
    const streakDayKeys = activityDayKeys.filter((key) => key && key >= streakStartKey);
    const streaks = calculateStreaks(streakDayKeys, now, timeZone);

    const recent = [];
    recentNotes.forEach((doc) => addRecent(recent, "note", doc, { title: doc.title }));
    recentChats.forEach((doc) => addRecent(recent, "ai_chat", doc, { title: doc.title }));
    recentVoiceNotes.forEach((doc) => addRecent(recent, "voice_note", doc, { title: doc.title }));
    recentPdfs.forEach((doc) => addRecent(recent, "pdf_summary", { ...doc, title: doc.originalName }, { title: doc.originalName }));
    recentTasks.forEach((doc) => addRecent(recent, "planner", doc, { title: doc.title }));
    recentPlacements.forEach((doc) => addRecent(recent, "placement", doc, { title: doc.title || `${doc.type || "Placement"} practice` }));
    recentManualActivities.forEach((doc) => addRecent(recent, "activity", doc, { occurredAt: doc.occurredAt }));
    recent.sort((a, b) => new Date(b.occurredAt || 0) - new Date(a.occurredAt || 0));
    const recentActivities = recent.filter((item, index, list) => list.findIndex((other) => other.id === item.id) === index).slice(0, 15);

    const totalActivities = asNumber(chatStats.total) + asNumber(noteStats.total) + asNumber(voiceStats.total) + asNumber(pdfStats.total) + totalTasks + placement.total + manualActivityCount;
    const moduleProgress = [
      { type: "ai_chat", label: "AI Chat", count: asNumber(chatStats.total), completed: asNumber(chatStats.total), detail: `${asNumber(chatStats.totalMessages)} saved messages` },
      { type: "note", label: "Notes", count: asNumber(noteStats.total), completed: asNumber(noteStats.total), detail: `${asNumber(noteStats.totalWords)} saved words` },
      { type: "voice_note", label: "Voice Notes", count: asNumber(voiceStats.total), completed: asNumber(voiceStats.completed), detail: `${Math.round(asNumber(voiceStats.totalDurationSeconds) / 60)} recorded minutes` },
      { type: "pdf_summary", label: "PDF Summary", count: asNumber(pdfStats.total), completed: asNumber(pdfStats.completed), detail: `${asNumber(pdfStats.completedPages)} completed PDF pages` },
      { type: "planner", label: "Study Planner", count: totalTasks, completed: completedTasks, detail: `${missedTasks} missed tasks` },
      { type: "placement", label: "Placement", count: placement.total, completed: placement.completed, detail: `${placement.questionsAttempted} questions attempted` },
    ];

    return res.json({
      success: true,
      period,
      user: {
        name: user?.name || req.user?.name || "Student",
        email: user?.email || req.user?.email || "",
        photoURL: user?.photoURL || req.user?.picture || "",
      },
      stats: {
        totalActivities,
        aiConversations: asNumber(chatStats.total),
        chatMessages: asNumber(chatStats.totalMessages),
        userMessages: asNumber(chatStats.userMessages),
        assistantMessages: asNumber(chatStats.assistantMessages),
        notesCreated: asNumber(noteStats.total),
        totalNoteWords: asNumber(noteStats.totalWords),
        pinnedNotes: asNumber(noteStats.pinned),
        favoriteNotes: asNumber(noteStats.favorites),
        voiceNotes: asNumber(voiceStats.total),
        completedVoiceNotes: asNumber(voiceStats.completed),
        failedVoiceNotes: asNumber(voiceStats.failed),
        processingVoiceNotes: asNumber(voiceStats.processing),
        voiceMinutesRecorded: Math.round(asNumber(voiceStats.totalDurationSeconds) / 60),
        voiceMinutesListened: Math.round(asNumber(voiceStats.totalListeningSeconds) / 60),
        voiceTranscripts: asNumber(voiceStats.transcriptCount),
        voiceSummaries: asNumber(voiceStats.summaryCount),
        pdfSummaries: asNumber(pdfStats.total),
        completedPdfSummaries: asNumber(pdfStats.completed),
        failedPdfSummaries: asNumber(pdfStats.failed),
        processingPdfSummaries: asNumber(pdfStats.processing),
        totalPagesStudied: asNumber(pdfStats.completedPages),
        pdfStorageMB: Math.round((asNumber(pdfStats.totalFileBytes) / (1024 * 1024)) * 10) / 10,
        plannerTasks: totalTasks,
        completedPlannerTasks: completedTasks,
        pendingPlannerTasks: pendingTasks,
        missedPlannerTasks: missedTasks,
        upcomingPlannerTasks: upcomingTasks,
        scheduledStudyMinutes: scheduledMinutes,
        completedPlannedMinutes,
        totalStudyMinutes: completedPlannedMinutes,
        plannerCompletionRate,
        highPriorityTasks: priorityCounts.high,
        mediumPriorityTasks: priorityCounts.medium,
        lowPriorityTasks: priorityCounts.low,
        placementActivities: placement.total,
        completedPlacementActivities: placement.completed,
        resumesAnalyzed: placement.resumesAnalyzed,
        placementTestsStarted: placement.testsStarted,
        placementTestsCompleted: placement.testsCompleted,
        placementInterviewsStarted: placement.interviewsStarted,
        placementInterviewsCompleted: placement.interviewsCompleted,
        questionsGenerated: placement.questionsGenerated,
        questionsAttempted: placement.questionsAttempted,
        correctAnswers: placement.correctAnswers,
        wrongAnswers: placement.wrongAnswers,
        placementAccuracy: placement.accuracy,
        averagePlacementScore: placement.averagePlacementScore,
        averageInterviewRating: placement.averageInterviewRating,
        currentStreak: streaks.currentStreak,
        longestStreak: streaks.longestStreak,
        activeDaysLastYear: streaks.activeDays,
        overallProgress: plannerCompletionRate,
      },
      moduleProgress,
      weeklyActivity: buckets.map(({ key, label, count, date }) => ({ key, label, count, date })),
      subjects,
      recentActivities,
      notice: "Counts use the authenticated user's existing MongoDB records. Study-plan minutes are scheduled duration for tasks marked Completed, not a timer-based measurement of actual focus time. PDF page totals represent completed summaries, not confirmed reading. Average test score is based only on completed aptitude/technical tests; average interview rating remains on the interview evaluator’s 1–10 scale. Activity chart and streak dates use the browser-provided timezone.",
    });
  } catch (error) {
    console.error("[Learning Analytics] Could not load dashboard:", error);
    return res.status(500).json({ success: false, message: "Could not load learning dashboard." });
  }
}

export async function createLearningActivity(req, res) {
  try {
    const userId = getUid(req);
    if (!userId) return res.status(401).json({ success: false, message: "Could not identify the signed-in user." });
    const { type, title, description = "", subject = "", durationMinutes = 0, score = null, metadata = {}, occurredAt } = req.body || {};
    if (!MODULE_TYPES.includes(type) || !String(title || "").trim()) {
      return res.status(400).json({ success: false, message: "A valid type and title are required." });
    }
    const duration = Number(durationMinutes);
    if (!Number.isFinite(duration) || duration < 0) {
      return res.status(400).json({ success: false, message: "durationMinutes must be a non-negative number." });
    }
    const activity = await LearningActivity.create({
      userId,
      type,
      title: String(title).trim(),
      description: String(description || ""),
      subject: String(subject || ""),
      durationMinutes: duration,
      score: score === null || score === "" ? null : Math.max(0, Math.min(100, asNumber(score))),
      metadata: metadata && typeof metadata === "object" ? metadata : {},
      occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
    });
    return res.status(201).json({ success: true, data: activity });
  } catch (error) {
    console.error("[Learning Analytics] Could not save activity:", error);
    return res.status(500).json({ success: false, message: "Could not save learning activity." });
  }
}

export async function deleteLearningActivity(req, res) {
  try {
    const userId = getUid(req);
    if (!userId) return res.status(401).json({ success: false, message: "Could not identify the signed-in user." });
    const deleted = await LearningActivity.findOneAndDelete({ _id: req.params.id, userId });
    if (!deleted) return res.status(404).json({ success: false, message: "Activity not found." });
    return res.json({ success: true, message: "Activity deleted." });
  } catch (error) {
    console.error("[Learning Analytics] Could not delete activity:", error);
    return res.status(500).json({ success: false, message: "Could not delete learning activity." });
  }
}

export async function upsertSubjectProgress(req, res) {
  try {
    const userId = getUid(req);
    if (!userId) return res.status(401).json({ success: false, message: "Could not identify the signed-in user." });
    const { subject, questionsPracticed = 0, score = 0, progress = 0 } = req.body || {};
    if (!String(subject || "").trim()) return res.status(400).json({ success: false, message: "Subject is required." });
    const values = [Number(questionsPracticed), Number(score), Number(progress)];
    if (values.some((value) => !Number.isFinite(value) || value < 0) || values[1] > 100 || values[2] > 100) {
      return res.status(400).json({ success: false, message: "Invalid progress values." });
    }
    const data = await SubjectProgress.findOneAndUpdate(
      { userId, subject: String(subject).trim() },
      { $set: { questionsPracticed: values[0], score: values[1], progress: values[2], lastPracticedAt: new Date() } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.json({ success: true, data });
  } catch (error) {
    console.error("[Learning Analytics] Could not save subject progress:", error);
    return res.status(500).json({ success: false, message: "Could not save subject progress." });
  }
}
