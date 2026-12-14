import mongoose from "mongoose";
import Note from "../models/Note.js";
import User from "../models/User.js";

const DEFAULT_LIMIT = 9;
const MAX_LIMIT = 60;

function positiveInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function startOfCurrentWeek(now = new Date()) {
  // Uses the server's configured timezone. The project logs use Asia/Kolkata.
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const mondayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - mondayOffset);
  return start;
}

function publicNote(row, userByUid) {
  const uid = String(row.userId || "");
  const owner = userByUid.get(uid);
  return {
    id: String(row._id),
    userId: uid,
    studentName: owner?.name || "User record not found",
    studentEmail: owner?.email || "",
    studentPhotoURL: owner?.photoURL || "",
    title: String(row.title || "Untitled note"),
    category: String(row.category || "Other"),
    language: String(row.language || "English"),
    topic: String(row.topic || ""),
    tags: Array.isArray(row.tags) ? row.tags : [],
    wordCount: Number(row.wordCount || 0),
    isPinned: Boolean(row.isPinned),
    isFavorite: Boolean(row.isFavorite),
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
  };
}

/** GET /api/admin/notes?page=1&limit=9&search= */
export async function getAdminNotes(req, res) {
  try {
    const page = positiveInt(req.query.page, 1);
    const limit = positiveInt(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const search = String(req.query.search || "").trim().slice(0, 100);
    const parts = [];

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const matchingUsers = await User.find({
        $or: [{ name: regex }, { email: regex }],
      })
        .select("firebaseUID")
        .lean();
      const matchingUids = matchingUsers
        .map((user) => String(user.firebaseUID || ""))
        .filter(Boolean);

      parts.push({
        $or: [
          { title: regex },
          { category: regex },
          { topic: regex },
          { tags: regex },
          { userId: regex },
          ...(matchingUids.length ? [{ userId: { $in: matchingUids } }] : []),
        ],
      });
    }

    const filter = parts.length ? { $and: parts } : {};
    const skip = (page - 1) * limit;
    const startOfWeek = startOfCurrentWeek();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [rows, filteredTotal, totalNotes, createdThisWeek, activeWriterIds, wordRows] = await Promise.all([
      Note.find(filter)
        .select("userId title category language topic tags wordCount isPinned isFavorite createdAt updatedAt")
        .sort({ updatedAt: -1, createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Note.countDocuments(filter),
      Note.countDocuments({}),
      Note.countDocuments({ createdAt: { $gte: startOfWeek } }),
      Note.distinct("userId", { createdAt: { $gte: thirtyDaysAgo } }),
      Note.aggregate([{ $group: { _id: null, totalWords: { $sum: { $ifNull: ["$wordCount", 0] } } } }]),
    ]);

    const uids = [...new Set(rows.map((row) => String(row.userId || "")).filter(Boolean))];
    const owners = uids.length
      ? await User.find({ firebaseUID: { $in: uids } }).select("firebaseUID name email photoURL").lean()
      : [];
    const userByUid = new Map(owners.map((owner) => [String(owner.firebaseUID), owner]));
    const totalPages = Math.max(1, Math.ceil(filteredTotal / limit));

    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      notes: rows.map((row) => publicNote(row, userByUid)),
      stats: {
        totalNotes,
        createdThisWeek,
        activeWriters: activeWriterIds.filter(Boolean).length,
        totalWords: Number(wordRows[0]?.totalWords || 0),
      },
      pagination: {
        page,
        limit,
        total: filteredTotal,
        pages: totalPages,
        hasPreviousPage: page > 1,
        hasNextPage: page < totalPages,
      },
    });
  } catch (error) {
    console.error("[Admin Notes] List request failed:", error);
    return res.status(500).json({ success: false, message: "Failed to load notes from MongoDB." });
  }
}

/** GET /api/admin/notes/:noteId — note content is loaded only when an admin opens it. */
export async function getAdminNoteDetail(req, res) {
  try {
    const { noteId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({ success: false, message: "Invalid note ID." });
    }

    const note = await Note.findById(noteId)
      .select("userId title category language topic content tags wordCount isPinned isFavorite createdAt updatedAt")
      .lean();
    if (!note) return res.status(404).json({ success: false, message: "Note not found." });

    const owner = await User.findOne({ firebaseUID: String(note.userId || "") })
      .select("firebaseUID name email photoURL")
      .lean();

    return res.status(200).json({
      success: true,
      note: {
        ...publicNote(note, new Map(owner ? [[String(owner.firebaseUID), owner]] : [])),
        content: String(note.content || ""),
      },
    });
  } catch (error) {
    console.error("[Admin Notes] Detail request failed:", error);
    return res.status(500).json({ success: false, message: "Failed to load note details." });
  }
}

/** DELETE /api/admin/notes/:noteId — removes only the selected MongoDB note record. */
export async function deleteAdminNote(req, res) {
  try {
    const { noteId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({ success: false, message: "Invalid note ID." });
    }

    const deleted = await Note.findByIdAndDelete(noteId).select("_id title").lean();
    if (!deleted) return res.status(404).json({ success: false, message: "Note not found." });

    return res.status(200).json({
      success: true,
      message: `Note "${deleted.title || "Untitled note"}" deleted successfully.`,
      deletedId: String(deleted._id),
    });
  } catch (error) {
    console.error("[Admin Notes] Delete request failed:", error);
    return res.status(500).json({ success: false, message: "Failed to delete note." });
  }
}
