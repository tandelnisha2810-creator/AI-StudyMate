import mongoose from "mongoose";

const placementSchema = new mongoose.Schema(
  {
    // Firebase authenticated user's UID
    firebaseUID: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },

    // Placement activity type
    type: {
      type: String,
      enum: ["resume", "aptitude", "technical", "interview"],
      required: true,
      index: true,
    },

    // Activity title
    title: {
      type: String,
      default: "",
      trim: true,
    },

    // Resume information
    resumeText: {
      type: String,
      default: "",
    },

    analysis: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // Questions and options, including correct answers internally
    questions: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    // User's submitted answers
    answers: {
      type: [mongoose.Schema.Types.Mixed],
      default: [],
    },

    // Score remains null until the activity is evaluated
    score: {
      type: Number,
      default: null,
      min: 0,
    },

    totalQuestions: {
      type: Number,
      default: 0,
      min: 0,
    },

    // AI interview feedback or other evaluation details
    feedback: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // Null means the activity has not been completed
    completedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Helpful for fetching a user's placement activity history
placementSchema.index({
  firebaseUID: 1,
  createdAt: -1,
});

// Helpful for filtering completed tests and interviews
placementSchema.index({
  firebaseUID: 1,
  type: 1,
  completedAt: -1,
});

const Placement = mongoose.model("Placement", placementSchema);

export default Placement;


