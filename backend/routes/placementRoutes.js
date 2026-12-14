
import express from "express";
import multer from "multer";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

import Placement from "../models/Placement.js";
import { protect } from "../middleware/authMiddleware.js";
import { generateAIResponse } from "../services/groqService.js";

const router = express.Router();

/* ========================================
   FILE UPLOAD CONFIGURATION
======================================== */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const extension = file.originalname
      .toLowerCase()
      .slice(file.originalname.lastIndexOf("."));

    if ([".pdf", ".docx"].includes(extension)) {
      return cb(null, true);
    }

    cb(new Error("Only PDF and DOCX resumes are allowed."));
  },
});

/* ========================================
   HELPER FUNCTIONS
======================================== */

const getFirebaseUID = (req) =>
  req.user?.uid ||
  req.user?.firebaseUID ||
  req.user?.user_id;

function parseAIJSON(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("AI returned an empty response.");
  }

  const cleaned = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");

    if (start === -1 || end <= start) {
      throw new Error(
        "AI response does not contain valid JSON."
      );
    }

    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

function getResumeContext(resumeRecord) {
  const analysis = resumeRecord?.analysis || {};

  return {
    summary: analysis.summary || "",
    skills: Array.isArray(analysis.skills)
      ? analysis.skills
      : [],
    education: Array.isArray(analysis.education)
      ? analysis.education
      : [],
    projects: Array.isArray(analysis.projects)
      ? analysis.projects
      : [],
    experience: Array.isArray(analysis.experience)
      ? analysis.experience
      : [],
    certifications: Array.isArray(analysis.certifications)
      ? analysis.certifications
      : [],
    strengths: Array.isArray(analysis.strengths)
      ? analysis.strengths
      : [],
    missingSkills: Array.isArray(analysis.missingSkills)
      ? analysis.missingSkills
      : [],
  };
}

async function getLatestResume(firebaseUID) {
  return Placement.findOne({
    firebaseUID,
    type: "resume",
  }).sort({ createdAt: -1 });
}

async function requireResume(firebaseUID) {
  const resumeRecord = await getLatestResume(firebaseUID);

  if (
    !resumeRecord ||
    !resumeRecord.resumeText ||
    !resumeRecord.analysis
  ) {
    return null;
  }

  return resumeRecord;
}

/* ========================================
   GENERATE PERSONALIZED TEST QUESTIONS
======================================== */

async function createQuestions(
  type,
  topic,
  count,
  resumeRecord
) {
  const context = getResumeContext(resumeRecord);

  const resumeText = String(
    resumeRecord.resumeText || ""
  ).slice(0, 14000);

  let instructions = "";

  if (type === "technical") {
    instructions = `
Create technical questions based ONLY on technologies,
programming languages, frameworks, databases, tools, and
projects that are actually mentioned in the candidate's resume.

Use the listed projects to create practical questions about
implementation, design decisions, challenges, and functionality.

Do not assume the candidate knows technologies that are
not mentioned in the resume.

If the resume contains limited technical information,
generate questions only from the available information.
Do not invent skills or project details.
`;
  } else {
    instructions = `
Create a personalized aptitude and problem-solving test for
this candidate's placement preparation.

Use the candidate's education, experience, projects, and
overall resume profile to choose a reasonable difficulty level.

Do not use a mandatory predefined topic list.
Choose relevant reasoning, numerical problem-solving, or
verbal questions as appropriate for the candidate's level.

A resume does not prove aptitude ability. Do not claim that
the candidate is strong or weak in a particular aptitude
area unless there is evidence in the provided information.

Do not invent qualifications or experience.
`;
  }

  const prompt = `
You are AI StudyMate, a personalized placement preparation coach.

Generate exactly ${count} multiple-choice questions.

Test type: ${type}
Requested focus: ${String(topic || "").slice(0, 250)}

Candidate resume profile:
${JSON.stringify(context).slice(0, 8000)}

Extracted resume:
${resumeText}

Instructions:
${instructions}

Return ONLY one valid JSON object using this structure:
{
  "questions": [
    {
      "question": "Question text",
      "options": [
        "Option A",
        "Option B",
        "Option C",
        "Option D"
      ],
      "correctAnswer": 0,
      "explanation": "Explanation of the correct answer"
    }
  ]
}

Rules:
- Generate exactly ${count} questions.
- Each question must have exactly four options.
- correctAnswer must be an integer from 0 to 3.
- Every question must have one correct answer.
- Explanations must match the correct answer.
- Avoid duplicate questions.
- Do not return generic questions unrelated to the candidate's profile.
- Do not invent facts about the candidate.
- Return valid JSON only.
`;

  const response = await generateAIResponse([
    {
      role: "user",
      content: prompt,
    },
  ]);

  const parsed = parseAIJSON(response);

  if (
    !parsed ||
    !Array.isArray(parsed.questions) ||
    parsed.questions.length !== count
  ) {
    throw new Error(
      "AI did not return the requested number of questions."
    );
  }

  return parsed.questions.map((q) => {
    if (
      !q ||
      typeof q.question !== "string" ||
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      !q.options.every(
        (option) => typeof option === "string"
      ) ||
      !Number.isInteger(q.correctAnswer) ||
      q.correctAnswer < 0 ||
      q.correctAnswer > 3
    ) {
      throw new Error(
        "AI returned an invalid question format."
      );
    }

    return {
      question: q.question,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation:
        typeof q.explanation === "string"
          ? q.explanation
          : "",
    };
  });
}

