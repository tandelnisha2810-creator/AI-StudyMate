import User from "../models/User.js";
import Placement from "../models/Placement.js";
import Note from "../models/Note.js";
import Chat from "../models/Chat.js";
import PdfSummary from "../models/PdfSummary.js";
import VoiceNote from "../models/VoiceNote.js";
import StudyTask from "../models/StudyTask.js";

const STUDENT_FILTER = { role: { $nin: ["admin", "Admin", "ADMIN"] } };
const QUIZ_TYPES = ["aptitude", "technical"];
const PASS_PERCENT = 60;
const HIGH_PERFORMER_PERCENT = 80;
const ACTIVE_LOOKBACK_DAYS = 30;

const round1 = (value) => Math.round((Number(value) || 0) * 10) / 10;
const safeString = (value) => String(value ?? "").trim();

function performanceBand(average) {
  if (average >= 85) return "Excellent";
  if (average >= 70) return "Good";
  if (average >= 50) return "Average";
  return "Needs Attention";
}

function activityWindow(since) {
  return { updatedAt: { $gte: since } };
}

/**
 * GET /api/admin/progress
 * Returns aggregate admin learning/performance analytics from existing MongoDB models.
 * Quiz percentages are computed only from completed aptitude/technical attempts with a valid score.
 * Interview scores remain ratings; resume analysis is counted because the schema has no numeric resume score.
 */
