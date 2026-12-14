import express from "express";

import {
  getStudyTasks,
  getStudyStats,
  createStudyTask,
  updateStudyTask,
  completeStudyTask,
  rescheduleStudyTask,
  deleteStudyTask,
  generateAIStudyPlan,
} from "../controllers/studyPlannerController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router =
  express.Router();

router.get(
  "/stats",
  authMiddleware,
  getStudyStats
);

router.get(
  "/",
  authMiddleware,
  getStudyTasks
);

router.post(
  "/",
  authMiddleware,
  createStudyTask
);

router.post(
  "/ai-plan",
  authMiddleware,
  generateAIStudyPlan
);

router.put(
  "/:id",
  authMiddleware,
  updateStudyTask
);

router.patch(
  "/:id/complete",
  authMiddleware,
  completeStudyTask
);

router.patch(
  "/:id/reschedule",
  authMiddleware,
  rescheduleStudyTask
);

router.delete(
  "/:id",
  authMiddleware,
  deleteStudyTask
);

export default router;