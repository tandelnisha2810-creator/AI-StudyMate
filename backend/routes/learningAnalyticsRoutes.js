import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import {
  getLearningDashboard,
  createLearningActivity,
  deleteLearningActivity,
  upsertSubjectProgress,
} from "../controllers/learningAnalyticsController.js";

const router = express.Router();

router.get("/dashboard", authMiddleware, getLearningDashboard);
router.post("/activity", authMiddleware, createLearningActivity);
router.delete("/activity/:id", authMiddleware, deleteLearningActivity);
router.put("/subjects", authMiddleware, upsertSubjectProgress);

export default router;
