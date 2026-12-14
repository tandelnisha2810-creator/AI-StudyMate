import express from "express";
import multer from "multer";

import {
  uploadAndSummarizePdf,
  getPdfSummaries,
  getPdfStats,
  getPdfSummary,
  deletePdfSummary,
} from "../controllers/pdfSummaryController.js";

import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

/*
==================================================
MULTER CONFIGURATION
==================================================
*/

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 20 * 1024 * 1024,
  },

  fileFilter: (req, file, cb) => {
    if (
      file.mimetype ===
      "application/pdf"
    ) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Only PDF files are allowed."
        )
      );
    }
  },
});

/*
==================================================
AUTHENTICATION
==================================================
*/

router.use(protect);

/*
==================================================
ROUTES
==================================================
*/

router.post(
  "/upload",
  upload.single("pdf"),
  uploadAndSummarizePdf
);

router.get(
  "/",
  getPdfSummaries
);

router.get(
  "/stats",
  getPdfStats
);

router.get(
  "/:pdfId",
  getPdfSummary
);

router.delete(
  "/:pdfId",
  deletePdfSummary
);

export default router;