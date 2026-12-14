import mongoose from "mongoose";

const voiceNoteSchema = new mongoose.Schema(
  {
    // ==========================================
    // USER
    // ==========================================

    userId: {
      type: String,
      required: true,
      index: true,
    },

    // ==========================================
    // BASIC INFORMATION
    // ==========================================

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
      default: "Untitled Recording",
    },

    category: {
      type: String,
      trim: true,
      default: "Other",
    },

    // ==========================================
    // AUDIO INFORMATION
    // ==========================================

    originalName: {
      type: String,
      default: "",
      trim: true,
    },

    audioUrl: {
      type: String,
      required: true,
    },

    mimeType: {
      type: String,
      default: "audio/webm",
    },

    fileSize: {
      type: Number,
      default: 0,
    },

    duration: {
      type: Number,
      default: 0,
    },

    // ==========================================
    // AI TRANSCRIPTION
    // ==========================================

    transcript: {
      type: String,
      default: "",
    },

    // ==========================================
    // AI SUMMARY
    // ==========================================

    summary: {
      type: String,
      default: "",
    },

    // ==========================================
    // AI KEY POINTS
    // ==========================================

    keyPoints: {
      type: [String],
      default: [],
    },

    // ==========================================
    // STATUS
    // ==========================================

    status: {
      type: String,

      enum: [
        "processing",
        "completed",
        "failed",
      ],

      default: "processing",

      index: true,
    },

    errorMessage: {
      type: String,
      default: "",
    },

    // ==========================================
    // USER ACTIONS
    // ==========================================

    isFavorite: {
      type: Boolean,
      default: false,
    },

    isPinned: {
      type: Boolean,
      default: false,
    },

    // ==========================================
    // LISTENING
    // ==========================================

    listeningSeconds: {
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

voiceNoteSchema.index({
  userId: 1,
  createdAt: -1,
});

const VoiceNote =
  mongoose.model(
    "VoiceNote",
    voiceNoteSchema
  );

export default VoiceNote;