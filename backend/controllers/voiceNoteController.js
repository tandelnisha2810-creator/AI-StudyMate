import VoiceNote from "../models/VoiceNote.js";

import {
  transcribeAudio,
  generateVoiceAnswer,
  generateVoiceSummary,
} from "../services/voiceAIService.js";

import fs from "fs";
import path from "path";


// ============================================================
// GET ALL VOICE NOTES
// ============================================================

export const getVoiceNotes = async (req, res) => {

  try {

    const notes =
      await VoiceNote.find({
        userId: req.user.uid,
      })
      .sort({
        isPinned: -1,
        createdAt: -1,
      });


    return res.status(200).json({
      success: true,
      voiceNotes: notes,
    });

  } catch (error) {

    console.error(
      "Get Voice Notes Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load voice notes.",
    });
  }
};


// ============================================================
// GET VOICE NOTE STATS
// ============================================================

export const getVoiceNoteStats = async (
  req,
  res
) => {

  try {

    const notes =
      await VoiceNote.find({
        userId: req.user.uid,
      });


    const totalRecordings =
      notes.length;


    const totalDuration =
      notes.reduce(
        (sum, note) =>
          sum + Number(note.duration || 0),
        0
      );


    const favorites =
      notes.filter(
        (note) => note.isFavorite
      ).length;


    const listeningSeconds =
      notes.reduce(
        (sum, note) =>
          sum +
          Number(
            note.listeningSeconds || 0
          ),
        0
      );


    return res.status(200).json({

      success: true,

      stats: {
        totalRecordings,

        totalDuration,

        favorites,

        listeningSeconds,
      },

    });

  } catch (error) {

    console.error(
      "Voice Stats Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load voice statistics.",
    });
  }
};


// ============================================================
// UPLOAD + TRANSCRIBE + AI ANSWER
// ============================================================

export const uploadVoiceNote = async (
  req,
  res
) => {

  let voiceNote = null;

  try {

    if (!req.file) {

      return res.status(400).json({
        success: false,
        message:
          "Please provide an audio recording.",
      });
    }


    const {
      title,
      category,
      duration,
      language,
    } = req.body;


    const audioUrl =
      `/uploads/voice-notes/${req.file.filename}`;


    // --------------------------------------------------------
    // CREATE PROCESSING RECORD
    // --------------------------------------------------------

    voiceNote =
      await VoiceNote.create({

        userId: req.user.uid,

        title:
          title?.trim() ||
          "Voice Question",

        category:
          category?.trim() ||
          "Other",

        originalName:
          req.file.originalname,

        audioUrl,

        mimeType:
          req.file.mimetype,

        fileSize:
          req.file.size,

        duration:
          Number(duration || 0),

        status: "processing",
      });


    console.log(
      "Voice note created:",
      voiceNote._id
    );


    // --------------------------------------------------------
    // TRANSCRIBE
    // --------------------------------------------------------

    const transcript =
      await transcribeAudio(
        req.file.path,
        language || null
      );


    // --------------------------------------------------------
    // GENERATE AI ANSWER
    // --------------------------------------------------------

    const aiAnswer =
      await generateVoiceAnswer(
        transcript
      );


    // --------------------------------------------------------
    // GENERATE SUMMARY
    // --------------------------------------------------------

    const aiSummary =
      await generateVoiceSummary(
        transcript
      );


    // --------------------------------------------------------
    // UPDATE DATABASE
    // --------------------------------------------------------

    voiceNote.transcript =
      transcript;

    voiceNote.summary =
      aiAnswer.answer ||
      aiSummary.summary;

    voiceNote.keyPoints =
      aiAnswer.keyPoints.length
        ? aiAnswer.keyPoints
        : aiSummary.keyPoints;

    voiceNote.status =
      "completed";

    await voiceNote.save();


    // --------------------------------------------------------
    // DELETE TEMP AUDIO
    // --------------------------------------------------------
    //
    // IMPORTANT:
    // We DO NOT delete audio because
    // user needs playback later.
    //
    // --------------------------------------------------------


    return res.status(201).json({

      success: true,

      message:
        "Voice note processed successfully.",

      voiceNote,

      transcript,

      answer:
        aiAnswer.answer,

      keyPoints:
        aiAnswer.keyPoints.length
          ? aiAnswer.keyPoints
          : aiSummary.keyPoints,

      summary:
        aiSummary.summary,

    });


  } catch (error) {

    console.error(
      "Upload Voice Note Error:",
      error
    );


    if (voiceNote) {

      voiceNote.status =
        "failed";

      voiceNote.errorMessage =
        error.message ||
        "Voice processing failed.";

      await voiceNote.save();
    }


    return res.status(500).json({

      success: false,

      message:
        error.message ||
        "Failed to process voice note.",
    });
  }
};


