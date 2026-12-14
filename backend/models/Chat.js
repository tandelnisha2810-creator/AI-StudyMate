import mongoose from "mongoose";

// ==========================================
// MESSAGE SCHEMA
// ==========================================

const messageSchema = new mongoose.Schema(
  {
    role: {
      type: String,

      enum: [
        "user",
        "assistant",
      ],

      required: true,
    },

    content: {
      type: String,

      required: true,

      trim: true,
    },
  },

  {
    timestamps: true,
  }
);

// ==========================================
// CHAT SCHEMA
// ==========================================

const chatSchema = new mongoose.Schema(
  {
    // --------------------------------------
    // User who owns this conversation
    // --------------------------------------

    userId: {
      type: String,

      required: true,

      index: true,
    },

    // --------------------------------------
    // Conversation title
    // --------------------------------------

    title: {
      type: String,

      default: "New Chat",

      trim: true,

      maxlength: 100,
    },

    // --------------------------------------
    // All messages in conversation
    // --------------------------------------

    messages: {
      type: [messageSchema],

      default: [],
    },
  },

  {
    timestamps: true,
  }
);

// ==========================================
// CREATE MODEL
// ==========================================

const Chat = mongoose.model(
  "Chat",
  chatSchema
);

export default Chat;