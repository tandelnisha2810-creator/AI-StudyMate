import User from "../models/User.js";
import Note from "../models/Note.js";
import Chat from "../models/Chat.js";
import PdfSummary from "../models/PdfSummary.js";
import VoiceNote from "../models/VoiceNote.js";
import StudyTask from "../models/StudyTask.js";
import Placement from "../models/Placement.js";

// Support both the current lowercase role values and older records like "User"/"Admin".
const STUDENT_FILTER = { role: { $nin: ["admin", "Admin", "ADMIN"] } };
const TEST_TYPES = ["aptitude", "technical"];

const asDate = (value) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

const safeText = (value, fallback = "") => {
  const text = String(value ?? "").trim();
  return text || fallback;
};

function buildActivity({ id, uid, date, module, action, title, detail = "" }) {
  return {
    id: String(id),
    uid: String(uid || ""),
    date: asDate(date),
    module,
    action,
    title: safeText(title, action),
    detail: safeText(detail),
  };
}

function getSixMonthRange(now = new Date()) {
  const months = [];
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
  for (let i = 0; i < 6; i += 1) {
    const date = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    months.push({
      key: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`,
      label: date.toLocaleString("en-US", { month: "short", timeZone: "UTC" }),
      count: 0,
    });
  }
  return { start, months };
}

/**
 * Admin-wide analytics. This endpoint is mounted behind Firebase authentication
 * and adminOnly authorization in routes/adminRoutes.js. It intentionally returns
 * aggregate counts and activity metadata, never chat bodies, transcripts, or resume text.
 */
export async function getAdminDashboard(req, res) {
  try {
    const now = new Date();
    const activeSince = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const { start: registrationStart, months } = getSixMonthRange(now);

    const quizFilter = { type: { $in: TEST_TYPES } };
    const completedQuizFilter = {
      ...quizFilter,
      completedAt: { $ne: null },
      totalQuestions: { $gt: 0 },
      score: { $ne: null },
    };

    const [
      totalStudents,
      activeAccounts,
      recentlyActiveStudents,
      inactiveAccounts,
      totalNotes,
      totalChats,
      chatMessageStats,
      totalPdfSummaries,
      completedPdfSummaries,
      totalVoiceNotes,
      totalStudyTasks,
      completedStudyTasks,
      pendingStudyTasks,
      missedStudyTasks,
      totalTestAttempts,
      completedTestAttempts,
      totalPlacementActivities,
      resumesAnalyzed,
      completedInterviews,
      interviewRatingStats,
      quizScoreStats,
      categoryRows,
      registrationRows,
      notesRecent,
      chatsRecent,
      pdfRecent,
      voiceRecent,
      tasksRecent,
      placementRecent,
      studentsRecent,
      leaderboardRows,
    ] = await Promise.all([
      User.countDocuments(STUDENT_FILTER),
      User.countDocuments({ ...STUDENT_FILTER, isActive: true }),
      User.countDocuments({ ...STUDENT_FILTER, isActive: true, lastLogin: { $gte: activeSince } }),
      User.countDocuments({ ...STUDENT_FILTER, isActive: false }),
      Note.countDocuments({}),
      Chat.countDocuments({}),
      Chat.aggregate([
        { $project: { messageCount: { $size: { $ifNull: ["$messages", []] } } } },
        { $group: { _id: null, messageCount: { $sum: "$messageCount" } } },
      ]),
      PdfSummary.countDocuments({}),
      PdfSummary.countDocuments({ status: "completed" }),
      VoiceNote.countDocuments({}),
      StudyTask.countDocuments({}),
      StudyTask.countDocuments({ status: "Completed" }),
      StudyTask.countDocuments({ status: "Pending" }),
      StudyTask.countDocuments({ status: "Missed" }),
      Placement.countDocuments(quizFilter),
      Placement.countDocuments({ ...quizFilter, completedAt: { $ne: null } }),
      Placement.countDocuments({}),
      Placement.countDocuments({ type: "resume", analysis: { $ne: null } }),
      Placement.countDocuments({ type: "interview", completedAt: { $ne: null } }),
      Placement.aggregate([
        { $match: { type: "interview", completedAt: { $ne: null }, score: { $ne: null } } },
        { $group: { _id: null, averageRating: { $avg: "$score" }, count: { $sum: 1 } } },
      ]),
      Placement.aggregate([
        { $match: completedQuizFilter },
        {
          $project: {
            percentage: {
              $multiply: [{ $divide: ["$score", "$totalQuestions"] }, 100],
            },
          },
        },
        { $group: { _id: null, averagePercentage: { $avg: "$percentage" }, count: { $sum: 1 } } },
      ]),
      Placement.aggregate([
        {
          $group: {
            _id: "$type",
            attempts: { $sum: 1 },
            completed: { $sum: { $cond: [{ $ne: ["$completedAt", null] }, 1, 0] } },
            averageQuizPercentage: {
              $avg: {
                $cond: [
                  { $and: [
                    { $in: ["$type", TEST_TYPES] },
                    { $ne: ["$completedAt", null] },
                    { $gt: ["$totalQuestions", 0] },
                    { $ne: ["$score", null] },
                  ] },
                  { $multiply: [{ $divide: ["$score", "$totalQuestions"] }, 100] },
                  null,
                ],
              },
            },
            averageInterviewRating: {
              $avg: {
                $cond: [
                  { $and: [{ $eq: ["$type", "interview"] }, { $ne: ["$completedAt", null] }, { $ne: ["$score", null] }] },
                  "$score",
                  null,
                ],
              },
            },
          },
        },
      ]),
      User.aggregate([
        { $match: { ...STUDENT_FILTER, createdAt: { $gte: registrationStart } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } }, count: { $sum: 1 } } },
      ]),
      Note.find({}).select("userId title category topic createdAt updatedAt").sort({ updatedAt: -1 }).limit(12).lean(),
      Chat.find({}).select("userId title createdAt updatedAt").sort({ updatedAt: -1 }).limit(12).lean(),
      PdfSummary.find({}).select("userId originalName status pages createdAt updatedAt").sort({ updatedAt: -1 }).limit(12).lean(),
      VoiceNote.find({}).select("userId title status createdAt updatedAt").sort({ updatedAt: -1 }).limit(12).lean(),
      StudyTask.find({}).select("userId title subject status date completedAt createdAt updatedAt").sort({ updatedAt: -1 }).limit(12).lean(),
      Placement.find({}).select("firebaseUID type title score totalQuestions completedAt createdAt updatedAt").sort({ updatedAt: -1 }).limit(15).lean(),
      User.find({ ...STUDENT_FILTER }).select("firebaseUID name email photoURL createdAt lastLogin isActive").sort({ createdAt: -1 }).limit(8).lean(),
      Placement.aggregate([
        { $match: completedQuizFilter },
        {
          $project: {
            firebaseUID: 1,
            percentage: { $multiply: [{ $divide: ["$score", "$totalQuestions"] }, 100] },
          },
        },
        {
          $group: {
            _id: "$firebaseUID",
            attempts: { $sum: 1 },
            averageScore: { $avg: "$percentage" },
            lastActivity: { $max: "$completedAt" },
          },
        },
        { $sort: { averageScore: -1, attempts: -1 } },
        { $limit: 8 },
      ]),
    ]);

    const registrationMap = new Map(registrationRows.map((row) => [row._id, row.count]));
    const studentRegistrations = months.map((month) => ({ ...month, count: registrationMap.get(month.key) || 0 }));

    const categoryMap = new Map(categoryRows.map((row) => [row._id, row]));
    const categoryPerformance = [
      { type: "aptitude", label: "Aptitude", metric: "score", attempts: categoryMap.get("aptitude")?.attempts || 0, completed: categoryMap.get("aptitude")?.completed || 0, value: categoryMap.get("aptitude")?.averageQuizPercentage == null ? null : Math.round(categoryMap.get("aptitude").averageQuizPercentage) },
      { type: "technical", label: "Technical", metric: "score", attempts: categoryMap.get("technical")?.attempts || 0, completed: categoryMap.get("technical")?.completed || 0, value: categoryMap.get("technical")?.averageQuizPercentage == null ? null : Math.round(categoryMap.get("technical").averageQuizPercentage) },
      { type: "interview", label: "Interview", metric: "rating", attempts: categoryMap.get("interview")?.attempts || 0, completed: categoryMap.get("interview")?.completed || 0, value: categoryMap.get("interview")?.averageInterviewRating == null ? null : Math.round(categoryMap.get("interview").averageInterviewRating * 10) / 10 },
      { type: "resume", label: "Resume Analysis", metric: "count", attempts: categoryMap.get("resume")?.attempts || 0, completed: categoryMap.get("resume")?.completed || 0, value: null },
    ];

    const scoreAverage = quizScoreStats[0]?.averagePercentage;
    const interviewAverage = interviewRatingStats[0]?.averageRating;
    const studentIds = new Set();
    for (const row of leaderboardRows) if (row._id) studentIds.add(String(row._id));
    for (const rows of [notesRecent, chatsRecent, pdfRecent, voiceRecent, tasksRecent, placementRecent]) {
      for (const row of rows) {
        const uid = row.firebaseUID || row.userId;
        if (uid) studentIds.add(String(uid));
      }
    }
    for (const row of studentsRecent) if (row.firebaseUID) studentIds.add(String(row.firebaseUID));

    const students = await User.find({ firebaseUID: { $in: [...studentIds] } })
      .select("firebaseUID name email photoURL role")
      .lean();
    const studentByUid = new Map(students.map((student) => [String(student.firebaseUID), student]));

    const recentActivities = [];
    for (const item of notesRecent) {
      recentActivities.push(buildActivity({ id: item._id, uid: item.userId, date: item.updatedAt || item.createdAt, module: "Notes", action: "Saved a note", title: item.title, detail: [item.category, item.topic].filter(Boolean).join(" · ") }));
    }
    for (const item of chatsRecent) {
      recentActivities.push(buildActivity({ id: item._id, uid: item.userId, date: item.updatedAt || item.createdAt, module: "AI Chat", action: "Used AI Chat", title: item.title, detail: "Conversation activity" }));
    }
    for (const item of pdfRecent) {
      recentActivities.push(buildActivity({ id: item._id, uid: item.userId, date: item.updatedAt || item.createdAt, module: "PDF Summary", action: item.status === "completed" ? "Generated a PDF summary" : `PDF summary ${item.status || "updated"}`, title: item.originalName, detail: `${Number(item.pages) || 0} pages · ${item.status || "unknown status"}` }));
    }
    for (const item of voiceRecent) {
      recentActivities.push(buildActivity({ id: item._id, uid: item.userId, date: item.updatedAt || item.createdAt, module: "Voice Notes", action: item.status === "completed" ? "Processed a voice note" : `Voice note ${item.status || "updated"}`, title: item.title, detail: `Status: ${item.status || "unknown"}` }));
    }
    for (const item of tasksRecent) {
      recentActivities.push(buildActivity({ id: item._id, uid: item.userId, date: item.completedAt || item.updatedAt || item.createdAt, module: "Study Planner", action: `${item.status || "Updated"} study task`, title: item.title, detail: [item.subject, item.date].filter(Boolean).join(" · ") }));
    }
    for (const item of placementRecent) {
      const typeLabel = ({ aptitude: "Aptitude test", technical: "Technical test", interview: "Interview practice", resume: "Resume analysis" })[item.type] || "Placement activity";
      const completed = Boolean(item.completedAt);
      const resultDetail = item.type === "aptitude" || item.type === "technical"
        ? (completed && Number(item.totalQuestions) > 0 ? `${Math.round((Number(item.score || 0) / Number(item.totalQuestions)) * 100)}% score` : "In progress")
        : (item.type === "interview" && completed && item.score != null ? `Rating ${item.score}/10` : "");
      recentActivities.push(buildActivity({ id: item._id, uid: item.firebaseUID, date: item.completedAt || item.updatedAt || item.createdAt, module: "Placement", action: completed ? `Completed ${typeLabel.toLowerCase()}` : `Started ${typeLabel.toLowerCase()}`, title: item.title || typeLabel, detail: resultDetail }));
    }
    for (const user of studentsRecent) {
      recentActivities.push(buildActivity({ id: `user-${user.firebaseUID}`, uid: user.firebaseUID, date: user.createdAt, module: "Students", action: "Registered on AI StudyMate", title: user.name, detail: user.email }));
    }

    const resolvedRecent = recentActivities
      .map((activity) => {
        const student = studentByUid.get(activity.uid);
        return {
          ...activity,
          studentName: safeText(student?.name, "Student account not found"),
          studentEmail: safeText(student?.email),
          photoURL: safeText(student?.photoURL),
          date: activity.date ? new Date(activity.date).toISOString() : null,
        };
      })
      .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
      .slice(0, 12);

    const topStudents = leaderboardRows.map((row, index) => {
      const student = studentByUid.get(String(row._id));
      return {
        rank: index + 1,
        firebaseUID: String(row._id),
        name: safeText(student?.name, "Student"),
        email: safeText(student?.email),
        photoURL: safeText(student?.photoURL),
        attempts: Number(row.attempts) || 0,
        averageScore: Math.round((Number(row.averageScore) || 0) * 10) / 10,
        lastActivity: row.lastActivity ? new Date(row.lastActivity).toISOString() : null,
      };
    });

    return res.json({
      success: true,
      generatedAt: now.toISOString(),
      activeLookbackDays: 30,
      stats: {
        totalStudents,
        activeAccounts,
        recentlyActiveStudents,
        inactiveAccounts,
        testAttempts: totalTestAttempts,
        completedTestAttempts,
        averageTestScore: scoreAverage == null ? null : Math.round(scoreAverage),
        aiConversations: totalChats,
        aiMessages: Number(chatMessageStats[0]?.messageCount) || 0,
        pdfSummaries: totalPdfSummaries,
        completedPdfSummaries,
        notes: totalNotes,
        voiceNotes: totalVoiceNotes,
        studyTasks: totalStudyTasks,
        completedStudyTasks,
        pendingStudyTasks,
        missedStudyTasks,
        totalPlacementActivities,
        resumesAnalyzed,
        completedInterviews,
        averageInterviewRating: interviewAverage == null ? null : Math.round(interviewAverage * 10) / 10,
      },
      studentRegistrations,
      categoryPerformance,
      topStudents,
      recentActivities: resolvedRecent,
      definitions: {
        recentlyActiveStudents: "Active student accounts with a recorded last login during the last 30 days.",
        averageTestScore: "Mean percentage across completed Aptitude and Technical tests with valid totalQuestions.",
        averageInterviewRating: "Mean AI interview rating out of 10; not combined with test percentages.",
        resumePerformance: "The current schema records resume analysis, not a numeric resume score, so only the analysis count is shown.",
      },
    });
  } catch (error) {
    console.error("Admin dashboard analytics error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load admin dashboard analytics.",
    });
  }
}
