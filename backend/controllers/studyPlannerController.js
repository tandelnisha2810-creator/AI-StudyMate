import StudyTask from "../models/StudyTask.js";

/* =========================================================
   GET LOGGED-IN USER ID
========================================================= */

function getUserId(req) {
  return (
    req.firebaseUID ||
    req.firebaseUid ||
    req.user?.uid ||
    req.user?.firebaseUID ||
    req.user?.id ||
    null
  );
}

/* =========================================================
   CALCULATE MINUTES BETWEEN START & END TIME
========================================================= */

function minutesBetween(start, end) {
  if (!start || !end) {
    return 0;
  }

  const [startHour, startMinute] =
    start.split(":").map(Number);

  const [endHour, endMinute] =
    end.split(":").map(Number);

  let minutes =
    endHour * 60 +
    endMinute -
    (startHour * 60 + startMinute);

  // If end time is next day
  if (minutes < 0) {
    minutes += 24 * 60;
  }

  return minutes;
}

/* =========================================================
   CURRENT DATE/TIME IN STUDY TIMEZONE
========================================================= */

function getCurrentDateTime() {
  const timeZone = process.env.STUDY_TIMEZONE || "Asia/Kolkata";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const values = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }

  const hour = values.hour === "24" ? "00" : values.hour;
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${hour}:${values.minute}`,
  };
}

/* =========================================================
   AUTOMATICALLY COMPLETE EXPIRED PENDING TASKS

   This helper runs when the user's tasks or stats are fetched.
   The background scheduler in reminderService.js handles
   completion even when the user does not call these APIs.
========================================================= */

async function markMissedTasks(userId) {
  const { date: today, time: currentTime } = getCurrentDateTime();

  // Tasks from previous dates are completed after their schedule has passed.
  await StudyTask.updateMany(
    {
      userId,
      status: "Pending",
      date: { $lt: today },
    },
    {
      $set: {
        status: "Completed",
        completedAt: new Date(),
      },
    }
  );

  // Today's tasks are completed once their end time is reached.
  await StudyTask.updateMany(
    {
      userId,
      status: "Pending",
      date: today,
      endTime: {
        $exists: true,
        $ne: "",
        $lte: currentTime,
      },
    },
    {
      $set: {
        status: "Completed",
        completedAt: new Date(),
      },
    }
  );
}

/* =========================================================
   1. GET ALL STUDY TASKS
========================================================= */

export const getStudyTasks = async (
  req,
  res
) => {
  try {
    const userId = getUserId(req);

    // Check authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "User not authenticated.",
      });
    }

    // Automatically complete expired Pending tasks
    await markMissedTasks(userId);

    // Get user's tasks
    const tasks = await StudyTask.find({
      userId: userId,
    }).sort({
      date: 1,
      startTime: 1,
    });

    return res.status(200).json({
      success: true,
      tasks: tasks,
    });
  } catch (error) {
    console.error(
      "GET STUDY TASKS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to load study tasks.",
      error: error.message,
    });
  }
};

/* =========================================================
   2. CREATE NEW STUDY TASK
========================================================= */

export const createStudyTask = async (
  req,
  res
) => {
  try {
    const userId = getUserId(req);

    // Check authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "User not authenticated.",
      });
    }

    const {
      title,
      subject,
      topic,
      date,
      startTime,
      endTime,
      priority,
      notes,
      examDate,
      deadline,
      reminderEnabled,
      emailReminder,
    } = req.body;

    const parseBoolean = (value, fallback = false) => {
      if (value === undefined || value === null) return fallback;
      if (typeof value === "boolean") return value;
      return String(value).toLowerCase() === "true";
    };

    /* -----------------------------------------------------
       VALIDATION
    ----------------------------------------------------- */

    if (
      !title ||
      !title.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Task title is required.",
      });
    }

    if (
      !subject ||
      !subject.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Subject is required.",
      });
    }

    if (!date) {
      return res.status(400).json({
        success: false,
        message:
          "Study date is required.",
      });
    }

    if (!startTime) {
      return res.status(400).json({
        success: false,
        message:
          "Start time is required.",
      });
    }

    if (!endTime) {
      return res.status(400).json({
        success: false,
        message:
          "End time is required.",
      });
    }

    if (endTime <= startTime) {
      return res.status(400).json({
        success: false,
        message:
          "End time must be after start time.",
      });
    }

    /* -----------------------------------------------------
       CREATE TASK
    ----------------------------------------------------- */

    const task = await StudyTask.create({
      userId: userId,

      title: title.trim(),

      subject: subject.trim(),

      topic:
        topic?.trim() || "",

      date: date,

      startTime: startTime,

      endTime: endTime,

      priority:
        priority || "Medium",

      notes:
        notes?.trim() || "",

      status: "Pending",

      completedAt: null,

      examDate:
        examDate || "",

      deadline:
        deadline || "",

      reminderEnabled: parseBoolean(reminderEnabled, true),
      emailReminder: parseBoolean(emailReminder, true),
      reminderSent: false,
      reminderSentAt: null,
    });

    return res.status(201).json({
      success: true,

      message:
        "Study task created successfully.",

      task: task,
    });
  } catch (error) {
    console.error(
      "CREATE STUDY TASK ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to create study task.",
      error: error.message,
    });
  }
};

/* =========================================================
   3. UPDATE STUDY TASK
========================================================= */

export const updateStudyTask = async (
  req,
  res
) => {
  try {
    const userId = getUserId(req);

    // Authentication check
    if (!userId) {
      return res.status(401).json({
        success: false,
        message:
          "User not authenticated.",
      });
    }

    const { id } = req.params;

    /* -----------------------------------------------------
       FIND TASK
    ----------------------------------------------------- */

    const task = await StudyTask.findOne({
      _id: id,
      userId: userId,
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message:
          "Study task not found.",
      });
    }

    /* -----------------------------------------------------
       UPDATE ONLY ALLOWED FIELDS
    ----------------------------------------------------- */

    const allowedFields = [
      "title",
      "subject",
      "topic",
      "date",
      "startTime",
      "endTime",
      "priority",
      "notes",
      "examDate",
      "deadline",
      "status",
      "completedAt",
      "reminderEnabled",
      "emailReminder",
    ];

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        if (field === "reminderEnabled" || field === "emailReminder") {
          const value = req.body[field];
          task[field] =
            typeof value === "boolean"
              ? value
              : String(value).toLowerCase() === "true";
        } else {
          task[field] = req.body[field];
        }
      }
    });

    // If schedule or reminder preferences change, allow a fresh reminder.
    const scheduleChanged =
      req.body.date !== undefined ||
      req.body.startTime !== undefined ||
      req.body.reminderEnabled !== undefined ||
      req.body.emailReminder !== undefined;

    if (scheduleChanged) {
      task.reminderSent = false;
      task.reminderSentAt = null;
    }

    /* -----------------------------------------------------
       VALIDATION
    ----------------------------------------------------- */

    if (
      !task.title ||
      !task.title.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Task title is required.",
      });
    }

    if (
      !task.subject ||
      !task.subject.trim()
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Subject is required.",
      });
    }

    if (
      task.endTime <=
      task.startTime
    ) {
      return res.status(400).json({
        success: false,
        message:
          "End time must be after start time.",
      });
    }

    /* -----------------------------------------------------
       SAVE
    ----------------------------------------------------- */

    await task.save();

    return res.status(200).json({
      success: true,

      message:
        "Study task updated successfully.",

      task: task,
    });
  } catch (error) {
    console.error(
      "UPDATE STUDY TASK ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to update study task.",
      error: error.message,
    });
  }
};

/* =========================================================
   4. MARK TASK AS COMPLETED
========================================================= */

export const completeStudyTask =
  async (req, res) => {
    try {
      const userId =
        getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "User not authenticated.",
        });
      }

      const { id } = req.params;

      const task =
        await StudyTask.findOne({
          _id: id,
          userId: userId,
        });

      if (!task) {
        return res.status(404).json({
          success: false,
          message:
            "Study task not found.",
        });
      }

      task.status =
        "Completed";

      task.completedAt =
        new Date();

      await task.save();

      return res.status(200).json({
        success: true,

        message:
          "Task marked as completed.",

        task: task,
      });
    } catch (error) {
      console.error(
        "COMPLETE STUDY TASK ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to complete study task.",
        error: error.message,
      });
    }
  };

/* =========================================================
   5. RESCHEDULE STUDY TASK
========================================================= */

export const rescheduleStudyTask =
  async (req, res) => {
    try {
      const userId =
        getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "User not authenticated.",
        });
      }

      const { id } = req.params;

      const { date } =
        req.body;

      /* -----------------------------------------------------
         VALIDATE DATE
      ----------------------------------------------------- */

      if (!date) {
        return res.status(400).json({
          success: false,
          message:
            "New study date is required.",
        });
      }

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(
          date
        )
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Date must be in YYYY-MM-DD format.",
        });
      }

      /* -----------------------------------------------------
         UPDATE
      ----------------------------------------------------- */

      const task =
        await StudyTask.findOneAndUpdate(
          {
            _id: id,
            userId: userId,
          },
          {
            $set: {
              date: date,

              status:
                "Pending",

              completedAt:
                null,

              // Reset reminder after rescheduling the task
              reminderSent:
                false,

              reminderSentAt:
                null,
            },
          },
          {
            new: true,
          }
        );

      if (!task) {
        return res.status(404).json({
          success: false,
          message:
            "Study task not found.",
        });
      }

      return res.status(200).json({
        success: true,

        message:
          "Study task rescheduled successfully.",

        task: task,
      });
    } catch (error) {
      console.error(
        "RESCHEDULE STUDY TASK ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to reschedule study task.",
        error: error.message,
      });
    }
  };

/* =========================================================
   6. DELETE STUDY TASK
========================================================= */

export const deleteStudyTask =
  async (req, res) => {
    try {
      const userId =
        getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "User not authenticated.",
        });
      }

      const { id } = req.params;

      const task =
        await StudyTask.findOneAndDelete({
          _id: id,
          userId: userId,
        });

      if (!task) {
        return res.status(404).json({
          success: false,
          message:
            "Study task not found.",
        });
      }

      return res.status(200).json({
        success: true,

        message:
          "Study task deleted successfully.",
      });
    } catch (error) {
      console.error(
        "DELETE STUDY TASK ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to delete study task.",
        error: error.message,
      });
    }
  };

/* =========================================================
   7. GET STUDY STATISTICS
========================================================= */

export const getStudyStats =
  async (req, res) => {
    try {
      const userId =
        getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "User not authenticated.",
        });
      }

      // Automatically complete expired Pending tasks first
      await markMissedTasks(
        userId
      );

      const tasks =
        await StudyTask.find({
          userId: userId,
        });

      /* -----------------------------------------------------
         TASK COUNTS
      ----------------------------------------------------- */

      const totalTasks =
        tasks.length;

      const completedTasks =
        tasks.filter(
          (task) =>
            task.status ===
            "Completed"
        ).length;

      const pendingTasks =
        tasks.filter(
          (task) =>
            task.status ===
            "Pending"
        ).length;

      const missedTasks =
        tasks.filter(
          (task) =>
            task.status ===
            "Missed"
        ).length;

      /* -----------------------------------------------------
         STUDY TIME
      ----------------------------------------------------- */

      const totalMinutes =
        tasks.reduce(
          (total, task) => {
            return (
              total +
              minutesBetween(
                task.startTime,
                task.endTime
              )
            );
          },
          0
        );

      const completedMinutes =
        tasks
          .filter(
            (task) =>
              task.status ===
              "Completed"
          )
          .reduce(
            (total, task) => {
              return (
                total +
                minutesBetween(
                  task.startTime,
                  task.endTime
                )
              );
            },
            0
          );

      /* -----------------------------------------------------
         COMPLETION %
      ----------------------------------------------------- */

      let completionPercentage = 0;

      if (totalTasks > 0) {
        completionPercentage =
          Math.round(
            (completedTasks /
              totalTasks) *
              100
          );
      }

      /* -----------------------------------------------------
         RESPONSE
      ----------------------------------------------------- */

      return res.status(200).json({
        success: true,

        stats: {
          totalTasks:

            totalTasks,

          completedTasks:

            completedTasks,

          pendingTasks:

            pendingTasks,

          missedTasks:

            missedTasks,

          completionPercentage:

            completionPercentage,

          totalStudyHours:

            Number(
              (
                totalMinutes /
                60
              ).toFixed(1)
            ),

          completedStudyHours:

            Number(
              (
                completedMinutes /
                60
              ).toFixed(1)
            ),
        },
      });
    } catch (error) {
      console.error(
        "GET STUDY STATS ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to calculate study statistics.",
        error: error.message,
      });
    }
  };

/* =========================================================
   8. AI STUDY PLAN USING GROQ
========================================================= */

export const generateAIStudyPlan =
  async (req, res) => {
    try {
      const userId =
        getUserId(req);

      if (!userId) {
        return res.status(401).json({
          success: false,
          message:
            "User not authenticated.",
        });
      }

      const {
        examDate,
        subjects = [],
        dailyHours = 3,
        difficultSubjects = [],
      } = req.body;

      /* -----------------------------------------------------
         VALIDATION
      ----------------------------------------------------- */

      if (!examDate) {
        return res.status(400).json({
          success: false,
          message:
            "Exam date is required.",
        });
      }

      if (
        !Array.isArray(
          subjects
        ) ||
        subjects.length === 0
      ) {
        return res.status(400).json({
          success: false,
          message:
            "At least one subject is required.",
        });
      }

      if (
        !process.env.GROQ_API_KEY
      ) {
        return res.status(500).json({
          success: false,
          message:
            "GROQ_API_KEY is missing in backend .env file.",
        });
      }

      /* -----------------------------------------------------
         AI PROMPT
      ----------------------------------------------------- */

      const prompt = `
