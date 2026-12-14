import mongoose from "mongoose";

const studyTaskSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    subject: {
      type: String,
      required: true,
      trim: true,
    },

    topic: {
      type: String,
      default: "",
      trim: true,
    },

    // Date format: YYYY-MM-DD
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },

    // Time format: HH:mm (24-hour)
    startTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },

    endTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
      validate: {
        validator: function (value) {
          // End time must be later than start time.
          // This schema assumes a study session does not cross midnight.
          return !this.startTime || value > this.startTime;
        },
        message: "End time must be later than start time.",
      },
    },

    priority: {
      type: String,
      enum: ["High", "Medium", "Low"],
      default: "Medium",
    },

    notes: {
      type: String,
      default: "",
      trim: true,
    },

    status: {
      type: String,
      enum: ["Pending", "Completed", "Missed"],
      default: "Pending",
      index: true,
    },

    completedAt: {
      type: Date,
      default: null,
    },

    examDate: {
      type: String,
      default: "",
    },

    deadline: {
      type: String,
      default: "",
    },

    // Email reminder settings
    reminderEnabled: {
      type: Boolean,
      default: true,
    },

    emailReminder: {
      type: Boolean,
      default: true,
    },

    reminderSent: {
      type: Boolean,
      default: false,
    },

    reminderSentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Helps find pending tasks for automatic completion and reminders.
studyTaskSchema.index({
  status: 1,
  date: 1,
  endTime: 1,
});

const StudyTask = mongoose.model("StudyTask", studyTaskSchema);

export default StudyTask;
