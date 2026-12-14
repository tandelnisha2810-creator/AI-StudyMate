import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import { protect, adminOnly } from "../middleware/authMiddleware.js";

import { getAdminDashboard } from "../controllers/adminDashboardController.js";

import {
  getAdminChats,
  getAdminChatDetail,
} from "../controllers/adminChatController.js";

import {
  getAdminPdfSummaries,
  getAdminPdfSummaryDetail,
  deleteAdminPdfSummary,
} from "../controllers/adminPdfSummaryController.js";

import {
  getAdminNotes,
  getAdminNoteDetail,
  deleteAdminNote,
} from "../controllers/adminNotesController.js";

import {
  getAdminVoiceNotes,
  getAdminVoiceNoteDetail,
  deleteAdminVoiceNote,
} from "../controllers/adminVoiceNoteController.js";
// Add this import with the other imports in backend/routes/adminRoutes.js:
import {
  getAdminStudyPlanner,
  getAdminStudyTaskDetail,
} from "../controllers/adminStudyPlannerController.js";
// Add this import to your existing backend/routes/adminRoutes.js imports:
import { getAdminProgress } from "../controllers/adminProgressController.js";


const router = express.Router();

const ADMIN_ROLES = ["admin", "Admin", "ADMIN"];
const PAGE_LIMIT_DEFAULT = 10;
const PAGE_LIMIT_MAX = 100;

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeRole(value) {
  return String(value || "student").toLowerCase() === "admin"
    ? "Admin"
    : "Student";
}

/* ============================================
   ADMIN DASHBOARD
   GET /api/admin/dashboard
============================================ */

router.get(
  "/dashboard",
  protect,
  adminOnly,
  getAdminDashboard
);

/* ============================================
   ADMIN AI CHAT
   GET /api/admin/chats
   GET /api/admin/chats/:chatId
============================================ */

router.get(
  "/chats",
  protect,
  adminOnly,
  getAdminChats
);

router.get(
  "/chats/:chatId",
  protect,
  adminOnly,
  getAdminChatDetail
);

/* ============================================
   ADMIN PDF SUMMARY
   GET /api/admin/pdf-summaries
   GET /api/admin/pdf-summaries/:summaryId
   DELETE /api/admin/pdf-summaries/:summaryId
============================================ */

router.get(
  "/pdf-summaries",
  protect,
  adminOnly,
  getAdminPdfSummaries
);

router.get(
  "/pdf-summaries/:summaryId",
  protect,
  adminOnly,
  getAdminPdfSummaryDetail
);

router.delete(
  "/pdf-summaries/:summaryId",
  protect,
  adminOnly,
  deleteAdminPdfSummary
);

/* ============================================
   ADMIN NOTES
   GET /api/admin/notes
   GET /api/admin/notes/:noteId
   DELETE /api/admin/notes/:noteId
============================================ */

router.get(
  "/notes",
  protect,
  adminOnly,
  getAdminNotes
);

router.get(
  "/notes/:noteId",
  protect,
  adminOnly,
  getAdminNoteDetail
);

router.delete(
  "/notes/:noteId",
  protect,
  adminOnly,
  deleteAdminNote
);

/* ============================================
   ADMIN VOICE NOTES
   GET /api/admin/voice-notes
   GET /api/admin/voice-notes/:noteId
   DELETE /api/admin/voice-notes/:noteId
============================================ */

router.get(
  "/voice-notes",
  protect,
  adminOnly,
  getAdminVoiceNotes
);

router.get(
  "/voice-notes/:noteId",
  protect,
  adminOnly,
  getAdminVoiceNoteDetail
);

router.delete(
  "/voice-notes/:noteId",
  protect,
  adminOnly,
  deleteAdminVoiceNote
);
// Add these routes before `export default router;` (do not add duplicates):
router.get("/study-planner", protect, adminOnly, getAdminStudyPlanner);
router.get("/study-planner/:taskId", protect, adminOnly, getAdminStudyTaskDetail);

// Add this route BEFORE `export default router;`.
// `protect`, `adminOnly`, and `router` should already exist in adminRoutes.js.
router.get("/progress", protect, adminOnly, getAdminProgress);


