import mongoose from "mongoose";

const subjectProgressSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    subject: { type: String, required: true, trim: true },
    questionsPracticed: { type: Number, default: 0, min: 0 },
    score: { type: Number, default: 0, min: 0, max: 100 },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    lastPracticedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
subjectProgressSchema.index({ userId: 1, subject: 1 }, { unique: true });

export default mongoose.models.SubjectProgress ||
  mongoose.model("SubjectProgress", subjectProgressSchema);