/* ========================================
   HEALTH CHECK
======================================== */

router.get("/health", protect, (req, res) => {
  res.json({
    success: true,
    message: "Placement API is working.",
  });
});

/* ========================================
   UPLOAD AND ANALYZE RESUME
======================================== */

router.post(
  "/resume/analyze",
  protect,
  upload.single("resume"),
  async (req, res) => {
    try {
      const firebaseUID = getFirebaseUID(req);

      if (!firebaseUID) {
        return res.status(401).json({
          success: false,
          message: "User authentication information is missing.",
        });
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Please upload a PDF or DOCX resume.",
        });
      }

      const extension = req.file.originalname
        .toLowerCase()
        .slice(req.file.originalname.lastIndexOf("."));

      let resumeText = "";

      if (extension === ".pdf") {
        const parser = new PDFParse({
          data: new Uint8Array(req.file.buffer),
        });

        try {
          const result = await parser.getText();
          resumeText = result.text || "";
        } finally {
          await parser.destroy();
        }
      } else if (extension === ".docx") {
        const result = await mammoth.extractRawText({
          buffer: req.file.buffer,
        });

        resumeText = result.value || "";
      }

      if (resumeText.trim().length < 30) {
        return res.status(400).json({
          success: false,
          message:
            "Could not extract enough text from the resume. Please check the file. Scanned PDFs may require OCR.",
        });
      }

      resumeText = resumeText.slice(0, 18000);

      const prompt = `
You are an expert resume analyzer for student placements.

Analyze ONLY the information contained in this resume.

Return ONLY valid JSON with this structure:
{
  "summary": "Summary based on the resume",
  "skills": ["Skills explicitly present in the resume"],
  "education": ["Education details present in the resume"],
  "projects": ["Projects present in the resume"],
  "experience": ["Experience actually mentioned"],
  "certifications": ["Certifications actually mentioned"],
  "strengths": ["Evidence-based strengths"],
  "missingSkills": ["Suggested skills to learn for relevant roles"],
  "improvements": ["Specific resume improvements"],
  "roadmap": [
    {
      "week": "Suggested period",
      "goal": "Learning goal",
      "tasks": ["Suggested task"]
    }
  ]
}

IMPORTANT:
- Do not invent skills, degrees, projects, work experience,
  achievements, certifications, or scores.
- Only include existing skills that are actually supported
  by the resume.
- Keep suggested learning skills separate from existing skills.
- If a section is not present, return an empty array.
- Suggestions must be relevant to the candidate's actual profile.
- Do not assume a specific career goal unless the resume supports it.
- Return valid JSON only, with no Markdown.

Resume text:
${resumeText}
`;

      const aiResponse = await generateAIResponse([
        {
          role: "user",
          content: prompt,
        },
      ]);

      let analysis;

      try {
        analysis = parseAIJSON(aiResponse);
      } catch (error) {
        console.error(
          "Resume JSON parsing error:",
          error.message
        );
        console.error(
          "AI response preview:",
          aiResponse.slice(0, 1000)
        );

        return res.status(502).json({
          success: false,
          message:
            "AI returned an invalid analysis. Please try again.",
        });
      }

      if (
        !analysis ||
        typeof analysis !== "object" ||
        Array.isArray(analysis)
      ) {
        return res.status(502).json({
          success: false,
          message: "AI returned an invalid analysis object.",
        });
      }

      const arrayFields = [
        "skills",
        "education",
        "projects",
        "experience",
        "certifications",
        "strengths",
        "missingSkills",
        "improvements",
        "roadmap",
      ];

      for (const field of arrayFields) {
        if (!Array.isArray(analysis[field])) {
          analysis[field] = [];
        }
      }

      if (typeof analysis.summary !== "string") {
        analysis.summary = "";
      }

      const record = await Placement.create({
        firebaseUID,
        type: "resume",
        title: req.file.originalname,
        resumeText,
        analysis,
      });

      return res.status(201).json({
        success: true,
        message: "Resume analyzed successfully.",
        placement: record,
      });
    } catch (error) {
      console.error("Resume analysis error:", error);

      return res.status(500).json({
        success: false,
        message: "Resume analysis failed.",
        error: error.message,
      });
    }
  }
);