/* ============================================
   ADMIN USERS
   GET /api/admin/users
   PATCH /api/admin/users/:id/status
============================================ */

router.get("/users", protect, adminOnly, async (req, res) => {
  try {
    const requestedPage = Number.parseInt(req.query.page, 10);
    const requestedLimit = Number.parseInt(req.query.limit, 10);

    const page =
      Number.isFinite(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;

    const limit = Math.min(
      PAGE_LIMIT_MAX,
      Math.max(
        1,
        Number.isFinite(requestedLimit) && requestedLimit > 0
          ? requestedLimit
          : PAGE_LIMIT_DEFAULT
      )
    );

    const search = String(req.query.search || "")
      .trim()
      .slice(0, 100);

    const role = String(req.query.role || "All Roles");
    const status = String(req.query.status || "All Status");

    const filterParts = [];

    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");

      filterParts.push({
        $or: [
          { name: regex },
          { email: regex },
          { provider: regex },
        ],
      });
    }

    if (role === "Admin") {
      filterParts.push({
        role: { $in: ADMIN_ROLES },
      });
    } else if (role === "Student") {
      filterParts.push({
        role: { $nin: ADMIN_ROLES },
      });
    }

    if (status === "Active") {
      filterParts.push({
        isActive: true,
      });
    } else if (status === "Inactive") {
      filterParts.push({
        $or: [
          { isActive: false },
          { isActive: { $exists: false } },
        ],
      });
    }

    const filter = filterParts.length
      ? { $and: filterParts }
      : {};

    const skip = (page - 1) * limit;

    const [
      users,
      filteredTotal,
      totalUsers,
      activeUsers,
      inactiveUsers,
      adminUsers,
    ] = await Promise.all([
      User.find(filter)
        .select(
          "firebaseUID name email photoURL role provider isActive createdAt lastLogin"
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      User.countDocuments(filter),

      User.countDocuments({}),

      User.countDocuments({
        isActive: true,
      }),

      User.countDocuments({
        $or: [
          { isActive: false },
          { isActive: { $exists: false } },
        ],
      }),

      User.countDocuments({
        role: { $in: ADMIN_ROLES },
      }),
    ]);

    const pages = Math.max(
      1,
      Math.ceil(filteredTotal / limit)
    );

    return res.status(200).json({
      success: true,

      users: users.map((user) => ({
        ...user,
        role: normalizeRole(user.role),
        isActive: user.isActive === true,
      })),

      stats: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        adminUsers,
      },

      pagination: {
        page,
        limit,
        total: filteredTotal,
        pages,
        hasPreviousPage: page > 1,
        hasNextPage: page < pages,
      },
    });
  } catch (error) {
    console.error("[Admin Users] GET failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch users from MongoDB.",
    });
  }
});

/* ============================================
   ACTIVATE / DEACTIVATE USER
   PATCH /api/admin/users/:id/status
============================================ */

router.patch(
  "/users/:id/status",
  protect,
  adminOnly,
  async (req, res) => {
    try {
      const { id } = req.params;
      const { isActive } = req.body || {};

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID.",
        });
      }

      if (typeof isActive !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false.",
        });
      }

      const target = await User.findById(id).select(
        "firebaseUID name email role isActive"
      );

      if (!target) {
        return res.status(404).json({
          success: false,
          message: "User not found.",
        });
      }

      if (
        target.firebaseUID &&
        target.firebaseUID === req.user.uid &&
        isActive === false
      ) {
        return res.status(400).json({
          success: false,
          message: "You cannot deactivate your own admin account.",
        });
      }

      await User.updateOne(
        { _id: target._id },
        { $set: { isActive } }
      );

      return res.status(200).json({
        success: true,
        message: `${target.name || target.email} is now ${
          isActive ? "active" : "inactive"
        }.`,
        user: {
          _id: target._id,
          firebaseUID: target.firebaseUID,
          name: target.name,
          email: target.email,
          role: normalizeRole(target.role),
          isActive,
        },
      });
    } catch (error) {
      console.error(
        "[Admin Users] Status update failed:",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Failed to update user status.",
      });
    }
  }
);

export default router;