export async function getAdminProgress(req, res) {
  try {
    const rawPage = Number.parseInt(req.query.page, 10);
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
    const limit = Math.min(50, Math.max(1, Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 10));
    const search = safeString(req.query.search).slice(0, 100).toLowerCase();

    const now = new Date();
    const activeSince = new Date(now.getTime() - ACTIVE_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const completedQuizFilter = {
      type: { $in: QUIZ_TYPES },
      completedAt: { $ne: null },
      score: { $ne: null },
      totalQuestions: { $gt: 0 },
      $expr: {
        $and: [
          { $gte: ["$score", 0] },
          { $lte: ["$score", "$totalQuestions"] },
        ],
      },
    };

    const [
      totalStudents,
      quizAttempts,
      completedTests,
      categoryTotals,
      categoryQuizScores,
      interviewScoreSummary,
      resumeAnalysisCount,
      scoredStudentRows,
      recentNoteUsers,
      recentChatUsers,
      recentPdfUsers,
      recentVoiceUsers,
      recentTaskUsers,
      recentPlacementUsers,
    ] = await Promise.all([
      User.countDocuments(STUDENT_FILTER),
      Placement.countDocuments({ type: { $in: QUIZ_TYPES } }),
      Placement.countDocuments({ type: { $in: QUIZ_TYPES }, completedAt: { $ne: null } }),
      Placement.aggregate([
        {
          $group: {
            _id: "$type",
            attempts: { $sum: 1 },
            completed: { $sum: { $cond: [{ $ne: ["$completedAt", null] }, 1, 0] } },
          },
        },
      ]),
      Placement.aggregate([
        { $match: completedQuizFilter },
        {
          $project: {
            type: 1,
            firebaseUID: 1,
            percentage: { $multiply: [{ $divide: ["$score", "$totalQuestions"] }, 100] },
            completedAt: 1,
          },
        },
        {
          $group: {
            _id: "$type",
            scoredAttempts: { $sum: 1 },
            averageScore: { $avg: "$percentage" },
          },
        },
      ]),
      Placement.aggregate([
        {
          $match: {
            type: "interview",
            completedAt: { $ne: null },
            score: { $gte: 0, $lte: 10 },
          },
        },
        { $group: { _id: null, count: { $sum: 1 }, averageRating: { $avg: "$score" } } },
      ]),
      Placement.countDocuments({ type: "resume", analysis: { $ne: null } }),
      Placement.aggregate([
        { $match: completedQuizFilter },
        {
          $project: {
            firebaseUID: 1,
            completedAt: 1,
            percentage: { $multiply: [{ $divide: ["$score", "$totalQuestions"] }, 100] },
          },
        },
        {
          $group: {
            _id: "$firebaseUID",
            tests: { $sum: 1 },
            passed: { $sum: { $cond: [{ $gte: ["$percentage", PASS_PERCENT] }, 1, 0] } },
            average: { $avg: "$percentage" },
            highest: { $max: "$percentage" },
            lastActivity: { $max: "$completedAt" },
          },
        },
      ]),
      Note.distinct("userId", activityWindow(activeSince)),
      Chat.distinct("userId", activityWindow(activeSince)),
      PdfSummary.distinct("userId", activityWindow(activeSince)),
      VoiceNote.distinct("userId", activityWindow(activeSince)),
      StudyTask.distinct("userId", activityWindow(activeSince)),
      Placement.distinct("firebaseUID", { updatedAt: { $gte: activeSince } }),
    ]);

    const activeUIDSet = new Set(
      [
        ...recentNoteUsers,
        ...recentChatUsers,
        ...recentPdfUsers,
        ...recentVoiceUsers,
        ...recentTaskUsers,
        ...recentPlacementUsers,
      ]
        .map((uid) => safeString(uid))
        .filter(Boolean),
    );

    const knownActiveStudents = activeUIDSet.size
      ? await User.countDocuments({ ...STUDENT_FILTER, firebaseUID: { $in: [...activeUIDSet] } })
      : 0;

    const uids = scoredStudentRows.map((row) => safeString(row._id)).filter(Boolean);
    const studentDocs = uids.length
      ? await User.find({ ...STUDENT_FILTER, firebaseUID: { $in: uids } })
          .select("firebaseUID name email photoURL isActive")
          .lean()
      : [];
    const studentByUid = new Map(studentDocs.map((user) => [safeString(user.firebaseUID), user]));

    const studentsAll = scoredStudentRows
      .map((row) => {
        const uid = safeString(row._id);
        const user = studentByUid.get(uid);
        if (!user) return null;
        const average = round1(row.average);
        return {
          firebaseUID: uid,
          name: safeString(user.name) || "Student",
          email: safeString(user.email),
          photoURL: safeString(user.photoURL),
          tests: Number(row.tests) || 0,
          passed: Number(row.passed) || 0,
          average,
          highest: round1(row.highest),
          performance: performanceBand(average),
          lastActivity: row.lastActivity ? new Date(row.lastActivity).toISOString() : null,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.average - a.average || b.tests - a.tests || a.name.localeCompare(b.name));

    const filteredStudents = search
      ? studentsAll.filter((student) => `${student.name} ${student.email}`.toLowerCase().includes(search))
      : studentsAll;

    const totalFiltered = filteredStudents.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));
    const safePage = Math.min(page, totalPages);
    const studentPerformance = filteredStudents.slice((safePage - 1) * limit, safePage * limit);

    const quizScoreCount = categoryQuizScores.reduce((sum, row) => sum + (Number(row.scoredAttempts) || 0), 0);
    const averageTestScore = quizScoreCount
      ? round1(categoryQuizScores.reduce((sum, row) => sum + (Number(row.averageScore) || 0) * (Number(row.scoredAttempts) || 0), 0) / quizScoreCount)
      : null;
    const highPerformers = studentsAll.filter((student) => student.average >= HIGH_PERFORMER_PERCENT).length;

    const totalsByType = new Map(categoryTotals.map((row) => [safeString(row._id), row]));
    const quizScoresByType = new Map(categoryQuizScores.map((row) => [safeString(row._id), row]));
    const interview = interviewScoreSummary[0] || null;
    const interviewTotal = totalsByType.get("interview");
    const resumeTotal = totalsByType.get("resume");

    const categoryProgress = [
      {
        type: "aptitude",
        label: "Aptitude",
        metric: "percentage",
        attempts: Number(totalsByType.get("aptitude")?.attempts) || 0,
        completed: Number(totalsByType.get("aptitude")?.completed) || 0,
        scoredAttempts: Number(quizScoresByType.get("aptitude")?.scoredAttempts) || 0,
        value: quizScoresByType.has("aptitude") ? round1(quizScoresByType.get("aptitude").averageScore) : null,
      },
      {
        type: "technical",
        label: "Technical",
        metric: "percentage",
        attempts: Number(totalsByType.get("technical")?.attempts) || 0,
        completed: Number(totalsByType.get("technical")?.completed) || 0,
        scoredAttempts: Number(quizScoresByType.get("technical")?.scoredAttempts) || 0,
        value: quizScoresByType.has("technical") ? round1(quizScoresByType.get("technical").averageScore) : null,
      },
      {
        type: "interview",
        label: "Interview",
        metric: "rating",
        attempts: Number(interviewTotal?.attempts) || 0,
        completed: Number(interviewTotal?.completed) || 0,
        scoredAttempts: Number(interview?.count) || 0,
        value: interview ? round1(interview.averageRating) : null,
      },
      {
        type: "resume",
        label: "Resume Analysis",
        metric: "count",
        attempts: Number(resumeTotal?.attempts) || 0,
        completed: Number(resumeAnalysisCount) || 0,
        scoredAttempts: Number(resumeAnalysisCount) || 0,
        value: null,
      },
    ];

    const distributionRules = [
      { key: "excellent", label: "Excellent", description: "Average score ≥ 85%", min: 85, max: 101 },
      { key: "good", label: "Good", description: "Average score 70–84.9%", min: 70, max: 85 },
      { key: "average", label: "Average", description: "Average score 50–69.9%", min: 50, max: 70 },
      { key: "needsAttention", label: "Needs Attention", description: "Average score < 50%", min: -1, max: 50 },
    ];
    const performanceDistribution = distributionRules.map((rule) => ({
      key: rule.key,
      label: rule.label,
      description: rule.description,
      count: studentsAll.filter((student) => student.average >= rule.min && student.average < rule.max).length,
    }));

    return res.status(200).json({
      success: true,
      generatedAt: now.toISOString(),
      activeLookbackDays: ACTIVE_LOOKBACK_DAYS,
      passThresholdPercent: PASS_PERCENT,
      highPerformerThresholdPercent: HIGH_PERFORMER_PERCENT,
      stats: {
        totalStudents,
        activeLearners: knownActiveStudents,
        averageTestScore,
        completedTests: Number(completedTests) || 0,
        testAttempts: Number(quizAttempts) || 0,
        highPerformers,
        scoredTestAttempts: quizScoreCount,
        studentsWithScoredTests: studentsAll.length,
        completedInterviews: Number(interviewTotal?.completed) || 0,
        averageInterviewRating: interview ? round1(interview.averageRating) : null,
        resumeAnalyses: Number(resumeAnalysisCount) || 0,
      },
      categoryProgress,
      performanceDistribution,
      studentPerformance,
      pagination: {
        page: safePage,
        limit,
        total: totalFiltered,
        pages: totalPages,
        hasPreviousPage: safePage > 1,
        hasNextPage: safePage < totalPages,
      },
      definitions: {
        activeLearners: `Registered students with at least one saved module record updated in the last ${ACTIVE_LOOKBACK_DAYS} days.`,
        averageTestScore: "Mean percentage across completed Aptitude and Technical records with a valid score and totalQuestions.",
        passed: `A completed Aptitude/Technical result with a score percentage of at least ${PASS_PERCENT}%.`,
        highPerformers: `Students whose average valid completed Aptitude/Technical score is at least ${HIGH_PERFORMER_PERCENT}%.`,
        performanceDistribution: "Student bands use the student's average valid completed Aptitude/Technical score. Interview ratings remain out of 10 and are not combined with quiz percentages. Resume analysis is reported as a count because the model has no numeric resume score.",
      },
    });
  } catch (error) {
    console.error("[Admin Progress] Failed to load analytics:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load admin progress analytics.",
    });
  }
}