/* ========================================
   START PERSONALIZED APTITUDE / TECHNICAL TEST
======================================== */

router.post("/test/start", protect, async (req, res) => {
  try {
    const firebaseUID = getFirebaseUID(req);

    if (!firebaseUID) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const {
      type,
      topic = "",
      count = 10,
    } = req.body;

    if (!["aptitude", "technical"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Type must be aptitude or technical.",
      });
    }

    const resumeRecord = await requireResume(firebaseUID);

    if (!resumeRecord) {
      return res.status(400).json({
        success: false,
        message:
          "Please upload and analyze your resume before starting a test.",
      });
    }

    const safeCount = Math.min(
      20,
      Math.max(5, Number(count) || 10)
    );

    const questions = await createQuestions(
      type,
      topic,
      safeCount,
      resumeRecord
    );

    const record = await Placement.create({
      firebaseUID,
      type,
      title:
        type === "technical"
          ? "Personalized Technical Test"
          : "Personalized Aptitude Test",
      questions,
      totalQuestions: questions.length,
    });

    // Never send correct answers before submission.
    const publicQuestions = questions.map((q, index) => ({
      id: index,
      question: q.question,
      options: q.options,
    }));

    return res.status(201).json({
      success: true,
      testId: record._id,
      title: record.title,
      durationMinutes: questions.length * 2,
      questions: publicQuestions,
    });
  } catch (error) {
    console.error("Test generation error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not generate the personalized test.",
      error: error.message,
    });
  }
});

/* ========================================
   SUBMIT TEST AND CALCULATE SCORE
======================================== */

router.post("/test/:id/submit", protect, async (req, res) => {
  try {
    const firebaseUID = getFirebaseUID(req);
    const { answers } = req.body;

    if (!firebaseUID) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({
        success: false,
        message: "Answers must be an array.",
      });
    }

    const record = await Placement.findOne({
      _id: req.params.id,
      firebaseUID,
      type: { $in: ["aptitude", "technical"] },
    });

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Test not found.",
      });
    }

    if (record.completedAt) {
      return res.status(409).json({
        success: false,
        message: "This test has already been submitted.",
      });
    }

    if (answers.length !== record.questions.length) {
      return res.status(400).json({
        success: false,
        message: "Submit one answer for every question.",
      });
    }

    const normalizedAnswers = answers.map((answer) => {
      if (
        answer === null ||
        answer === undefined ||
        answer === ""
      ) {
        return null;
      }

      const value = Number(answer);

      return Number.isInteger(value) &&
        value >= 0 &&
        value <= 3
        ? value
        : null;
    });

    const invalidAnswer = answers.some(
      (answer, index) =>
        answer !== null &&
        answer !== undefined &&
        answer !== "" &&
        normalizedAnswers[index] === null
    );

    if (invalidAnswer) {
      return res.status(400).json({
        success: false,
        message:
          "Each answer must be an option index from 0 to 3.",
      });
    }

    let score = 0;

    const results = record.questions.map((question, index) => {
      const selectedAnswer = normalizedAnswers[index];

      const isCorrect =
        selectedAnswer !== null &&
        selectedAnswer === question.correctAnswer;

      if (isCorrect) {
        score++;
      }

      return {
        question: question.question,
        options: question.options,
        selectedAnswer,
        correctAnswer: question.correctAnswer,
        isCorrect,
        explanation: question.explanation || "",
      };
    });

    record.answers = normalizedAnswers;
    record.score = score;
    record.totalQuestions = record.questions.length;
    record.completedAt = new Date();

    await record.save();

    return res.json({
      success: true,
      score,
      totalQuestions: record.questions.length,
      percentage: Math.round(
        (score / record.questions.length) * 100
      ),
      results,
    });
  } catch (error) {
    console.error("Test submission error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not submit the test.",
    });
  }
});

