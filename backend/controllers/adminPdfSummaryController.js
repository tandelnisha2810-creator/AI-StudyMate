import mongoose from "mongoose";
import PdfSummary from "../models/PdfSummary.js";
import User from "../models/User.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const PDF_STATUSES = new Set(["completed", "processing", "failed"]);

function positiveInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(n, max);
}

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function safeStatus(value) {
  const normalized = String(value || "all").trim().toLowerCase();
  return normalized === "all" || PDF_STATUSES.has(normalized) ? normalized : "all";
}

function toPublicSummary(row, userByUid) {
  const owner = userByUid.get(String(row.userId || ""));
  return {
    id: String(row._id),
    userId: String(row.userId || ""),
    studentName: owner?.name || "User record not found",
    studentEmail: owner?.email || "",
    studentPhotoURL: owner?.photoURL || "",
    originalName: String(row.originalName || "Untitled PDF"),
    fileSize: Number(row.fileSize || 0),
    pages: Number(row.pages || 0),
    status: String(row.status || "processing").toLowerCase(),
    errorMessage: String(row.errorMessage || ""),
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
    hasSummary: Boolean(String(row.summary || "").trim()),
  };
}

/**
 * GET /api/admin/pdf-summaries?page=1&limit=10&search=&status=all
 * Returns real MongoDB PDF summary metadata and global processing statistics.
 * The full generated summary is kept out of the list payload and loaded on demand.
 */
export async function getAdminPdfSummaries(req, res) {
  try {
    const page = positiveInt(req.query.page, 1);
    const limit = positiveInt(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const search = String(req.query.search || "").trim().slice(0, 100);
    const status = safeStatus(req.query.status);
    const parts = [];

    if (status !== "all") parts.push({ status });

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
          { originalName: regex },
          { userId: regex },
          ...(matchingUids.length ? [{ userId: { $in: matchingUids } }] : []),
        ],
      });
    }

    const filter = parts.length ? { $and: parts } : {};
    const skip = (page - 1) * limit;

    const [rows, filteredTotal, totalSummaries, completed, processing, failed, completedPagesRows, storageRows] = await Promise.all([
      PdfSummary.find(filter)
        .select("userId originalName fileSize pages status errorMessage createdAt updatedAt summary")
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PdfSummary.countDocuments(filter),
      PdfSummary.countDocuments({}),
      PdfSummary.countDocuments({ status: "completed" }),
      PdfSummary.countDocuments({ status: "processing" }),
      PdfSummary.countDocuments({ status: "failed" }),
      PdfSummary.aggregate([
        { $match: { status: "completed" } },
        { $group: { _id: null, pages: { $sum: { $ifNull: ["$pages", 0] } } } },
      ]),
      PdfSummary.aggregate([
        { $group: { _id: null, bytes: { $sum: { $ifNull: ["$fileSize", 0] } } } },
      ]),
    ]);

    const uids = [...new Set(rows.map((row) => String(row.userId || "")).filter(Boolean))];
    const owners = uids.length
      ? await User.find({ firebaseUID: { $in: uids } })
          .select("firebaseUID name email photoURL")
          .lean()
      : [];
    const userByUid = new Map(owners.map((owner) => [String(owner.firebaseUID), owner]));
    const totalPages = Math.max(1, Math.ceil(filteredTotal / limit));

    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      stats: {
        totalSummaries,
        completed,
        processing,
        failed,
        completedPages: Number(completedPagesRows[0]?.pages || 0),
        totalStorageBytes: Number(storageRows[0]?.bytes || 0),
      },
      summaries: rows.map((row) => toPublicSummary(row, userByUid)),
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
    console.error("[Admin PDF Summary] List failed:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load PDF summary records from MongoDB.",
    });
  }
}

/** GET /api/admin/pdf-summaries/:summaryId */
export async function getAdminPdfSummaryDetail(req, res) {
  try {
    const { summaryId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(summaryId)) {
      return res.status(400).json({ success: false, message: "Invalid PDF summary ID." });
    }

    const row = await PdfSummary.findById(summaryId)
      .select("userId originalName fileSize pages status summary importantPoints keyTopics errorMessage createdAt updatedAt")
      .lean();

    if (!row) {
      return res.status(404).json({ success: false, message: "PDF summary record not found." });
    }

    const owner = await User.findOne({ firebaseUID: String(row.userId || "") })
      .select("firebaseUID name email photoURL")
      .lean();

    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      summary: {
        ...toPublicSummary(row, new Map(owner ? [[String(owner.firebaseUID), owner]] : [])),
        summary: String(row.summary || ""),
        importantPoints: Array.isArray(row.importantPoints) ? row.importantPoints : [],
        keyTopics: Array.isArray(row.keyTopics) ? row.keyTopics : [],
      },
    });
  } catch (error) {
    console.error("[Admin PDF Summary] Detail failed:", error);
    return res.status(500).json({ success: false, message: "Failed to load PDF summary details." });
  }
}

/** DELETE /api/admin/pdf-summaries/:summaryId
 * Deletes only the MongoDB summary record. The existing schema does not store an original PDF path/file.
 */
export async function deleteAdminPdfSummary(req, res) {
  try {
    const { summaryId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(summaryId)) {
      return res.status(400).json({ success: false, message: "Invalid PDF summary ID." });
    }

    const deleted = await PdfSummary.findByIdAndDelete(summaryId).select("_id originalName").lean();
    if (!deleted) {
      return res.status(404).json({ success: false, message: "PDF summary record not found." });
    }

    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      message: "PDF summary record deleted.",
      deletedId: String(deleted._id),
      originalName: deleted.originalName,
      note: "Only the saved summary record was deleted. The current schema does not store the original PDF file.",
    });
  } catch (error) {
    console.error("[Admin PDF Summary] Delete failed:", error);
    return res.status(500).json({ success: false, message: "Failed to delete PDF summary record." });
  }
}
