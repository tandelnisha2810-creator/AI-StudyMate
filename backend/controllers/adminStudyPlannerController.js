import mongoose from "mongoose";
import StudyTask from "../models/StudyTask.js";
import User from "../models/User.js";

const DEFAULT_LIMIT = 6;
const MAX_LIMIT = 50;
const VALID_STATUSES = new Set(["Pending", "Completed", "Missed"]);
const VALID_PRIORITIES = new Set(["High", "Medium", "Low"]);

function positiveInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getStudyDateTime() {
  const timeZone = process.env.STUDY_TIMEZONE || "Asia/Kolkata";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const values = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  const hour = values.hour === "24" ? "00" : values.hour;
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${hour}:${values.minute}`,
  };
}

function durationMinutes(startTime, endTime) {
  if (!startTime || !endTime) return 0;
  const [startHour, startMinute] = String(startTime).split(":").map(Number);
  const [endHour, endMinute] = String(endTime).split(":").map(Number);
  if (![startHour, startMinute, endHour, endMinute].every(Number.isFinite)) return 0;
  const start = startHour * 60 + startMinute;
  const end = endHour * 60 + endMinute;
  const duration = end - start;
  return duration >= 0 ? duration : 0;
}

function isOverduePending(task, date, time) {
  return task.status === "Pending" && (
    String(task.date || "") < date ||
    (String(task.date || "") === date && String(task.endTime || "") < time)
  );
}

async function findOwners(userIds) {
  const ids = [...new Set(userIds.map((value) => String(value || "").trim()).filter(Boolean))];
  if (!ids.length) return new Map();

  const possibleObjectIds = ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
  const ownerFilter = [{ firebaseUID: { $in: ids } }];
  if (possibleObjectIds.length) ownerFilter.push({ _id: { $in: possibleObjectIds } });

  const users = await User.find({ $or: ownerFilter })
    .select("firebaseUID name email photoURL role isActive")
    .lean();

  const map = new Map();
  for (const user of users) {
    if (user.firebaseUID) map.set(String(user.firebaseUID), user);
    if (user._id) map.set(String(user._id), user);
  }
  return map;
}

function shapeTask(task, owner) {
  return {
    id: String(task._id),
    userId: String(task.userId || ""),
    studentName: owner?.name || "User record not found",
    studentEmail: owner?.email || "",
    studentPhotoURL: owner?.photoURL || "",
    title: String(task.title || "Untitled study task"),
    subject: String(task.subject || "Uncategorized"),
    topic: String(task.topic || ""),
    date: String(task.date || ""),
    startTime: String(task.startTime || ""),
    endTime: String(task.endTime || ""),
    scheduledMinutes: durationMinutes(task.startTime, task.endTime),
    priority: VALID_PRIORITIES.has(task.priority) ? task.priority : "Medium",
    status: VALID_STATUSES.has(task.status) ? task.status : "Pending",
    notes: String(task.notes || ""),
    completedAt: task.completedAt || null,
    examDate: String(task.examDate || ""),
    deadline: String(task.deadline || ""),
    reminderEnabled: Boolean(task.reminderEnabled),
    emailReminder: Boolean(task.emailReminder),
    reminderSent: Boolean(task.reminderSent),
    createdAt: task.createdAt || null,
    updatedAt: task.updatedAt || null,
  };
}

/**
 * GET /api/admin/study-planner?page=1&limit=6&search=&status=all&priority=all
 * Read-only system-wide planner analytics. User records are not modified.
 */
export async function getAdminStudyPlanner(req, res) {
  try {
    const page = positiveInt(req.query.page, 1);
    const limit = positiveInt(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const search = String(req.query.search || "").trim().slice(0, 100);
    const status = String(req.query.status || "all").trim();
    const priority = String(req.query.priority || "all").trim();
    const { date: today, time: currentTime } = getStudyDateTime();

    const filterParts = [];
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const matchingUsers = await User.find({ $or: [{ name: regex }, { email: regex }] })
        .select("firebaseUID _id")
        .lean();
      const matchedIds = matchingUsers.flatMap((user) => [
        user.firebaseUID ? String(user.firebaseUID) : "",
        user._id ? String(user._id) : "",
      ]).filter(Boolean);
      filterParts.push({
        $or: [
          { title: regex },
          { subject: regex },
          { topic: regex },
          { notes: regex },
          { userId: regex },
          ...(matchedIds.length ? [{ userId: { $in: matchedIds } }] : []),
        ],
      });
    }
    if (VALID_STATUSES.has(status)) filterParts.push({ status });
    if (VALID_PRIORITIES.has(priority)) filterParts.push({ priority });

    const filter = filterParts.length ? { $and: filterParts } : {};
    const skip = (page - 1) * limit;

    const [rows, filteredTotal, allTasks, statusCounts, priorityCounts, subjectAgg] = await Promise.all([
      StudyTask.find(filter)
        .sort({ date: -1, startTime: -1, createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      StudyTask.countDocuments(filter),
      StudyTask.find({}).select("userId title subject topic date startTime endTime priority status completedAt deadline createdAt").lean(),
      StudyTask.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      StudyTask.aggregate([{ $group: { _id: "$priority", count: { $sum: 1 } } }]),
      StudyTask.aggregate([
        { $group: {
          _id: { $ifNull: ["$subject", "Uncategorized"] },
          total: { $sum: 1 },
          completed: { $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] } },
        } },
        { $sort: { total: -1, _id: 1 } },
        { $limit: 8 },
      ]),
    ]);

    const statMap = new Map(statusCounts.map((item) => [String(item._id || "Pending"), item.count]));
    const priorityMap = new Map(priorityCounts.map((item) => [String(item._id || "Medium"), item.count]));
    const totalTasks = allTasks.length;
    const completedTasks = statMap.get("Completed") || 0;
    const pendingTasks = statMap.get("Pending") || 0;
    const missedTasks = statMap.get("Missed") || 0;
    const overduePendingTasks = allTasks.filter((task) => isOverduePending(task, today, currentTime)).length;
    const upcomingTasks = allTasks.filter((task) => task.status === "Pending" && String(task.date || "") >= today).length;
    const totalPlannedMinutes = allTasks.reduce((sum, task) => sum + durationMinutes(task.startTime, task.endTime), 0);
    const completedPlannedMinutes = allTasks
      .filter((task) => task.status === "Completed")
      .reduce((sum, task) => sum + durationMinutes(task.startTime, task.endTime), 0);
    const completionRate = totalTasks ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const owners = await findOwners(rows.map((task) => task.userId));
    const tasks = rows.map((task) => shapeTask(task, owners.get(String(task.userId || ""))));
    const pages = Math.max(1, Math.ceil(filteredTotal / limit));

    return res.status(200).json({
      success: true,
      stats: {
        totalTasks,
        activePlans: pendingTasks,
        completedTasks,
        pendingTasks,
        missedTasks,
        overduePendingTasks,
        needsAttention: missedTasks + overduePendingTasks,
        upcomingTasks,
        completionRate,
        totalPlannedMinutes,
        completedPlannedMinutes,
        priorityCounts: {
          high: priorityMap.get("High") || 0,
          medium: priorityMap.get("Medium") || 0,
          low: priorityMap.get("Low") || 0,
        },
      },
      subjects: subjectAgg.map((row) => ({
        subject: String(row._id || "Uncategorized"),
        totalTasks: row.total || 0,
        completedTasks: row.completed || 0,
        pendingTasks: row.pending || 0,
        completionRate: row.total ? Math.round((row.completed / row.total) * 100) : 0,
      })),
      tasks,
      pagination: {
        page,
        limit,
        total: filteredTotal,
        pages,
        hasPreviousPage: page > 1,
        hasNextPage: page < pages,
      },
      generatedAt: new Date().toISOString(),
      timezone: process.env.STUDY_TIMEZONE || "Asia/Kolkata",
    });
  } catch (error) {
    console.error("[Admin Study Planner] Fetch failed:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load study planner analytics.",
    });
  }
}

/** GET /api/admin/study-planner/:taskId */
export async function getAdminStudyTaskDetail(req, res) {
  try {
    const { taskId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(taskId)) {
      return res.status(400).json({ success: false, message: "Invalid study task ID." });
    }
    const task = await StudyTask.findById(taskId).lean();
    if (!task) return res.status(404).json({ success: false, message: "Study task not found." });
    const owners = await findOwners([task.userId]);
    return res.status(200).json({
      success: true,
      task: shapeTask(task, owners.get(String(task.userId || ""))),
    });
  } catch (error) {
    console.error("[Admin Study Planner] Detail failed:", error);
    return res.status(500).json({ success: false, message: "Failed to load study task details." });
  }
}