/* ========================================
   GENERATE RESUME-BASED INTERVIEW QUESTION
======================================== */

router.post("/interview/question", protect, async (req, res) => {
  try {
    const firebaseUID = getFirebaseUID(req);
    const { mode = "hr" } = req.body;

    if (!firebaseUID) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!["hr", "technical", "project"].includes(mode)) {
      return res.status(400).json({
        success: false,
        message: "Mode must be hr, technical, or project.",
      });
    }

    const resumeRecord = await requireResume(firebaseUID);

    if (!resumeRecord) {
      return res.status(400).json({
        success: false,
        message:
          "Please upload and analyze your resume before starting an interview.",
      });
    }

    const context = getResumeContext(resumeRecord);

    const prompt = `
You are an encouraging placement interview coach.

Generate exactly ONE ${mode} interview question for this candidate.

Use the actual information in the resume below.

Rules:
- Technical mode: use technologies and skills actually listed.
- Project mode: refer only to a project actually listed.
- HR mode: personalize using actual education, experience,
  projects, or career details where available.
- Do not invent experience, achievements, or qualifications.
- Avoid generic questions when specific resume information
  can support a relevant question.
- If the resume lacks enough detail for a very specific question,
  ask a question grounded in the available information.
- Return only the question text, without numbering or Markdown.

Resume analysis:
${JSON.stringify(context).slice(0, 8000)}

Resume text:
${String(resumeRecord.resumeText || "").slice(0, 12000)}
`;

    const generatedQuestion = await generateAIResponse([
      {
        role: "user",
        content: prompt,
      },
    ]);

    if (!generatedQuestion.trim()) {
      throw new Error("AI returned an empty interview question.");
    }

    const record = await Placement.create({
      firebaseUID,
      type: "interview",
      title: `Personalized ${mode} interview`,
      questions: [
        {
          question: generatedQuestion.trim(),
          mode,
        },
      ],
    });

    return res.status(201).json({
      success: true,
      interviewId: record._id,
      mode,
      question: generatedQuestion.trim(),
    });
  } catch (error) {
    console.error("Interview question error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not generate an interview question.",
      error: error.message,
    });
  }
});

/* ========================================
   EVALUATE INTERVIEW ANSWER
======================================== */

router.post("/interview/:id/answer", protect, async (req, res) => {
  try {
    const firebaseUID = getFirebaseUID(req);
    const answer = String(req.body.answer || "").trim();

    if (!firebaseUID) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!answer || answer.length > 6000) {
      return res.status(400).json({
        success: false,
        message: "Provide an answer of up to 6000 characters.",
      });
    }

    const record = await Placement.findOne({
      _id: req.params.id,
      firebaseUID,
      type: "interview",
    });

    if (!record || !record.questions?.length) {
      return res.status(404).json({
        success: false,
        message: "Interview question not found.",
      });
    }

    if (record.completedAt) {
      return res.status(409).json({
        success: false,
        message:
          "This interview answer has already been evaluated.",
      });
    }

    const resumeRecord = await requireResume(firebaseUID);

    if (!resumeRecord) {
      return res.status(400).json({
        success: false,
        message:
          "Please upload and analyze your resume before evaluating your interview answer.",
      });
    }

    const context = getResumeContext(resumeRecord);
    const question = record.questions[0].question;

    const prompt = `
You are a constructive placement interview evaluator.

Evaluate the candidate's answer using:
1. The actual interview question.
2. The candidate's answer.
3. Relevant skills, projects, education, and experience
   explicitly present in the candidate's resume.

Interview question:
${question}

Candidate's answer:
${answer}

Candidate's resume profile:
${JSON.stringify(context).slice(0, 8000)}

Return ONLY valid JSON:
{
  "rating": 7,
  "strengths": ["Evidence-based strength"],
  "improvements": ["Specific improvement"],
  "suggestedAnswer": "Example of a stronger answer",
  "feedback": "Short constructive feedback"
}

Rules:
- rating must be an integer from 1 to 10.
- Evaluate relevance, clarity, correctness, and examples.
- Do not reward claims that conflict with the resume.
- Do not assume the candidate has experience not listed.
- Suggested answers must not invent personal achievements.
- If the resume does not contain relevant details,
  do not pretend that it does.
- Return valid JSON only, without Markdown.
`;

    const aiResponse = await generateAIResponse([
      {
        role: "user",
        content: prompt,
      },
    ]);

    let feedback;

    try {
      feedback = parseAIJSON(aiResponse);
    } catch (error) {
      console.error(
        "Interview feedback JSON error:",
        error.message
      );
      console.error(
        "AI response preview:",
        aiResponse.slice(0, 1000)
      );

      return res.status(502).json({
        success: false,
        message:
          "AI returned invalid interview feedback. Please try again.",
      });
    }

    const rating = Number(feedback.rating);

    if (
      !Number.isFinite(rating) ||
      rating < 1 ||
      rating > 10
    ) {
      return res.status(502).json({
        success: false,
        message: "AI returned an invalid interview rating.",
      });
    }

    feedback.rating = Math.round(rating);

    if (!Array.isArray(feedback.strengths)) {
      feedback.strengths = [];
    }

    if (!Array.isArray(feedback.improvements)) {
      feedback.improvements = [];
    }

    if (typeof feedback.suggestedAnswer !== "string") {
      feedback.suggestedAnswer = "";
    }

    if (typeof feedback.feedback !== "string") {
      feedback.feedback = "";
    }

    record.answers = [answer];
    record.feedback = feedback;
    record.score = feedback.rating;
    record.totalQuestions = 1;
    record.completedAt = new Date();

    await record.save();

    return res.json({
      success: true,
      question,
      feedback,
    });
  } catch (error) {
    console.error("Interview evaluation error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not evaluate your interview answer.",
      error: error.message,
    });
  }
});

