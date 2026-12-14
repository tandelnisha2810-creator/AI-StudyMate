import nodemailer from "nodemailer";

// ============================================================
// EMAIL TRANSPORTER
// ============================================================

const transporter =
  nodemailer.createTransport({

    host:
      process.env.EMAIL_HOST,

    port:
      Number(
        process.env.EMAIL_PORT || 587
      ),

    secure:
      process.env.EMAIL_SECURE ===
      "true",

    auth: {

      user:
        process.env.EMAIL_USER,

      pass:
        process.env.EMAIL_PASS,

    },
  });

// ============================================================
// VERIFY EMAIL
// ============================================================

export const verifyEmailTransporter =
  async () => {

    try {

      await transporter.verify();

      console.log(
        "Email transporter is ready."
      );

      return true;

    } catch (error) {

      console.error(
        "Email transporter error:",
        error.message
      );

      return false;
    }
  };

// ============================================================
// SEND STUDY REMINDER EMAIL
// ============================================================

export const sendStudyReminderEmail =
  async ({
    to,
    task,
  }) => {

    const mailOptions = {

      from:
        process.env.EMAIL_FROM ||
        process.env.EMAIL_USER,

      to: to,

      subject:
        `📚 Study Reminder: ${task.title}`,

      html: `

        <div
          style="
            font-family: Arial, sans-serif;
            max-width: 650px;
            margin: auto;
            padding: 25px;
            background: #f8fafc;
            border-radius: 16px;
          "
        >

          <div
            style="
              background: linear-gradient(
                135deg,
                #4f46e5,
                #7c3aed
              );
              padding: 25px;
              border-radius: 14px;
              color: white;
            "
          >

            <h1 style="margin: 0;">
              📚 AI StudyMate
            </h1>

            <p>
              Study Session Reminder
            </p>

          </div>

          <div
            style="
              background: white;
              margin-top: 20px;
              padding: 25px;
              border-radius: 14px;
            "
          >

            <h2>
              ${escapeHtml(task.title)}
            </h2>

            <p>
              <strong>Subject:</strong>
              ${escapeHtml(
                task.subject || "N/A"
              )}
            </p>

            <p>
              <strong>Date:</strong>
              ${escapeHtml(task.date)}
            </p>

            <p>
              <strong>Time:</strong>
              ${escapeHtml(task.startTime)}
              -
              ${escapeHtml(task.endTime)}
            </p>

            <p>
              <strong>Priority:</strong>
              ${escapeHtml(task.priority)}
            </p>

            ${
              task.notes
                ? `
                  <p>
                    <strong>Notes:</strong>
                    ${escapeHtml(
                      task.notes
                    )}
                  </p>
                `
                : ""
            }

            <div
              style="
                margin-top: 20px;
                padding: 15px;
                background: #eef2ff;
                border-radius: 10px;
                color: #3730a3;
              "
            >

              ⏰ Your study session is
              starting now.

              <br />

              Stay focused and
              complete your goal!

            </div>

          </div>

        </div>

      `,
    };

    const result =
      await transporter.sendMail(
        mailOptions
      );

    console.log(
      `Study reminder email sent to ${to}`
    );

    return result;
  };

// ============================================================
// ESCAPE HTML
// ============================================================

function escapeHtml(
  value = ""
) {

  return String(value)
    .replaceAll(
      "&",
      "&amp;"
    )
    .replaceAll(
      "<",
      "&lt;"
    )
    .replaceAll(
      ">",
      "&gt;"
    )
    .replaceAll(
      '"',
      "&quot;"
    )
    .replaceAll(
      "'",
      "&#039;"
    );
}