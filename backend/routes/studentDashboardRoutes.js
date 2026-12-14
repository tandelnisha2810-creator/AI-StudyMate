import express from "express";
import { getStudentDashboard } from "../controllers/studentDashboardController.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/dashboard", authMiddleware, getStudentDashboard);

export default router;
