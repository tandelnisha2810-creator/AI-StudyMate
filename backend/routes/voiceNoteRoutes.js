import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";

import {
  getVoiceNotes,
  getVoiceNoteStats,
  uploadVoiceNote,
  getVoiceNote,
  renameVoiceNote,
  toggleFavorite,
  togglePin,
  updateListeningTime,
  deleteVoiceNote,
} from "../controllers/voiceNoteController.js";

import {
  protect,
} from "../middleware/authMiddleware.js";


const router =
  express.Router();


// ============================================================
// UPLOAD DIRECTORY
// ============================================================

const uploadDirectory =
  path.join(
    process.cwd(),
    "uploads",
    "voice-notes"
  );


if (
  !fs.existsSync(
    uploadDirectory
  )
) {

  fs.mkdirSync(
    uploadDirectory,
    {
      recursive: true,
    }
  );
}


// ============================================================
// MULTER STORAGE
// ============================================================

const storage =
  multer.diskStorage({

    destination: (
      req,
      file,
      cb
    ) => {

      cb(
        null,
        uploadDirectory
      );
    },


    filename: (
      req,
      file,
      cb
    ) => {

      const extension =
        path.extname(
          file.originalname
        ) ||
        ".webm";


      const filename =
        `voice-${Date.now()}-${Math.round(
          Math.random() * 1000000
        )}${extension}`;


      cb(
        null,
        filename
      );
    },
  });


// ============================================================
// MULTER
// ============================================================

const upload =
  multer({

    storage,

    limits: {

      fileSize:
        25 * 1024 * 1024,
    },


    fileFilter: (
      req,
      file,
      cb
    ) => {

      const allowedTypes = [

        "audio/webm",

        "audio/webm;codecs=opus",

        "audio/wav",

        "audio/wave",

        "audio/x-wav",

        "audio/mpeg",

        "audio/mp3",

        "audio/mp4",

        "audio/m4a",

        "audio/ogg",

        "audio/opus",
      ];


      const isAudio =
        file.mimetype.startsWith(
          "audio/"
        ) ||
        allowedTypes.includes(
          file.mimetype
        );


      if (isAudio) {

        cb(
          null,
          true
        );

      } else {

        cb(
          new Error(
            "Only audio files are allowed."
          )
        );
      }
    },
  });


// ============================================================
// AUTHENTICATION
// ============================================================

router.use(
  protect
);


// ============================================================
// GET ALL
// ============================================================

router.get(
  "/",
  getVoiceNotes
);


// ============================================================
// STATS
// ============================================================

router.get(
  "/stats",
  getVoiceNoteStats
);


// ============================================================
// UPLOAD
// ============================================================

router.post(
  "/upload",
  upload.single("audio"),
  uploadVoiceNote
);


// ============================================================
// RENAME
// ============================================================

router.patch(
  "/:voiceNoteId/rename",
  renameVoiceNote
);


// ============================================================
// FAVORITE
// ============================================================

router.patch(
  "/:voiceNoteId/favorite",
  toggleFavorite
);


// ============================================================
// PIN
// ============================================================

router.patch(
  "/:voiceNoteId/pin",
  togglePin
);


// ============================================================
// LISTENING TIME
// ============================================================

router.patch(
  "/:voiceNoteId/listening",
  updateListeningTime
);


// ============================================================
// DELETE
// ============================================================

router.delete(
  "/:voiceNoteId",
  deleteVoiceNote
);


// ============================================================
// SINGLE VOICE NOTE
// ============================================================

router.get(
  "/:voiceNoteId",
  getVoiceNote
);


export default router;