// ============================================================
// AI STUDYMATE - BACKEND SERVER
// ============================================================

import "dotenv/config";

import express from "express";
import cors from "cors";
import path from "path";

// ============================================================
// DATABASE
// ============================================================

import connectDB from "./config/db.js";

// ============================================================
// FIREBASE ADMIN
// ============================================================

import "./config/firebaseAdmin.js";

// ============================================================
// EXISTING ROUTES
// ============================================================

import authRoutes from "./routes/authRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import pdfSummaryRoutes from "./routes/pdfSummaryRoutes.js";
import noteRoutes from "./routes/noteRoutes.js";
import voiceNoteRoutes from "./routes/voiceNoteRoutes.js";
import placementRoutes from "./routes/placementRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import learningAnalyticsRoutes from "./routes/learningAnalyticsRoutes.js";

// ============================================================
// STUDY PLANNER ROUTE
// ============================================================

import studyPlannerRoutes from "./routes/studyPlannerRoutes.js";

// ============================================================
// STUDY PLANNER REMINDER
// ============================================================

import {
  startReminderScheduler,
} from "./services/reminderService.js";

// ============================================================
// AUTHENTICATION
// ============================================================

import {
  protect,
} from "./middleware/authMiddleware.js";

// ============================================================
// GROQ AI
// ============================================================

import {
  generateAIResponse,
} from "./services/groqService.js";

// ============================================================
// EMAIL SERVICE
// ============================================================

import {
  verifyEmailTransporter,
} from "./services/emailService.js";
import studentDashboardRoutes from "./routes/studentDashboardRoutes.js";


import "dotenv/config";

import dns from "node:dns";


// ============================================================
// MONGODB ATLAS DNS FIX
// ============================================================

dns.setServers(["8.8.8.8", "8.8.4.4"]);

console.log("Custom DNS configured for MongoDB Atlas");
// ============================================================
// CREATE EXPRESS APP
// ============================================================

const app = express();

// ============================================================
// PORT
// ============================================================

const PORT =
  process.env.PORT || 5000;

// ============================================================
// FRONTEND URL
// ============================================================

const FRONTEND_URL =
  process.env.FRONTEND_URL ||
  "http://localhost:5173";

// ============================================================
// CORS
// ============================================================

