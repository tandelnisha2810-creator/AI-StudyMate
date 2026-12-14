import mongoose from "mongoose";

const learningActivitySchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ["ai_chat", "note", "voice_note", "pdf_summary", "planner", "placement", "study", "other"],
      default: "other",
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, default: "", trim: true, maxlength: 500 },
    subject: { type: String, default: "", trim: true },
    durationMinutes: { type: Number, default: 0, min: 0 },
    score: { type: Number, default: null, min: 0, max: 100 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    occurredAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

learningActivitySchema.index({ userId: 1, occurredAt: -1 });

export default mongoose.models.LearningActivity ||
  mongoose.model("LearningActivity", learningActivitySchema);
