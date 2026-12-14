import express from "express";

import {
  generateNote,
  getNotes,
  getNote,
  updateNote,
  togglePin,
  toggleFavorite,
  deleteNote,
  getNoteStats,
} from "../controllers/noteController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";

// ==========================================
// ROUTER
// ==========================================

const router =
  express.Router();

// ==========================================
// ALL NOTES ROUTES ARE PROTECTED
// ==========================================

router.use(protect);

// ==========================================
// GENERATE AI NOTE
// ==========================================

router.post(
  "/generate",
  generateNote
);

// ==========================================
// NOTE STATISTICS
// IMPORTANT: before /:noteId
// ==========================================

router.get(
  "/stats",
  getNoteStats
);

// ==========================================
// GET ALL NOTES
// ==========================================

router.get(
  "/",
  getNotes
);

// ==========================================
// UPDATE NOTE
// ==========================================

router.put(
  "/:noteId",
  updateNote
);

// ==========================================
// PIN / UNPIN
// ==========================================

router.patch(
  "/:noteId/pin",
  togglePin
);

// ==========================================
// FAVORITE / UNFAVORITE
// ==========================================

router.patch(
  "/:noteId/favorite",
  toggleFavorite
);

// ==========================================
// DELETE NOTE
// ==========================================

router.delete(
  "/:noteId",
  deleteNote
);

// ==========================================
// GET SINGLE NOTE
// ==========================================

router.get(
  "/:noteId",
  getNote
);

// ==========================================
// EXPORT
// ==========================================

export default router;