// ============================================================
// GET SINGLE VOICE NOTE
// ============================================================

export const getVoiceNote = async (
  req,
  res
) => {

  try {

    const voiceNote =
      await VoiceNote.findOne({

        _id: req.params.voiceNoteId,

        userId: req.user.uid,
      });


    if (!voiceNote) {

      return res.status(404).json({
        success: false,
        message:
          "Voice note not found.",
      });
    }


    return res.status(200).json({

      success: true,

      voiceNote,
    });


  } catch (error) {

    console.error(
      "Get Voice Note Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load voice note.",
    });
  }
};


// ============================================================
// RENAME
// ============================================================

export const renameVoiceNote = async (
  req,
  res
) => {

  try {

    const {
      title,
    } = req.body;


    if (!title?.trim()) {

      return res.status(400).json({
        success: false,
        message:
          "Title is required.",
      });
    }


    const voiceNote =
      await VoiceNote.findOneAndUpdate(

        {
          _id:
            req.params.voiceNoteId,

          userId:
            req.user.uid,
        },

        {
          $set: {
            title:
              title.trim(),
          },
        },

        {
          new: true,
        }
      );


    if (!voiceNote) {

      return res.status(404).json({
        success: false,
        message:
          "Voice note not found.",
      });
    }


    return res.status(200).json({

      success: true,

      message:
        "Voice note renamed successfully.",

      voiceNote,
    });

  } catch (error) {

    return res.status(500).json({
      success: false,
      message:
        "Failed to rename voice note.",
    });
  }
};


// ============================================================
// FAVORITE
// ============================================================

export const toggleFavorite = async (
  req,
  res
) => {

  try {

    const voiceNote =
      await VoiceNote.findOne({
        _id:
          req.params.voiceNoteId,

        userId:
          req.user.uid,
      });


    if (!voiceNote) {

      return res.status(404).json({
        success: false,
        message:
          "Voice note not found.",
      });
    }


    voiceNote.isFavorite =
      !voiceNote.isFavorite;


    await voiceNote.save();


    return res.status(200).json({

      success: true,

      voiceNote,
    });

  } catch (error) {

    return res.status(500).json({
      success: false,
      message:
        "Failed to update favorite.",
    });
  }
};


// ============================================================
// PIN
// ============================================================

export const togglePin = async (
  req,
  res
) => {

  try {

    const voiceNote =
      await VoiceNote.findOne({
        _id:
          req.params.voiceNoteId,

        userId:
          req.user.uid,
      });


    if (!voiceNote) {

      return res.status(404).json({
        success: false,
        message:
          "Voice note not found.",
      });
    }


    voiceNote.isPinned =
      !voiceNote.isPinned;


    await voiceNote.save();


    return res.status(200).json({

      success: true,

      voiceNote,
    });

  } catch (error) {

    return res.status(500).json({
      success: false,
      message:
        "Failed to update pin.",
    });
  }
};


// ============================================================
// LISTENING TIME
// ============================================================

export const updateListeningTime = async (
  req,
  res
) => {

  try {

    const seconds =
      Number(
        req.body.seconds || 0
      );


    const voiceNote =
      await VoiceNote.findOneAndUpdate(

        {
          _id:
            req.params.voiceNoteId,

          userId:
            req.user.uid,
        },

        {
          $inc: {
            listeningSeconds:
              Math.max(
                0,
                seconds
              ),
          },
        },

        {
          new: true,
        }
      );


    if (!voiceNote) {

      return res.status(404).json({
        success: false,
        message:
          "Voice note not found.",
      });
    }


    return res.status(200).json({

      success: true,

      voiceNote,
    });

  } catch (error) {

    return res.status(500).json({
      success: false,
      message:
        "Failed to update listening time.",
    });
  }
};


// ============================================================
// DELETE
// ============================================================

export const deleteVoiceNote = async (
  req,
  res
) => {

  try {

    const voiceNote =
      await VoiceNote.findOne({

        _id:
          req.params.voiceNoteId,

        userId:
          req.user.uid,
      });


    if (!voiceNote) {

      return res.status(404).json({
        success: false,
        message:
          "Voice note not found.",
      });
    }


    // --------------------------------------------------------
    // DELETE AUDIO FILE
    // --------------------------------------------------------

    if (voiceNote.audioUrl) {

      const filePath =
        path.join(
          process.cwd(),
          voiceNote.audioUrl
            .replace(
              /^\/uploads[\\/]/,
              ""
            )
        );


      if (fs.existsSync(filePath)) {

        fs.unlinkSync(
          filePath
        );
      }
    }


    await VoiceNote.deleteOne({
      _id: voiceNote._id,
    });


    return res.status(200).json({

      success: true,

      message:
        "Voice note deleted successfully.",
    });

  } catch (error) {

    console.error(
      "Delete Voice Note Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to delete voice note.",
    });
  }
};