app.use(
  cors({
    origin: [
      FRONTEND_URL,
      "http://localhost:5173",
      "http://127.0.0.1:5173",
    ],

    credentials: true,

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

// ============================================================
// BODY PARSER
// ============================================================

app.use(
  express.json({
    limit: "10mb",
  })
);

app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

// ============================================================
// REQUEST LOGGER
// ============================================================

app.use(
  (req, res, next) => {
    console.log(
      `${new Date().toISOString()} | ${req.method} | ${req.originalUrl}`
    );

    next();
  }
);
app.use("/api/placement", placementRoutes);
app.use("/api/admin", adminRoutes);
// ============================================================
// VOICE AUDIO FILES
// ============================================================
//
// Voice recordings are stored in:
//
// backend/uploads/voice-notes/
//
// Browser URL:
//
// http://localhost:5000/uploads/voice-notes/filename.webm
//
// ============================================================

app.use(
  "/uploads",
  express.static(
    path.join(
      process.cwd(),
      "uploads"
    )
  )
);

app.use("/api/student", studentDashboardRoutes);
app.use("/api/learning-analytics", learningAnalyticsRoutes);
// ============================================================
// ROOT API
// ============================================================

app.get(
  "/",
  (req, res) => {
    res.status(200).json({
      success: true,

      message:
        "AI StudyMate Backend is running successfully.",

      project:
        "AI StudyMate",

      version:
        "1.0.0",

      server:
        `http://localhost:${PORT}`,

      timestamp:
        new Date().toISOString(),
    });
  }
);

// ============================================================
// HEALTH CHECK
// ============================================================

app.get(
  "/api/health",
  (req, res) => {
    res.status(200).json({
      success: true,

      status: "OK",

      message:
        "AI StudyMate Backend is healthy.",

      database:
        "MongoDB",

      firebase:
        "Enabled",

      ai:
        "Groq",

      timestamp:
        new Date().toISOString(),
    });
  }
);

// ============================================================
// AUTH API
// ============================================================
//
// Base URL:
//
// http://localhost:5000/api/auth
//
// ============================================================

app.use(
  "/api/auth",
  authRoutes
);

// ============================================================
// PROFILE API
// ============================================================
//
// Base URL:
//
// http://localhost:5000/api/profile
//
// ============================================================

app.use(
  "/api/profile",
  profileRoutes
);

// ============================================================
// AI CHAT API
// ============================================================
//
// Base URL:
//
// http://localhost:5000/api/chat
//
// ============================================================

app.use(
  "/api/chat",
  chatRoutes
);

// ============================================================
// AI PDF SUMMARY API
// ============================================================
//
// Base URL:
//
// http://localhost:5000/api/pdf-summary
//
// ============================================================

app.use(
  "/api/pdf-summary",
  pdfSummaryRoutes
);

// ============================================================
// NOTES API
// ============================================================
//
// Base URL:
//
// http://localhost:5000/api/notes
//
// ============================================================

app.use(
  "/api/notes",
  noteRoutes
);

// ============================================================
// VOICE NOTES API
// ============================================================
//
// Base URL:
//
// http://localhost:5000/api/voice-notes
//
// ============================================================

app.use(
  "/api/voice-notes",
  voiceNoteRoutes
);

// ============================================================
// STUDY PLANNER API
// ============================================================
//
// Base URL:
//
// http://localhost:5000/api/study-planner
//
// ============================================================

app.use(
  "/api/study-planner",
  studyPlannerRoutes
);

// ============================================================
// GROQ AI TEST API
// ============================================================
//
// GET:
//
// http://localhost:5000/api/test-groq
//
// Firebase authentication required.
//
// ============================================================

app.get(
  "/api/test-groq",
  protect,
  async (req, res) => {

    try {

      console.log(
        "Groq test requested by:",
        req.user?.email ||
          req.user?.uid
      );

      const aiResponse =
        await generateAIResponse(
          "Explain MongoDB in simple words for an MCA student."
        );

      return res.status(200).json({

        success: true,

        message:
          "Groq AI is working successfully.",

        response:
          aiResponse,

      });

    } catch (error) {

      console.error(
        "Groq Test Error:",
        error
      );

      return res.status(500).json({

        success: false,

        message:
          error.message ||
          "Groq AI test failed.",

      });
    }
  }
);

// ============================================================
// 404 HANDLER
// ============================================================

app.use(
  (req, res) => {

    res.status(404).json({

      success: false,

      message:
        `Route not found: ${req.method} ${req.originalUrl}`,

    });
  }
);

// ============================================================
// GLOBAL ERROR HANDLER
// ============================================================

app.use(
  (
    error,
    req,
    res,
    next
  ) => {

    console.error(
      "Global Server Error:",
      error
    );

    // --------------------------------------------------------
    // MULTER ERROR
    // --------------------------------------------------------

    if (
      error?.name ===
      "MulterError"
    ) {

      return res.status(400).json({

        success: false,

        message:
          error.message ||
          "File upload failed.",

      });
    }

    // --------------------------------------------------------
    // PDF ERROR
    // --------------------------------------------------------

    if (
      error?.message ===
      "Only PDF files are allowed."
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Only PDF files are allowed.",

      });
    }

    // --------------------------------------------------------
    // AUDIO ERROR
    // --------------------------------------------------------

    if (
      error?.message ===
      "Only audio files are allowed."
    ) {

      return res.status(400).json({

        success: false,

        message:
          "Only audio files are allowed.",

      });
    }

    // --------------------------------------------------------
    // FILE SIZE ERROR
    // --------------------------------------------------------

    if (
      error?.code ===
      "LIMIT_FILE_SIZE"
    ) {

      return res.status(400).json({

        success: false,

        message:
          "File size is too large.",

      });
    }

    // --------------------------------------------------------
    // DEFAULT ERROR
    // --------------------------------------------------------

    return res.status(500).json({

      success: false,

      message:
        error?.message ||
        "Internal server error.",

      ...(process.env.NODE_ENV ===
      "development"
        ? {
            error:
              error?.stack,
          }
        : {}),
    });
  }
);

// ============================================================
// START SERVER
// ============================================================

const startServer =
  async () => {

    try {

      console.log(
        "=============================================="
      );

      console.log(
        "Starting AI StudyMate Backend..."
      );

      console.log(
        "=============================================="
      );

      // ======================================================
      // CONNECT DATABASE
      // ======================================================

      console.log(
        "Connecting to MongoDB Atlas..."
      );

      await connectDB();

      console.log(
        "MongoDB connection successful."
      );

      // ======================================================
      // VERIFY EMAIL TRANSPORTER
      // ======================================================

      console.log(
        "Checking email transporter configuration..."
      );

      const emailReady =
        await verifyEmailTransporter();

      if (emailReady) {

        console.log(
          "Email configuration verified successfully."
        );

      } else {

        console.error(
          "WARNING: Email configuration failed. Study Planner reminders may not send emails."
        );

        console.error(
          "Please check EMAIL_HOST, EMAIL_PORT, EMAIL_USER and EMAIL_PASS in backend/.env."
        );

      }

      // ======================================================
      // START STUDY PLANNER REMINDER SCHEDULER
      // ======================================================

      startReminderScheduler();

      console.log(
        "Study Planner Reminder Scheduler started."
      );

      // ======================================================
      // START EXPRESS SERVER
      // ======================================================

      app.listen(
        PORT,
        () => {

          console.log(
            "=============================================="
          );

          console.log(
            "AI StudyMate Backend Started"
          );

          console.log(
            "=============================================="
          );

          console.log(
            `Server: http://localhost:${PORT}`
          );

          console.log(
            `Health: http://localhost:${PORT}/api/health`
          );

          console.log(
            `Auth API: http://localhost:${PORT}/api/auth`
          );

          console.log(
            `Profile API: http://localhost:${PORT}/api/profile`
          );

          console.log(
            `Chat API: http://localhost:${PORT}/api/chat`
          );

          console.log(
            `PDF Summary API: http://localhost:${PORT}/api/pdf-summary`
          );

          console.log(
            `Notes API: http://localhost:${PORT}/api/notes`
          );

          console.log(
            `Voice Notes API: http://localhost:${PORT}/api/voice-notes`
          );

          console.log(
            `Study Planner API: http://localhost:${PORT}/api/study-planner`
          );

          console.log(
            `Voice Files: http://localhost:${PORT}/uploads/voice-notes`
          );

          console.log(
            `Groq Test: http://localhost:${PORT}/api/test-groq`
          );

          console.log(
            "=============================================="
          );
        }
      );

    } catch (error) {

      console.error(
        "=============================================="
      );

      console.error(
        "SERVER STARTUP FAILED"
      );

      console.error(
        "=============================================="
      );

      console.error(
        error.message
      );

      process.exit(1);
    }
  };

// ============================================================
// RUN SERVER
// ============================================================

startServer();