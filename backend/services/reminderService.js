
import cron from "node-cron";
import { getAuth } from "firebase-admin/auth";

import StudyTask from "../models/StudyTask.js";

import {
  sendStudyReminderEmail,
} from "./emailService.js";

// ============================================================
// TIMEZONE
// ============================================================

const TIMEZONE =
  process.env.STUDY_TIMEZONE || "Asia/Kolkata";

const REMINDER_GRACE_MINUTES = 5;

// ============================================================
// DATE / TIME HELPERS
// ============================================================

const getCurrentDateTime = () => {
  const now = new Date();

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const values = {};

  for (const part of parts) {
    if (part.type !== "literal") {
      values[part.type] = part.value;
    }
  }

  let hour = values.hour;

  if (hour === "24") {
    hour = "00";
  }

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${hour}:${values.minute}`,
  };
};

// Normalize dates to YYYY-MM-DD.
const normalizeDate = (value) => {
  if (!value) return "";

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return "";
    }

    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(value);

    const values = {};

    for (const part of parts) {
      if (part.type !== "literal") {
        values[part.type] = part.value;
      }
    }

    return `${values.year}-${values.month}-${values.day}`;
  }

  const input = String(value).trim();

  // YYYY-MM-DD or ISO date-time.
  const isoMatch = input.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // DD-MM-YYYY or DD/MM/YYYY.
  const localMatch = input.match(
    /^(\d{2})[-/](\d{2})[-/](\d{4})$/
  );

  if (localMatch) {
    return `${localMatch[3]}-${localMatch[2]}-${localMatch[1]}`;
  }

  return "";
};

// Normalize times such as 09:30, 12:30 AM, or 12:30 PM.
const normalizeTime = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  const input = String(value).trim().toUpperCase();

  const match = input.match(
    /^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/
  );

  if (!match) return "";

  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3];

  if (minute > 59 || hour > 23) {
    return "";
  }

  if (meridiem) {
    if (hour < 1 || hour > 12) {
      return "";
    }

    if (meridiem === "AM") {
      hour = hour === 12 ? 0 : hour;
    } else {
      hour = hour === 12 ? 12 : hour + 12;
    }
  }

  return `${String(hour).padStart(2, "0")}:${String(
    minute
  ).padStart(2, "0")}`;
};

const getMinuteNumber = (time) => {
  const normalized = normalizeTime(time);

  if (!normalized) return null;

  const [hour, minute] = normalized.split(":").map(Number);

  return hour * 60 + minute;
};

// ============================================================
// AUTOMATICALLY COMPLETE EXPIRED TASKS
// ============================================================

const checkExpiredStudyTasks = async () => {
  try {
    const { date: today, time: currentTime } =
      getCurrentDateTime();

    const currentMinute = getMinuteNumber(currentTime);

    console.log(
      `[Study Tasks] Checking expired tasks at ${today} ${currentTime} (${TIMEZONE})`
    );

    // Fetch Pending tasks and normalize dates before comparing.
    const pendingTasks = await StudyTask.find({
      status: "Pending",
    });

    let completedCount = 0;

    for (const task of pendingTasks) {
      try {
        const taskDate = normalizeDate(task.date);
        const taskEndTime = normalizeTime(task.endTime);
        const taskEndMinute = getMinuteNumber(taskEndTime);

        if (!taskDate) {
          console.warn(
            `[Study Tasks] Invalid date for task ${task._id}`
          );
          continue;
        }

        let isExpired = false;

        // Tasks scheduled before today have expired.
        if (taskDate < today) {
          isExpired = true;
        }

        // Today's tasks expire after their scheduled end time.
        else if (taskDate === today) {
          if (
            taskEndMinute !== null &&
            currentMinute !== null &&
            taskEndMinute <= currentMinute
          ) {
            isExpired = true;
          }
        }

        // Future-dated tasks remain Pending.
        if (!isExpired) {
          continue;
        }

        // Update only if the task is still Pending.
        const updatedTask = await StudyTask.findOneAndUpdate(
          {
            _id: task._id,
            status: "Pending",
          },
          {
            $set: {
              status: "Completed",
              completedAt: new Date(),
            },
          },
          {
            new: true,
          }
        );

        if (updatedTask) {
          completedCount++;

          console.log(
            `[Study Tasks] Automatically completed: ${task.title} (${task._id})`
          );
        }
      } catch (error) {
        console.error(
          `[Study Tasks] Failed to process task ${task._id}:`,
          error.message
        );
      }
    }

    console.log(
      `[Study Tasks] Automatic completion finished. Tasks completed: ${completedCount}`
    );
  } catch (error) {
    console.error(
      "[Study Tasks] Expiry scheduler error:",
      error.message
    );
  }
};

// ============================================================
// CHECK STUDY EMAIL REMINDERS
// ============================================================

const checkStudyReminders = async () => {
  try {
    const { date, time } = getCurrentDateTime();
    const currentMinute = getMinuteNumber(time);

    console.log(
      `[Study Reminder] Checking at ${date} ${time} (${TIMEZONE})`
    );

    const tasks = await StudyTask.find({
      status: "Pending",
      reminderEnabled: true,
      emailReminder: true,
      reminderSent: { $ne: true },
    });

    console.log(
      `[Study Reminder] Eligible tasks found: ${tasks.length}`
    );

    if (tasks.length === 0) {
      return;
    }

    const matchingTasks = tasks.filter((task) => {
      const taskDate = normalizeDate(task.date);
      const taskTime = normalizeTime(task.startTime);
      const taskMinute = getMinuteNumber(taskTime);

      console.log("[Study Reminder] Checking task:", {
        id: String(task._id),
        title: task.title,
        storedDate: task.date,
        normalizedDate: taskDate,
        storedStartTime: task.startTime,
        normalizedStartTime: taskTime,
        status: task.status,
        reminderSent: task.reminderSent,
      });

      if (taskDate !== date) {
        return false;
      }

      if (
        taskMinute === null ||
        currentMinute === null
      ) {
        console.warn(
          `[Study Reminder] Invalid start time for ${task.title}`
        );
        return false;
      }

      const minutesLate = currentMinute - taskMinute;

      return (
        minutesLate >= 0 &&
        minutesLate <= REMINDER_GRACE_MINUTES
      );
    });

    console.log(
      `[Study Reminder] Matching reminders: ${matchingTasks.length}`
    );

    if (matchingTasks.length === 0) {
      console.log(
        "[Study Reminder] No task matches today's date and reminder time."
      );
      return;
    }

    // ========================================================
    // PROCESS MATCHING TASKS
    // ========================================================

    for (const task of matchingTasks) {
      try {
        console.log(
          `[Study Reminder] Processing: ${task.title} (${task._id})`
        );

        // Resolve the task owner's Firebase account.
        const firebaseUser = await getAuth().getUser(
          String(task.userId)
        );

        const email = firebaseUser.email;

        if (!email) {
          console.error(
            `[Study Reminder] No email found for user ${task.userId}`
          );
          continue;
        }

        // Send the reminder email.
        await sendStudyReminderEmail({
          to: email,
          task,
        });

        // Mark as sent only after email sending succeeds.
        const updatedTask = await StudyTask.findOneAndUpdate(
          {
            _id: task._id,
            status: "Pending",
            reminderSent: { $ne: true },
          },
          {
            $set: {
              reminderSent: true,
              reminderSentAt: new Date(),
            },
          },
          {
            new: true,
          }
        );

        if (updatedTask) {
          console.log(
            `[Study Reminder] Email sent successfully for: ${task.title}`
          );
        }
      } catch (error) {
        console.error(
          `[Study Reminder] Failed for task ${task._id}:`,
          error.message
        );
      }
    }
  } catch (error) {
    console.error(
      "[Study Reminder] Scheduler error:",
      error.message
    );
  }
};

// ============================================================
// START REMINDER AND AUTO-COMPLETION SCHEDULERS
// ============================================================

let schedulerStarted = false;

export const startReminderScheduler = () => {
  if (schedulerStarted) {
    console.log(
      "[Study Scheduler] Scheduler is already running."
    );
    return;
  }

  schedulerStarted = true;

  console.log(
    `[Study Scheduler] Timezone: ${TIMEZONE}`
  );

  // Check expired tasks every minute.
  cron.schedule(
    "* * * * *",
    async () => {
      await checkExpiredStudyTasks();
    },
    {
      timezone: TIMEZONE,
    }
  );

  // Preserve the existing email reminder schedule.
  cron.schedule(
    "* * * * *",
    async () => {
      await checkStudyReminders();
    },
    {
      timezone: TIMEZONE,
    }
  );

  console.log(
    "[Study Scheduler] Automatic task completion and email reminders are running every minute."
  );

  // Also perform a check when the backend starts.
  void checkExpiredStudyTasks();
  void checkStudyReminders();
};