You are an expert academic study planner.

Create a realistic study schedule
for a college student.

EXAM DATE:
${examDate}

SUBJECTS:
${subjects.join(", ")}

AVAILABLE STUDY HOURS PER DAY:
${dailyHours}

DIFFICULT / HIGH PRIORITY SUBJECTS:
${
  difficultSubjects.length > 0
    ? difficultSubjects.join(", ")
    : "None"
}

IMPORTANT RULES:

1. Create a study schedule from today
   until the exam date.

2. Do not schedule more than the
   available study hours per day.

3. Difficult subjects should receive
   more study time.

4. Use study sessions between
   60 and 90 minutes.

5. Give high priority to difficult
   subjects and subjects with exams
   approaching.

6. Use realistic study topics.

7. Do not create duplicate sessions
   for the same subject on the same
   time.

8. Return ONLY valid JSON.

9. The JSON must contain an array
   called "plan".

10. Each plan item MUST contain:

title
subject
topic
date
startTime
endTime
priority
notes

11. Date format:
YYYY-MM-DD

12. Time format:
HH:mm

13. Priority must be one of:

Low
Medium
High

Example:

{
  "plan": [
    {
      "title": "DBMS Normalization",
      "subject": "DBMS",
      "topic": "1NF 2NF 3NF",
      "date": "2026-10-06",
      "startTime": "09:00",
      "endTime": "10:30",
      "priority": "High",
      "notes": "Practice normalization problems"
    }
  ]
}
`;

      /* -----------------------------------------------------
         CALL GROQ API
      ----------------------------------------------------- */

      const response =
        await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",

            headers: {
              Authorization:
                `Bearer ${process.env.GROQ_API_KEY}`,

              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              model:
                process.env.GROQ_MODEL ||
                "llama-3.3-70b-versatile",

              temperature: 0.2,

              response_format: {
                type: "json_object",
              },

              messages: [
                {
                  role: "system",

                  content:
                    "You are an academic study planning AI. Always return valid JSON.",
                },

                {
                  role: "user",

                  content: prompt,
                },
              ],
            }),
          }
        );

      /* -----------------------------------------------------
         GROQ RESPONSE
      ----------------------------------------------------- */

      const data =
        await response.json();

      if (!response.ok) {
        console.error(
          "GROQ API ERROR:",
          data
        );

        return res.status(502).json({
          success: false,

          message:
            data?.error?.message ||
            "Groq AI service failed.",
        });
      }

      const rawContent =
        data?.choices?.[0]
          ?.message?.content;

      if (!rawContent) {
        return res.status(502).json({
          success: false,
          message:
            "AI returned an empty response.",
        });
      }

      /* -----------------------------------------------------
         PARSE JSON
      ----------------------------------------------------- */

      let parsedData;

      try {
        parsedData =
          JSON.parse(
            rawContent
          );
      } catch (error) {
        const cleanedContent =
          rawContent
            .replace(
              /```json/gi,
              ""
            )
            .replace(
              /```/g,
              ""
            )
            .trim();

        try {
          parsedData =
            JSON.parse(
              cleanedContent
            );
        } catch {
          console.error(
            "AI INVALID JSON:",
            rawContent
          );

          return res.status(502).json({
            success: false,
            message:
              "AI returned invalid study plan data.",
          });
        }
      }

      /* -----------------------------------------------------
         GET PLAN
      ----------------------------------------------------- */

      const plan =
        Array.isArray(
          parsedData.plan
        )
          ? parsedData.plan
          : [];

      /* -----------------------------------------------------
         VALIDATE / CLEAN PLAN
      ----------------------------------------------------- */

      const cleanPlan =
        plan
          .filter(
            (item) =>
              item &&
              item.title &&
              item.subject &&
              item.date &&
              item.startTime &&
              item.endTime
          )
          .map((item) => ({
            title:
              String(
                item.title
              ).trim(),

            subject:
              String(
                item.subject
              ).trim(),

            topic:
              item.topic
                ? String(
                    item.topic
                  ).trim()
                : "",

            date:
              String(
                item.date
              ).trim(),

            startTime:
              String(
                item.startTime
              ).trim(),

            endTime:
              String(
                item.endTime
              ).trim(),

            priority:
              [
                "Low",
                "Medium",
                "High",
              ].includes(
                item.priority
              )
                ? item.priority
                : "Medium",

            notes:
              item.notes
                ? String(
                    item.notes
                  ).trim()
                : "",
          }));

      return res.status(200).json({
        success: true,

        plan: cleanPlan,
      });
    } catch (error) {
      console.error(
        "GENERATE AI STUDY PLAN ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Failed to generate AI study plan.",
        error: error.message,
      });
    }
  };