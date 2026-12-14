import Note from "../models/Note.js";
import {
  generateAINote,
} from "../services/noteAIService.js";

// ==========================================
// WORD COUNT HELPER
// ==========================================

const calculateWordCount = (text) => {
  if (!text) {
    return 0;
  }

  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .length;
};

// ==========================================
// GENERATE AI NOTE
// ==========================================

export const generateNote = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "Authentication required.",
      });
    }

    const {
      category,
      language,
      topic,
    } = req.body;

    // ========================================
    // VALIDATION
    // ========================================

    if (!category?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "Category is required.",
      });
    }

    if (!language?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "Language is required.",
      });
    }

    if (!topic?.trim()) {
      return res.status(400).json({
        success: false,
        message:
          "Topic is required.",
      });
    }

    console.log(
      "Generating AI Note..."
    );

    console.log(
      "User:",
      req.user.email || userId
    );

    console.log(
      "Category:",
      category
    );

    console.log(
      "Language:",
      language
    );

    console.log(
      "Topic:",
      topic
    );

    // ========================================
    // CALL GROQ AI
    // ========================================

    const aiNote =
      await generateAINote({
        category: category.trim(),
        language: language.trim(),
        topic: topic.trim(),
      });

    // ========================================
    // WORD COUNT
    // ========================================

    const wordCount =
      calculateWordCount(
        aiNote.content
      );

    // ========================================
    // SAVE TO MONGODB
    // ========================================

    const note = await Note.create({
      userId,

      title: aiNote.title,

      category: category.trim(),

      language: language.trim(),

      topic: topic.trim(),

      content: aiNote.content,

      tags: aiNote.tags,

      isPinned: false,

      isFavorite: false,

      wordCount,
    });

    console.log(
      "NOTE SAVED SUCCESSFULLY"
    );

    console.log(
      "Note ID:",
      note._id.toString()
    );

    // ========================================
    // RESPONSE
    // ========================================

    return res.status(201).json({
      success: true,

      message:
        "AI note generated successfully.",

      note,
    });
  } catch (error) {
    console.error(
      "Generate Note Error:",
      error
    );

    return res.status(500).json({
      success: false,

      message:
        error.message ||
        "Failed to generate note.",
    });
  }
};

// ==========================================
// GET ALL NOTES
// ==========================================

export const getNotes = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "Authentication required.",
      });
    }

    const notes =
      await Note.find({ userId })
        .sort({
          isPinned: -1,
          createdAt: -1,
        })
        .lean();

    return res.status(200).json({
      success: true,
      notes,
    });
  } catch (error) {
    console.error(
      "Get Notes Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load notes.",
    });
  }
};

// ==========================================
// GET SINGLE NOTE
// ==========================================

export const getNote = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    const { noteId } = req.params;

    const note =
      await Note.findOne({
        _id: noteId,
        userId,
      });

    if (!note) {
      return res.status(404).json({
        success: false,
        message:
          "Note not found.",
      });
    }

    return res.status(200).json({
      success: true,
      note,
    });
  } catch (error) {
    console.error(
      "Get Note Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load note.",
    });
  }
};

// ==========================================
// UPDATE NOTE
// ==========================================

export const updateNote = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    const { noteId } = req.params;

    const {
      title,
      content,
      category,
      language,
      topic,
    } = req.body;

    const note =
      await Note.findOne({
        _id: noteId,
        userId,
      });

    if (!note) {
      return res.status(404).json({
        success: false,
        message:
          "Note not found.",
      });
    }

    if (
      title !== undefined &&
      title.trim()
    ) {
      note.title = title.trim();
    }

    if (
      content !== undefined
    ) {
      note.content = content;

      note.wordCount =
        calculateWordCount(
          content
        );
    }

    if (
      category !== undefined &&
      category.trim()
    ) {
      note.category =
        category.trim();
    }

    if (
      language !== undefined &&
      language.trim()
    ) {
      note.language =
        language.trim();
    }

    if (
      topic !== undefined &&
      topic.trim()
    ) {
      note.topic =
        topic.trim();
    }

    await note.save();

    return res.status(200).json({
      success: true,
      message:
        "Note updated successfully.",
      note,
    });
  } catch (error) {
    console.error(
      "Update Note Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update note.",
    });
  }
};

// ==========================================
// TOGGLE PIN
// ==========================================

export const togglePin = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    const { noteId } = req.params;

    const note =
      await Note.findOne({
        _id: noteId,
        userId,
      });

    if (!note) {
      return res.status(404).json({
        success: false,
        message:
          "Note not found.",
      });
    }

    note.isPinned =
      !note.isPinned;

    await note.save();

    return res.status(200).json({
      success: true,
      message: note.isPinned
        ? "Note pinned."
        : "Note unpinned.",
      note,
    });
  } catch (error) {
    console.error(
      "Toggle Pin Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update pin.",
    });
  }
};

// ==========================================
// TOGGLE FAVORITE
// ==========================================

export const toggleFavorite = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    const { noteId } = req.params;

    const note =
      await Note.findOne({
        _id: noteId,
        userId,
      });

    if (!note) {
      return res.status(404).json({
        success: false,
        message:
          "Note not found.",
      });
    }

    note.isFavorite =
      !note.isFavorite;

    await note.save();

    return res.status(200).json({
      success: true,
      message: note.isFavorite
        ? "Note added to favorites."
        : "Note removed from favorites.",
      note,
    });
  } catch (error) {
    console.error(
      "Toggle Favorite Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update favorite.",
    });
  }
};

// ==========================================
// DELETE NOTE
// ==========================================

export const deleteNote = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    const { noteId } = req.params;

    const note =
      await Note.findOneAndDelete({
        _id: noteId,
        userId,
      });

    if (!note) {
      return res.status(404).json({
        success: false,
        message:
          "Note not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Note deleted successfully.",
    });
  } catch (error) {
    console.error(
      "Delete Note Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to delete note.",
    });
  }
};

// ==========================================
// GET NOTE STATISTICS
// ==========================================

export const getNoteStats = async (
  req,
  res
) => {
  try {
    const userId = req.user?.uid;

    const result =
      await Note.aggregate([
        {
          $match: {
            userId,
          },
        },

        {
          $group: {
            _id: null,

            totalNotes: {
              $sum: 1,
            },

            pinned: {
              $sum: {
                $cond: [
                  "$isPinned",
                  1,
                  0,
                ],
              },
            },

            favorites: {
              $sum: {
                $cond: [
                  "$isFavorite",
                  1,
                  0,
                ],
              },
            },

            wordsWritten: {
              $sum: "$wordCount",
            },
          },
        },
      ]);

    const stats =
      result[0] || {
        totalNotes: 0,
        pinned: 0,
        favorites: 0,
        wordsWritten: 0,
      };

    return res.status(200).json({
      success: true,

      stats: {
        totalNotes:
          stats.totalNotes || 0,

        pinned:
          stats.pinned || 0,

        favorites:
          stats.favorites || 0,

        wordsWritten:
          stats.wordsWritten || 0,
      },
    });
  } catch (error) {
    console.error(
      "Get Note Stats Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load note statistics.",
    });
  }
};