/* ========================================
   PLACEMENT DASHBOARD STATS
======================================== */

router.get("/stats", protect, async (req, res) => {
  try {
    const firebaseUID = getFirebaseUID(req);

    if (!firebaseUID) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const records = await Placement.find({ firebaseUID })
      .select("type questions answers score totalQuestions completedAt")
      .lean();

    const resumes = records.filter(
      (item) => item.type === "resume"
    );

    const tests = records.filter(
      (item) =>
        item.type === "aptitude" ||
        item.type === "technical"
    );

    const completedTests = tests.filter(
      (item) => item.completedAt
    );

    const interviews = records.filter(
      (item) => item.type === "interview"
    );

    const completedInterviews = interviews.filter(
      (item) => item.completedAt
    );

    const questionsGenerated = tests.reduce(
      (sum, item) => sum + (item.questions?.length || 0),
      0
    );

    const questionsAttempted = completedTests.reduce(
      (sum, item) =>
        sum +
        (item.answers || []).filter(
          (answer) => answer !== null && answer !== undefined
        ).length,
      0
    );

    const correctAnswers = completedTests.reduce(
      (sum, item) => sum + (Number(item.score) || 0),
      0
    );

    const wrongAnswers = Math.max(
      0,
      questionsAttempted - correctAnswers
    );

    const accuracy = questionsAttempted
      ? Math.round(
          (correctAnswers / questionsAttempted) * 100
        )
      : 0;

    const overallProgress = tests.length
      ? Math.round(
          (completedTests.length / tests.length) * 100
        )
      : 0;

    return res.json({
      success: true,
      stats: {
        resumesAnalyzed: resumes.length,
        testsStarted: tests.length,
        testsCompleted: completedTests.length,
        interviewsCompleted: completedInterviews.length,
        questionsGenerated,
        questionsAttempted,
        correctAnswers,
        wrongAnswers,
        accuracy,
        overallProgress,
      },
    });
  } catch (error) {
    console.error("Placement stats error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load placement statistics.",
    });
  }
});

/* ========================================
   PLACEMENT HISTORY
======================================== */

router.get("/history", protect, async (req, res) => {
  try {
    const firebaseUID = getFirebaseUID(req);

    if (!firebaseUID) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const history = await Placement.find({
      firebaseUID,
    })
      .select("-resumeText -questions.correctAnswer")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.json({
      success: true,
      history,
    });
  } catch (error) {
    console.error("Placement history error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not load placement history.",
    });
  }
});

/* ========================================
   MULTER ERROR HANDLING
======================================== */

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({
      success: false,
      message:
        error.code === "LIMIT_FILE_SIZE"
          ? "Resume file must be 5 MB or smaller."
          : error.message,
    });
  }

  if (
    error.message === "Only PDF and DOCX resumes are allowed."
  ) {
    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }

  next(error);
});

export default router;
