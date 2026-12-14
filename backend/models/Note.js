import mongoose from "mongoose";

// ==========================================
// NOTE SCHEMA
// ==========================================

const noteSchema = new mongoose.Schema(
  {
    // ========================================
    // USER
    // ========================================

    userId: {
      type: String,
      required: true,
      index: true,
    },

    // ========================================
    // NOTE TITLE
    // ========================================

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    // ========================================
    // CATEGORY
    // ========================================

    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    // ========================================
    // LANGUAGE
    // ========================================

    language: {
      type: String,
      required: true,
      enum: [
        "English",
        "Hindi",
        "Hinglish",
        "Gujarati",
      ],
      default: "English",
    },

    // ========================================
    // TOPIC
    // ========================================

    topic: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    // ========================================
    // AI GENERATED CONTENT
    // ========================================

    content: {
      type: String,
      required: true,
    },

    // ========================================
    // TAGS
    // ========================================

    tags: {
      type: [String],
      default: [],
    },

    // ========================================
    // PINNED
    // ========================================

    isPinned: {
      type: Boolean,
      default: false,
    },

    // ========================================
    // FAVORITE
    // ========================================

    isFavorite: {
      type: Boolean,
      default: false,
    },

    // ========================================
    // WORD COUNT
    // ========================================

    wordCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// INDEX
// ==========================================

noteSchema.index({
  userId: 1,
  createdAt: -1,
});

// ==========================================
// MODEL
// ==========================================

const Note = mongoose.model(
  "Note",
  noteSchema
);

export default Note;