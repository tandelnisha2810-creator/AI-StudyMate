import { useEffect, useMemo, useState } from "react";
import { auth } from "../../config/firebase";
import { motion, AnimatePresence } from "framer-motion";
import {
  BriefcaseBusiness,
  Target,
  Brain,
  Code2,
  FileText,
  UserRound,
  Trophy,
  Clock,
  CheckCircle2,
  ArrowRight,
  Play,
  Upload,
  Sparkles,
  TrendingUp,
  AlertCircle,
  ChevronRight,
  Search,
  BookOpen,
  Users,
  Award,
  BarChart3,
  X,
  RotateCcw,
} from "lucide-react";

/* =====================================================
   PLACEMENT API HELPERS
===================================================== */

const PLACEMENT_API = `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/placement`;

async function placementRequest(path, options = {}) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error("Please login first to use Placement Preparation.");
  }

  const token = await currentUser.getIdToken();
  const headers = {
    Authorization: `Bearer ${token}`,
    ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
    ...options.headers,
  };

  const response = await fetch(`${PLACEMENT_API}${path}`, {
    ...options,
    headers,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.success === false) {
    throw new Error(result.message || `Request failed (${response.status}).`);
  }
  return result;
}

// Normalize skills returned by different AI response formats.
function getResumeSkills(analysis) {
  if (!analysis || typeof analysis !== "object") return [];
  const candidates = [
    analysis.skills,
    analysis.technicalSkills,
    analysis.technologySkills,
    analysis.extractedSkills,
    analysis.data?.skills,
  ];
  const values = candidates.find((value) => Array.isArray(value)) || [];
  return [...new Set(values.map((item) => {
    if (typeof item === "string") return item.trim();
    return String(item?.name || item?.skill || item?.technology || item?.title || "").trim();
  }).filter(Boolean))];
}

function getResumeContext(analysis) {
  if (!analysis || typeof analysis !== "object") return "";
  return JSON.stringify({
    summary: analysis.summary || analysis.profileSummary || "",
    skills: getResumeSkills(analysis),
    education: analysis.education || [],
    experience: analysis.experience || analysis.workExperience || [],
    projects: analysis.projects || [],
    targetRole: analysis.targetRole || analysis.recommendedRole || "",
  });
}

/* =====================================================
   SAMPLE DATA
===================================================== */

// Aptitude topics are generic placement-preparation categories.
// They are intentionally independent of resume analysis.
const buildAptitudeTopics = () => [
  {
    title: "Quantitative Aptitude",
    description: "Practice percentages, ratios, averages, profit and loss, time and work, and speed and distance.",
    questions: 0,
    completed: 0,
    icon: Target,
    topic: "Generate general placement quantitative aptitude questions covering percentages, ratio and proportion, averages, profit and loss, simple and compound interest, time and work, pipes and cisterns, speed time and distance. Provide four options, one correct answer, and a clear explanation. Do not use resume information.",
  },
  {
    title: "Logical Reasoning",
    description: "Improve number series, coding-decoding, blood relations, directions, puzzles, and syllogisms.",
    questions: 0,
    completed: 0,
    icon: Brain,
    topic: "Generate general placement logical reasoning MCQs covering number and letter series, coding-decoding, blood relations, direction sense, seating arrangements, syllogisms, analogies, and logical puzzles. Provide four options, one correct answer, and a clear explanation. Do not use resume information.",
  },
  {
    title: "English & Verbal Ability",
    description: "Build grammar, vocabulary, synonyms, antonyms, sentence correction, and reading comprehension skills.",
    questions: 0,
    completed: 0,
    icon: BookOpen,
    topic: "Generate general placement English and verbal ability MCQs covering grammar, vocabulary, synonyms, antonyms, sentence correction, fill in the blanks, para jumbles, and reading comprehension. Provide four options, one correct answer, and a clear explanation. Do not use resume information.",
  },
  {
    title: "Data Interpretation",
    description: "Solve placement questions based on tables, charts, graphs, percentages, and numerical data.",
    questions: 0,
    completed: 0,
    icon: BarChart3,
    topic: "Generate general placement data interpretation questions using tables, bar charts, pie charts, line graphs, and numerical data. Include all necessary data in the question, four options, one correct answer, and a clear explanation. Do not use resume information.",
  },
  {
    title: "General Aptitude",
    description: "Practice mixed placement questions from maths, reasoning, and verbal ability.",
    questions: 0,
    completed: 0,
    icon: Sparkles,
    topic: "Generate a balanced mixed placement aptitude test covering quantitative aptitude, logical reasoning, English verbal ability, and data interpretation. Provide four options, one correct answer, and a clear explanation for each question. Do not use resume information.",
  },
];

const buildTechnicalTopics = (analysis) => {
  const skills = getResumeSkills(analysis);
  return skills.map((skill) => ({
    title: skill,
    description: `AI-generated interview and practice questions for ${skill}, based on the uploaded resume and the candidate's experience with this skill.`,
    questions: 0,
    completed: 0,
    icon: Code2,
    topic: skill,
  }));
};

const interviewTypes = [
  {
    title: "HR Interview",
    description: "Common HR questions tailored to your resume, projects, education, and career goals.",
    icon: Users,
    color: "purple",
    mode: "hr",
  },
  {
    title: "Behavioral Interview",
    description: "Questions about teamwork, leadership, challenges, and problem-solving based on your background.",
    icon: UserRound,
    color: "blue",
    mode: "behavioral",
  },
  {
    title: "AI Mock Interview Questions",
    description: "A mixed list of likely interview questions based on your resume and experience.",
    icon: Sparkles,
    color: "violet",
    mode: "mock",
  },
];

/* =====================================================
   MAIN COMPONENT
===================================================== */

function Placement() {
  const [activeTab, setActiveTab] =
    useState("overview");

  const [search, setSearch] =
    useState("");

  const [showResumeModal, setShowResumeModal] =
    useState(false);

  const [showTestModal, setShowTestModal] =
    useState(false);

  const [selectedTest, setSelectedTest] =
    useState(null);

  // Selected saved activity from Overview; lets the student reopen past work.
  const [selectedHistoryItem, setSelectedHistoryItem] = useState(null);

  const [resumeName, setResumeName] =
    useState("");

  const [resumeUploaded, setResumeUploaded] =
    useState(false);

  const [resumeFile, setResumeFile] = useState(null);
  const [resumeAnalysis, setResumeAnalysis] = useState(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [testLoading, setTestLoading] = useState(false);
  const [placementHistory, setPlacementHistory] = useState([]);

  const aptitudeTopics = useMemo(() => buildAptitudeTopics(), []);
  const technicalTopics = useMemo(() => buildTechnicalTopics(resumeAnalysis), [resumeAnalysis]);

  useEffect(() => {
    let active = true;
    placementRequest("/history")
      .then((result) => {
        if (!active) return;
        const data = result.data || result;
        setPlacementHistory(Array.isArray(data.history) ? data.history : Array.isArray(data) ? data : []);
      })
      .catch(() => { if (active) setPlacementHistory([]); });
    return () => { active = false; };
  }, []);

  /* =====================================================
     LIVE STATS — derived only from backend history
  ===================================================== */

  const completedTestRecords = placementHistory.filter((item) =>
    String(item.type || item.mode || "").toLowerCase().includes("test") ||
    item.score != null || item.percentage != null
  );
  const completedInterviewRecords = placementHistory.filter((item) =>
    String(item.type || item.mode || "").toLowerCase().includes("interview")
  );
  const totalQuestions = placementHistory.reduce((sum, item) => sum + Number(item.totalQuestions || item.total || 0), 0);
  const completedQuestions = totalQuestions;
  const scores = placementHistory.map((item) => {
    if (item.percentage != null) return Number(item.percentage);
    if (item.score != null && Number(item.totalQuestions || item.total) > 0) return Number(item.score) / Number(item.totalQuestions || item.total) * 100;
    return null;
  }).filter((value) => value != null && Number.isFinite(value));
  const averageAccuracy = scores.length ? Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length) : 0;
  const overallProgress = averageAccuracy;

  /* =====================================================
     SEARCH
  ===================================================== */

  const filteredTechnicalTopics =
    useMemo(() => {
      return technicalTopics.filter(
        (topic) =>
          topic.title
            .toLowerCase()
            .includes(
              search.toLowerCase()
            )
      );
    }, [search, technicalTopics]);

  /* =====================================================
     RESUME UPLOAD
  ===================================================== */

  const handleResumeUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const allowedExtensions = [".pdf", ".doc", ".docx"];
    const lowerName = file.name.toLowerCase();
    if (!allowedExtensions.some((extension) => lowerName.endsWith(extension))) {
      setApiError("Please select a PDF, DOC, or DOCX resume.");
      event.target.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setApiError("Resume size must be 5 MB or less.");
      event.target.value = "";
      return;
    }

    setApiError("");
    setResumeFile(file);
    setResumeName(file.name);
    setResumeUploaded(false);
    setResumeAnalysis(null);
  };

  const analyzeResume = async () => {
    if (!resumeFile) {
      setApiError("Please choose your resume file first.");
      return;
    }
    setResumeLoading(true);
    setApiError("");
    try {
      const formData = new FormData();
      formData.append("resume", resumeFile);
      const result = await placementRequest("/resume/analyze", {
        method: "POST",
        body: formData,
      });
      setResumeAnalysis(result.analysis || result.data?.analysis || result.placement?.analysis || result.data || result);
      setResumeUploaded(true);
    } catch (error) {
      setApiError(error.message || "Resume analysis failed. Please try again.");
    } finally {
      setResumeLoading(false);
    }
  };

  /* =====================================================
     OPEN TEST
  ===================================================== */

  const startTest = async (test) => {
    // Aptitude practice and mock tests must work without a resume.
    // Resume context is only available to resume-related interview/technical flows.
    const title = (test.title || "").toLowerCase();
    const isAptitude = title.includes("aptitude") ||
      title.includes("quantitative") ||
      title.includes("logical reasoning") ||
      title.includes("english") ||
      title.includes("verbal") ||
      title.includes("data interpretation") ||
      title.includes("general aptitude") ||
      title.includes("placement mock");
    const resumeSkills = isAptitude ? [] : getResumeSkills(resumeAnalysis);
    const resumeContext = isAptitude ? "" : getResumeContext(resumeAnalysis);
    setSelectedTest({ ...test, loading: true, questionsList: [], answers: {} });
    setShowTestModal(true);
    setApiError("");
    setTestLoading(true);
    try {
      const isInterview = title.includes("interview");
      if (isInterview) {
        const mode = title.includes("hr") ? "hr" : title.includes("behavioral") ? "project" : "technical";
        const result = await placementRequest("/interview/question", {
          method: "POST",
          body: JSON.stringify({ mode, resumeSkills, resumeContext, resumeAnalysis }),
        });
        const data = result.data || result;
        const questionText = data.question || data.interviewQuestion || data.prompt;
        setSelectedTest({
          ...test,
          kind: "interview",
          mode,
          interviewId: data.placementId || data.id || data._id || data.placement?._id,
          interviewQuestion: questionText,
          questionsList: questionText ? [{ question: questionText, options: [] }] : [],
          answers: {},
          loading: false,
        });
      } else {
        const type = isAptitude ? "aptitude" : "technical";
        const topic = test.topic || (type === "aptitude"
          ? "Generate general placement aptitude MCQs covering quantitative aptitude, logical reasoning, English verbal ability, and data interpretation. Provide four options, one correct answer, and explanations. Do not use resume information."
          : `Generate technical placement questions for common programming and computer science topics. If resume information is available, it may be used as optional context, but it is not required. Relevant skills: ${resumeSkills.join(", ") || "general computer science and programming"}.`);
        const count = Math.min(Math.max(Number(test.questions) || 10, 1), 30);
        const result = await placementRequest("/test/start", {
          method: "POST",
          body: JSON.stringify({ type, topic, count, resumeSkills, resumeContext, resumeAnalysis }),
        });
        const data = result.data || result;
        const questions = data.questions || data.test?.questions || [];
        setSelectedTest({
          ...test,
          kind: "quiz",
          testId: data.testId || data.placementId || data.id || data._id || data.test?._id,
          questionsList: questions,
          answers: {},
          loading: false,
        });
      }
    } catch (error) {
      setSelectedTest({ ...test, loading: false, error: error.message || "Could not start this activity." });
    } finally {
      setTestLoading(false);
    }
  };

  const reattemptHistoryItem = (item) => {
    const title = String(item.title || item.topic || item.category || item.type || item.mode || "").toLowerCase();
    const type = String(item.type || item.mode || "").toLowerCase();
    let testConfig;

    if (title.includes("hr") || type === "hr") {
      testConfig = { title: "HR Interview", questions: 10 };
    } else if (title.includes("behavior") || title.includes("project interview") || type === "project") {
      testConfig = { title: "Behavioral Interview", questions: 10 };
    } else if (title.includes("interview") || type.includes("interview")) {
      testConfig = { title: "AI Mock Interview", questions: 10 };
    } else if (title.includes("technical") || type.includes("technical")) {
      testConfig = { title: "Technical Practice", questions: 10, topic: "Generate general computer science and programming placement questions with four options, correct answers, and explanations. Do not require resume information." };
    } else {
      testConfig = {
        title: "Personalized Aptitude Test",
        questions: 10,
        topic: "Generate general placement aptitude MCQs covering quantitative aptitude, logical reasoning, English verbal ability, and data interpretation. Provide four options, one correct answer, and clear explanations. Do not use resume information.",
      };
    }

    setSelectedHistoryItem(null);
    startTest(testConfig);
  };

  const refreshPlacementHistory = async () => {
    try {
      const response = await placementRequest("/history");
      const data = response.data || response;
      setPlacementHistory(Array.isArray(data.history) ? data.history : Array.isArray(data) ? data : []);
    } catch (error) {
      console.warn("Could not refresh placement history:", error.message);
    }
  };

  const submitPlacementTest = async (testId, answers) => {
    // Backend expects one numeric option index (0-3) for each question.
    const orderedAnswers = Object.entries(answers)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([, answer]) => Number(answer));
    if (orderedAnswers.some((answer) => !Number.isInteger(answer) || answer < 0 || answer > 3)) {
      throw new Error("Please select one of the four options for each question before submitting.");
    }
    const response = await placementRequest(`/test/${testId}/submit`, {
      method: "POST",
      body: JSON.stringify({ answers: orderedAnswers }),
    });
    await refreshPlacementHistory();
    return response.data || response;
  };

  const submitInterviewAnswer = async (test, answer) => {
    if (!test.interviewId) throw new Error("Interview session ID missing. Please start the interview again.");
    const response = await placementRequest(`/interview/${test.interviewId}/answer`, {
      method: "POST",
      body: JSON.stringify({ answer }),
    });
    await refreshPlacementHistory();
    return response.data || response;
  };

  /* =====================================================
     TABS
  ===================================================== */

  const tabs = [
    {
      id: "overview",
      label: "Overview",
      icon: BarChart3,
    },

    {
      id: "aptitude",
      label: "Aptitude",
      icon: Target,
    },

    {
      id: "technical",
      label: "Technical",
      icon: Code2,
    },

    {
      id: "interview",
      label: "Interview",
      icon: Users,
    },

    {
      id: "resume",
      label: "Resume",
      icon: FileText,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">

      {/* =================================================
          HEADER
      ================================================= */}

      <motion.div
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end"
      >

        <div>

          <div className="flex items-center gap-2">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-md">

              <BriefcaseBusiness
                size={19}
              />

            </div>

            <p className="text-xs font-bold tracking-wider text-indigo-600">
              CAREER & PLACEMENT
            </p>

          </div>

          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Placement Preparation
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-base">
            Prepare for aptitude tests, technical interviews,
            HR rounds, and resume improvement with AI-powered
            practice. Aptitude practice does not require a resume.
          </p>

        </div>

        {/* Resume Button */}

        <button
          onClick={() =>
            setShowResumeModal(true)
          }
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-200 transition hover:-translate-y-0.5 hover:shadow-xl"
        >

          <Upload size={17} />

          Upload Resume

        </button>

      </motion.div>

      {/* =================================================
          PROGRESS CARD
      ================================================= */}

      <motion.div
        initial={{
          opacity: 0,
          y: 15,
        }}
        animate={{
          opacity: 1,
          y: 0,
        }}
        transition={{
          delay: 0.1,
        }}
        className="mt-7 overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-purple-600 p-6 text-white shadow-xl shadow-indigo-100"
      >

        <div className="grid gap-6 lg:grid-cols-3">

          {/* Progress */}

          <div className="lg:col-span-2">

            <div className="flex items-start justify-between">

              <div>

                <p className="text-sm font-medium text-indigo-100">
                  Overall Placement Progress
                </p>

                <h2 className="mt-1 text-3xl font-black">
                  {overallProgress}%
                </h2>

              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">

                <TrendingUp
                  size={22}
                />

              </div>

            </div>

            <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-white/20">

              <motion.div
                initial={{
                  width: 0,
                }}
                animate={{
                  width: `${overallProgress}%`,
                }}
                transition={{
                  duration: 1,
                }}
                className="h-full rounded-full bg-white"
              />

            </div>

            <p className="mt-3 text-xs text-indigo-100">
              {completedQuestions} questions recorded across completed practice sessions. Accuracy and progress update from saved results.
            </p>

          </div>

          {/* Stats */}

          <div className="grid grid-cols-3 gap-3">

            <PlacementStat
              value={`${averageAccuracy}%`}
              label="Accuracy"
            />

            <PlacementStat
              value={String(completedTestRecords.length)}
              label="Mock Tests"
            />

            <PlacementStat
              value={String(completedInterviewRecords.length)}
              label="Interviews"
            />

          </div>

        </div>

      </motion.div>

      {/* =================================================
          NAVIGATION
      ================================================= */}

      <div className="mt-7 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">

        <div className="flex min-w-max gap-1">

          {tabs.map(
            (tab) => {

              const Icon =
                tab.icon;

              const active =
                activeTab ===
                tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() =>
                    setActiveTab(
                      tab.id
                    )
                  }
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-md shadow-indigo-100"
                      : "text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"
                  }`}
                >

                  <Icon size={15} />

                  {tab.label}

                </button>
              );
            }
          )}

        </div>

      </div>

      {/* =================================================
          TAB CONTENT
      ================================================= */}

      <AnimatePresence mode="wait">

        {activeTab ===
          "overview" && (

          <motion.div
            key="overview"
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              y: -10,
            }}
            className="mt-7 space-y-6"
          >

            <OverviewSection
              onStartTest={startTest}
              onTabChange={
                setActiveTab
              }
              resumeUploaded={
                resumeUploaded
              }
              resumeName={
                resumeName
              }
              apiError={apiError}
              resumeAnalysis={resumeAnalysis}
              placementHistory={placementHistory}
              onActivityClick={setSelectedHistoryItem}
            />

          </motion.div>
        )}

        {activeTab ===
          "aptitude" && (

          <motion.div
            key="aptitude"
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              y: -10,
            }}
            className="mt-7"
          >

            <AptitudeSection
              onStartTest={startTest}
              topics={aptitudeTopics}
            />

          </motion.div>
        )}

        {activeTab ===
          "technical" && (

          <motion.div
            key="technical"
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              y: -10,
            }}
            className="mt-7"
          >

            <TechnicalSection
              search={search}
              setSearch={setSearch}
              topics={filteredTechnicalTopics}
              onStartTest={startTest}
            />

          </motion.div>
        )}

        {activeTab ===
          "interview" && (

          <motion.div
            key="interview"
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              y: -10,
            }}
            className="mt-7"
          >

            <InterviewSection
              resumeAnalysis={resumeAnalysis}
            />

          </motion.div>
        )}

        {activeTab ===
          "resume" && (

          <motion.div
            key="resume"
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            exit={{
              opacity: 0,
              y: -10,
            }}
            className="mt-7"
          >

            <ResumeSection
              uploaded={
                resumeUploaded
              }
              resumeName={
                resumeName
              }
              onUpload={() =>
                setShowResumeModal(
                  true
                )
              }
              resumeAnalysis={resumeAnalysis}
              apiError={apiError}
              onAnalyzeResume={analyzeResume}
              resumeLoading={resumeLoading}
            />

          </motion.div>
        )}

      </AnimatePresence>

      {/* =================================================
          RESUME MODAL
      ================================================= */}

      <AnimatePresence>

        {showResumeModal && (

          <ResumeModal
            onClose={() =>
              setShowResumeModal(
                false
              )
            }
            onUpload={
              handleResumeUpload
            }
            onAnalyze={analyzeResume}
            loading={resumeLoading}
            apiError={apiError}
            uploaded={
              resumeUploaded
            }
            resumeName={
              resumeName
            }
          />

        )}

      </AnimatePresence>

      {/* =================================================
          TEST MODAL
      ================================================= */}

      <AnimatePresence>

        {showTestModal && (

          <TestModal
            test={selectedTest}
            onClose={() =>
              setShowTestModal(
                false
              )
            }
            onSubmitTest={submitPlacementTest}
            onSubmitInterview={submitInterviewAnswer}
            onAnotherTest={startTest}
          />

        )}

      </AnimatePresence>

      <AnimatePresence>
        {selectedHistoryItem && (
          <HistoryDetailModal
            item={selectedHistoryItem}
            onClose={() => setSelectedHistoryItem(null)}
            onReattempt={reattemptHistoryItem}
          />
        )}
      </AnimatePresence>

    </div>
  );
}


function HistoryDetailModal({ item, onClose, onReattempt }) {
  const title = item.title || item.topic || item.category || item.type || item.mode || "Placement activity";
  const dateValue = item.createdAt || item.completedAt || item.updatedAt;
  const score = item.percentage != null
    ? `${Math.round(Number(item.percentage))}%`
    : item.score != null
      ? `${item.score}${item.totalQuestions || item.total ? ` / ${item.totalQuestions || item.total}` : ""}`
      : "Saved activity";
  const possibleQuestionKeys = ["questions", "questionList", "questionsList", "answersReview", "review", "responses", "results", "details", "activityDetails"];
  const details = possibleQuestionKeys
    .map((key) => ({ key, value: item[key] }))
    .filter(({ value }) => value != null && !(Array.isArray(value) && value.length === 0));

  const prettyLabel = (key) => key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
  const renderValue = (value) => {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
    if (Array.isArray(value)) {
      return <div className="mt-2 space-y-3">{value.map((entry, index) => (
        <div key={entry?._id || entry?.id || index} className="rounded-xl border border-slate-200 bg-white p-3">
          <p className="text-sm font-semibold text-slate-800">{entry?.question || entry?.prompt || entry?.title || `Item ${index + 1}`}</p>
          {entry?.options && <ul className="mt-2 space-y-1">{entry.options.map((option, optionIndex) => <li key={optionIndex} className="text-sm text-slate-600">{String.fromCharCode(65 + optionIndex)}. {typeof option === "object" ? option.text || option.label || JSON.stringify(option) : option}</li>)}</ul>}
          {entry?.selectedAnswer != null && <p className="mt-2 text-sm text-slate-600"><strong>Your answer:</strong> {String(entry.selectedAnswer)}</p>}
          {entry?.correctAnswer != null && <p className="mt-1 text-sm text-emerald-700"><strong>Correct answer:</strong> {String(entry.correctAnswer)}</p>}
          {(entry?.explanation || entry?.solution) && <p className="mt-1 text-sm text-slate-600"><strong>Explanation:</strong> {String(entry.explanation || entry.solution)}</p>}
          {!entry?.question && !entry?.prompt && !entry?.title && <pre className="mt-2 whitespace-pre-wrap break-words text-xs text-slate-600">{JSON.stringify(entry, null, 2)}</pre>}
        </div>
      ))}</div>;
    }
    return <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-xs text-slate-700">{JSON.stringify(value, null, 2)}</pre>;
  };

  return (
    <motion.div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-3 sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <motion.div role="dialog" aria-modal="true" aria-label="Saved activity details" className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" initial={{ y: 18, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 12, scale: 0.98 }}>
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
          <div><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Saved activity</p><h2 className="mt-1 text-lg font-black text-slate-900">{title}</h2><p className="mt-1 text-xs text-slate-500">{String(item.type || item.mode || "Activity")}{dateValue && !Number.isNaN(new Date(dateValue).getTime()) ? ` • ${new Date(dateValue).toLocaleString()}` : ""}</p></div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Close activity details"><X size={18} /></button>
        </div>
        <div className="overflow-y-auto p-5">
          <div className="mb-4 rounded-xl bg-indigo-50 p-4"><p className="text-xs font-semibold text-indigo-700">Score / Result</p><p className="mt-1 text-2xl font-black text-indigo-900">{score}</p>{item.correctCount != null && <p className="mt-1 text-sm text-slate-600">Correct: {item.correctCount}{item.wrongCount != null ? ` • Wrong: ${item.wrongCount}` : ""}</p>}</div>
          {details.length ? details.map(({ key, value }) => <section key={key} className="mb-4"><h3 className="text-sm font-bold text-slate-900">{prettyLabel(key)}</h3>{renderValue(value)}</section>) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              This history record contains the activity summary only, not the original questions or answers. To reopen the complete test/interview, the backend history API must save and return the question list, submitted answers, solutions, and interview transcript for this activity.
            </div>
          )}
          <details className="mt-4 rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700">View saved record data</summary><pre className="mt-3 whitespace-pre-wrap break-words text-xs text-slate-600">{JSON.stringify(item, null, 2)}</pre></details>
        </div>
        <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 p-4">
          <button type="button" onClick={() => onReattempt?.(item)} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:from-indigo-700 hover:to-purple-700">
            <RotateCcw size={15} /> Reattempt
          </button>
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* =====================================================
   PLACEMENT STAT
===================================================== */

function PlacementStat({
  value,
  label,
}) {
  return (
    <div className="rounded-2xl bg-white/10 p-4 text-center backdrop-blur-sm">

      <p className="text-xl font-black">
        {value}
      </p>

      <p className="mt-1 text-[10px] text-indigo-100">
        {label}
      </p>

    </div>
  );
}

/* =====================================================
   OVERVIEW
===================================================== */

function OverviewSection({
  onStartTest,
  onTabChange,
  resumeUploaded,
  resumeName,
  apiError,
  resumeAnalysis,
  placementHistory = [],
  onActivityClick = () => {},
}) {
  return (
    <>
      {apiError && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{apiError}</div>}
      {resumeAnalysis && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><strong>Resume analysis completed.</strong> Your AI analysis has been saved. {resumeAnalysis.overallScore != null ? `Resume score: ${resumeAnalysis.overallScore}/100.` : "Open Resume tab to review the feedback."}</div>}
      {/* Quick Actions */}

      <div>

        <div className="flex items-center justify-between">

          <div>

            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Your Preparation
            </p>

            <h2 className="mt-1 text-xl font-black text-slate-900">
              Continue Learning
            </h2>

          </div>

          <Trophy
            size={22}
            className="text-indigo-500"
          />

        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <QuickAction
            icon={Target}
            title="Aptitude"
            description="Practice aptitude questions"
            onClick={() =>
              onTabChange(
                "aptitude"
              )
            }
          />

          <QuickAction
            icon={Code2}
            title="Technical"
            description="Improve technical skills"
            onClick={() =>
              onTabChange(
                "technical"
              )
            }
          />

          <QuickAction
            icon={Users}
            title="Interview"
            description="Practice interviews"
            onClick={() =>
              onTabChange(
                "interview"
              )
            }
          />

          <QuickAction
            icon={FileText}
            title="Resume"
            description={
              resumeUploaded
                ? "Resume uploaded"
                : "Upload your resume"
            }
            onClick={() =>
              onTabChange(
                "resume"
              )
            }
          />

        </div>

      </div>

      {/* Resume */}

      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-purple-50 p-6">

        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">

          <div className="flex items-center gap-4">

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm">

              <FileText size={22} />

            </div>

            <div>

              <h3 className="font-black text-slate-900">
                Resume-Based Interview
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                {resumeUploaded
                  ? resumeName
                  : "Upload your resume to generate personalized interview questions."}
              </p>

            </div>

          </div>

          <button
            onClick={() =>
              onTabChange(
                "resume"
              )
            }
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-100 hover:bg-indigo-700"
          >

            {resumeUploaded
              ? "Analyze Resume"
              : "Upload Resume"}

            <ArrowRight
              size={14}
            />

          </button>

        </div>

      </section>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Your activity</p><h3 className="mt-1 text-lg font-black text-slate-900">Recently attended work</h3></div>
          <TrendingUp size={20} className="text-indigo-500" />
        </div>
        {placementHistory.length === 0 ? (
          <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Your completed aptitude tests, technical practice and interview activities will appear here after they are saved successfully.</p>
        ) : (
          <div className="mt-4 space-y-3">{placementHistory.slice(0, 8).map((item, index) => {
            const activityTitle = item.title || item.topic || item.category || item.type || item.mode || "Placement activity";
            const scoreValue = item.percentage != null ? `${Math.round(Number(item.percentage))}%` : item.score != null ? `${item.score}${item.totalQuestions || item.total ? ` / ${item.totalQuestions || item.total}` : ""}` : "Completed";
            const dateValue = item.createdAt || item.completedAt || item.updatedAt;
            return <button type="button" key={item._id || item.id || `${activityTitle}-${index}`} onClick={() => onActivityClick(item)} className="group flex w-full items-center justify-between gap-3 rounded-xl border border-slate-100 p-3 text-left transition hover:border-indigo-200 hover:bg-indigo-50/50 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-300">
              <div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800 group-hover:text-indigo-700">{activityTitle}</p><p className="mt-1 text-xs text-slate-500">{String(item.type || item.mode || "Activity")} {dateValue && !Number.isNaN(new Date(dateValue).getTime()) ? `• ${new Date(dateValue).toLocaleDateString()}` : ""}</p><p className="mt-1 text-xs font-medium text-indigo-600">Click to view this activity</p></div>
              <div className="flex shrink-0 items-center gap-2"><span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700">{scoreValue}</span><ChevronRight size={16} className="text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-600" /></div>
            </button>;
          })}</div>
        )}
      </div>
    </>
  );
}

/* =====================================================
   QUICK ACTION
===================================================== */

function QuickAction({
  icon: Icon,
  title,
  description,
  onClick,
}) {
  return (
    <motion.button
      whileHover={{
        y: -3,
      }}
      onClick={onClick}
      className="group rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-indigo-100 hover:shadow-lg hover:shadow-indigo-100/40"
    >

      <div className="flex items-center justify-between">

        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-600 group-hover:text-white">

          <Icon size={20} />

        </div>

        <ChevronRight
          size={16}
          className="text-slate-300 transition group-hover:translate-x-1 group-hover:text-indigo-600"
        />

      </div>

      <h3 className="mt-4 text-sm font-black text-slate-800">
        {title}
      </h3>

      <p className="mt-1 text-xs leading-5 text-slate-400">
        {description}
      </p>

    </motion.button>
  );
}

/* =====================================================
   MOCK TEST CARD
===================================================== */

function MockTestCard({
  title,
  description,
  questions,
  duration,
  onStart,
}) {
  return (
    <motion.div
      whileHover={{
        y: -3,
      }}
      className="rounded-2xl border border-slate-100 bg-slate-50 p-5 transition hover:border-indigo-100 hover:bg-indigo-50/40"
    >

      <div className="flex items-center justify-between">

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">

          <Target size={18} />

        </div>

        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[9px] font-bold text-indigo-600">
          Practice
        </span>

      </div>

      <h3 className="mt-4 text-sm font-black text-slate-800">
        {title}
      </h3>

      <p className="mt-1 text-xs leading-5 text-slate-400">
        {description}
      </p>

      <div className="mt-4 flex items-center gap-4">

        <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500">
          <BookOpen size={12} />
          {questions}
        </span>

        <span className="flex items-center gap-1 text-[10px] font-semibold text-slate-500">
          <Clock size={12} />
          {duration}
        </span>

      </div>

      <button
        onClick={onStart}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white shadow-md shadow-indigo-100 transition hover:bg-indigo-700"
      >

        <Play
          size={13}
          fill="currentColor"
        />

        Start Test

      </button>

    </motion.div>
  );
}

/* =====================================================
   APTITUDE SECTION
===================================================== */

function AptitudeSection({
  onStartTest,
  topics = [],
}) {
  return (
    <div className="space-y-6">

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

          <div>

            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Aptitude Preparation
            </p>

            <h2 className="mt-1 text-2xl font-black text-slate-900">
              Build Your Aptitude Skills
            </h2>

            <p className="mt-2 max-w-xl text-sm text-slate-500">
              Practice quantitative aptitude, logical reasoning,
              and verbal ability questions commonly asked in placement tests.
            </p>

          </div>

          <button
            onClick={() =>
              onStartTest({
                title: "Aptitude Mock Test",
                topic: "Generate a mixed placement aptitude test covering quantitative aptitude, logical reasoning, English verbal ability, and data interpretation. Do not use resume information.",
                questions: 10,
                duration: 20,
              })
            }
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-xs font-semibold text-white shadow-md shadow-indigo-100 hover:bg-indigo-700"
          >

            <Play
              size={14}
              fill="currentColor"
            />

            Take Mock Test

          </button>

        </div>

      </div>

      <div className="grid gap-5 md:grid-cols-3">

        {topics.map((topic) => (
          <PracticeTopic
            key={topic.title}
            topic={topic}
            onStartTest={onStartTest}
          />
        ))}

      </div>

    </div>
  );
}

/* =====================================================
   TECHNICAL SECTION
===================================================== */

function TechnicalSection({
  search,
  setSearch,
  topics,
  onStartTest,
}) {
  return (
    <div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">

          <div>

            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              Technical Preparation
            </p>

            <h2 className="mt-1 text-2xl font-black text-slate-900">
              Technical Skills
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Prepare for technical interviews with topic-wise practice.
            </p>

          </div>

          <div className="relative sm:w-64">

            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
              placeholder="Search topic..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-indigo-300 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />

          </div>

        </div>

      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">

        {topics.length ? topics.map((topic) => (
          <PracticeTopic key={topic.title} topic={topic} onStartTest={onStartTest} />
        )) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500 sm:col-span-2 lg:col-span-3">Upload and analyze your resume first. Your technical skills will be extracted from that resume and shown here.</div>
        )}

      </div>

    </div>
  );
}

/* =====================================================
   PRACTICE TOPIC
===================================================== */

function PracticeTopic({
  topic,
  onStartTest,
}) {
  const Icon = topic.icon;

  const progress = topic.questions > 0
    ? Math.round((Number(topic.completed || 0) / Number(topic.questions)) * 100)
    : 0;

  return (
    <motion.div
      whileHover={{
        y: -4,
      }}
      className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-100 hover:shadow-lg hover:shadow-indigo-100/40"
    >

      <div className="flex items-center justify-between">

        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">

          <Icon size={20} />

        </div>

        <span className="text-xs font-black text-indigo-600">
          {progress}%
        </span>

      </div>

      <h3 className="mt-5 text-base font-black text-slate-900">
        {topic.title}
      </h3>

      <p className="mt-2 min-h-[48px] text-xs leading-5 text-slate-400">
        {topic.description}
      </p>

      <div className="mt-5">

        <div className="flex justify-between text-[10px] font-semibold text-slate-400">

          <span>
            {topic.completed} completed
          </span>

          <span>
            {topic.questions > 0 ? `${topic.questions} questions` : "AI questions on demand"}
          </span>

        </div>

        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">

          <div
            style={{
              width: `${progress}%`,
            }}
            className="h-full rounded-full bg-gradient-to-r from-indigo-600 to-purple-600"
          />

        </div>

      </div>

      <button
        onClick={() => onStartTest?.({
          title: ["Quantitative Aptitude", "Logical Reasoning", "English & Verbal Ability", "Data Interpretation", "General Aptitude"].includes(topic.title) ? topic.title : `Technical Practice: ${topic.title}`,
          topic: topic.topic || topic.title,
          questions: 10,
          duration: 15,
        })}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-100 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-indigo-600 hover:text-white"
      >

        Practice Now

        <ArrowRight
          size={13}
        />

      </button>

    </motion.div>
  );
}

/* =====================================================
   INTERVIEW SECTION
===================================================== */

function InterviewSection({ resumeAnalysis }) {
  // Interview practice uses common placement questions, not resume content.
  // Each category reveals its question list when the user clicks the button.
  const [expandedGroups, setExpandedGroups] = useState({});

  const questionGroups = [
    {
      title: "HR Interview",
      description: "Common questions asked by HR during fresher and placement interviews.",
      icon: Users,
      buttonLabel: "View HR Questions",
      questions: [
        "Tell me about yourself.",
        "What are your strengths and weaknesses?",
        "Why should we hire you?",
        "Why do you want to join our company?",
        "What are your short-term and long-term career goals?",
        "Where do you see yourself in five years?",
        "Are you comfortable working in a team and learning new skills?",
        "How do you handle pressure or tight deadlines?",
        "What motivates you to do your best work?",
        "Do you have any questions for us?",
      ],
    },
    {
      title: "Behavioral Interview",
      description: "Questions about teamwork, communication, responsibility, and problem-solving.",
      icon: UserRound,
      buttonLabel: "View Behavioral Questions",
      questions: [
        "Tell me about a time you worked successfully in a team.",
        "Describe a difficult problem you solved and explain your approach.",
        "Tell me about a mistake you made and what you learned from it.",
        "How would you handle a disagreement with a teammate?",
        "Describe a time you had to meet a tight deadline.",
        "Tell me about a time you took initiative.",
        "How do you respond to constructive feedback?",
        "Give an example of when you had to learn something quickly.",
        "How do you prioritize multiple tasks?",
        "Describe a situation where your communication helped solve a problem.",
      ],
    },
    {
      title: "AI Mock Interview Questions",
      description: "A mixed set of frequently asked placement questions for practice.",
      icon: Sparkles,
      buttonLabel: "View Mock Interview Questions",
      questions: [
        "Please introduce yourself and summarize your key skills.",
        "Explain one academic or personal project you have completed.",
        "What was the biggest challenge in that project, and how did you solve it?",
        "Which programming language or technology are you most comfortable with, and why?",
        "How do you debug an issue when your code does not work?",
        "What is one technical concept you recently learned?",
        "How would you explain a technical concept to a non-technical person?",
        "What would you do if you did not know the answer to an interview question?",
        "Why are you interested in this job role?",
        "Do you have any questions about the role or the team?",
      ],
    },
  ];

  const toggleGroup = (title) => {
    setExpandedGroups((current) => ({
      ...current,
      [title]: !current[title],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white shadow-xl shadow-indigo-100">
        <div className="flex items-start gap-3">
          <Sparkles size={20} className="mt-1 shrink-0" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-100">Placement Interview Preparation</p>
            <h2 className="mt-2 text-2xl font-black">Practice Common Interview Questions</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-indigo-100">
              Choose a category to view frequently asked interview questions. These question lists are general placement practice and do not depend on your resume.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {questionGroups.map((group) => {
          const Icon = group.icon;
          const isExpanded = Boolean(expandedGroups[group.title]);
          return (
            <section key={group.title} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Icon size={21} />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">{group.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{group.description}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => toggleGroup(group.title)}
                aria-expanded={isExpanded}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-50 px-4 py-3 text-sm font-bold text-indigo-700 transition hover:bg-indigo-100 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              >
                {isExpanded ? "Hide Questions" : group.buttonLabel}
                <ArrowRight size={16} className={isExpanded ? "rotate-90 transition-transform" : "transition-transform"} />
              </button>

              {isExpanded && (
                <ol className="mt-4 space-y-3">
                  {group.questions.map((question, index) => (
                    <li key={`${group.title}-${index}`} className="flex gap-3 rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-700">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{index + 1}</span>
                      <span>{question}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* =====================================================
   RESUME SECTION
===================================================== */

function ResumeSection({
  uploaded,
  resumeName,
  onUpload,
  resumeAnalysis,
  apiError,
  onAnalyzeResume,
  resumeLoading,
}) {
  return (
    <div className="space-y-6">

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

        <div className="flex flex-col items-center justify-center py-10 text-center">

          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">

            <FileText size={28} />

          </div>

          <h2 className="mt-5 text-2xl font-black text-slate-900">
            Resume-Based Interview Preparation
          </h2>

          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
            Upload your resume and AI StudyMate can later
            generate personalized interview questions based
            on your skills, projects, education, and experience.
          </p>

          {!uploaded ? (

            <button
              onClick={onUpload}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-100"
            >

              <Upload
                size={17}
              />

              Upload Resume

            </button>

          ) : (

            <div className="mt-6 w-full max-w-md rounded-2xl border border-emerald-100 bg-emerald-50 p-4">

              <div className="flex items-center gap-3">

                <CheckCircle2
                  size={22}
                  className="text-emerald-500"
                />

                <div className="text-left">

                  <p className="text-sm font-bold text-slate-800">
                    Resume Uploaded
                  </p>

                  <p className="mt-1 truncate text-xs text-slate-500">
                    {resumeName}
                  </p>

                </div>

              </div>

            </div>

          )}

        </div>

      </section>

      {apiError && <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{apiError}</div>}

      {uploaded && <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div><h3 className="text-lg font-black text-slate-900">AI Resume Analysis</h3><p className="mt-1 text-sm text-slate-500">Review the feedback generated from your uploaded resume.</p></div>
          <button onClick={onAnalyzeResume} disabled={resumeLoading} className="rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{resumeLoading ? "Analyzing resume..." : "Analyze Resume with AI"}</button>
        </div>
        {resumeAnalysis && <div className="mt-5 space-y-4 text-sm text-slate-700">
          {getResumeSkills(resumeAnalysis).length > 0 && <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-4"><h4 className="font-bold text-indigo-900">Technologies detected in your resume</h4><div className="mt-2 flex flex-wrap gap-2">{getResumeSkills(resumeAnalysis).map((skill) => <span key={skill} className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-indigo-700">{skill}</span>)}</div><p className="mt-2 text-xs text-indigo-700">Technical tests and technical interviews will focus on these skills.</p></div>}
          {resumeAnalysis.overallScore != null && <p className="font-bold">Overall score: {resumeAnalysis.overallScore}/100</p>}
          {resumeAnalysis.summary && <p>{resumeAnalysis.summary}</p>}
          {Array.isArray(resumeAnalysis.strengths) && <div><h4 className="font-bold">Strengths</h4><ul className="mt-2 list-disc space-y-1 pl-5">{resumeAnalysis.strengths.map((item, index) => <li key={index}>{typeof item === "string" ? item : JSON.stringify(item)}</li>)}</ul></div>}
          {Array.isArray(resumeAnalysis.improvements) && <div><h4 className="font-bold">Suggestions to improve</h4><ul className="mt-2 list-disc space-y-1 pl-5">{resumeAnalysis.improvements.map((item, index) => <li key={index}>{typeof item === "string" ? item : JSON.stringify(item)}</li>)}</ul></div>}
          {Array.isArray(resumeAnalysis.skills) && <p><strong>Skills:</strong> {resumeAnalysis.skills.map((item) => typeof item === "string" ? item : item.name || JSON.stringify(item)).join(", ")}</p>}
        </div>}
      </section>}

      {/* Resume Features: each card performs an action */}
      <ResumeFeatureCards
        resumeName={resumeName}
        resumeAnalysis={resumeAnalysis}
        resumeLoading={resumeLoading}
        onAnalyzeResume={onAnalyzeResume}
      />

    </div>
  );
}

/* =====================================================
   CLICKABLE RESUME FEATURES
===================================================== */

function ResumeFeatureCards({ resumeName, resumeAnalysis, resumeLoading, onAnalyzeResume }) {
  const [selectedFeature, setSelectedFeature] = useState("");
  const skills = getResumeSkills(resumeAnalysis);
  const projects = Array.isArray(resumeAnalysis?.projects)
    ? resumeAnalysis.projects.map((project) => typeof project === "string" ? project : project.name || project.title || project.projectName).filter(Boolean)
    : [];
  const questions = [
    `Please introduce yourself and explain how your background fits the role you want.`,
    `Walk me through a project${projects[0] ? ` such as ${projects[0]}` : " you have listed on your resume"}. What was your contribution?`,
    `Which skills${skills.length ? `, such as ${skills.slice(0, 3).join(", ")},` : " mentioned in your resume"} are you most confident in, and how have you used them?`,
    `What was the biggest challenge in one of your projects, and how did you solve it?`,
    `What would you improve in your main project if you had more time?`,
    `Why should we select you for this position?`,
    `Describe a time you learned a new technology or skill to complete a task.`,
    `What are your short-term career goals?`,
  ];
  const improvements = Array.isArray(resumeAnalysis?.improvements) ? resumeAnalysis.improvements : [];
  const fallbackImprovements = [
    "Add measurable outcomes to project and internship bullet points.",
    "Keep skills grouped by category and include only skills you can discuss confidently.",
    "Describe your individual contribution, tools used, and result for each project.",
    "Check spelling, dates, contact details, and consistent formatting.",
    "Tailor the summary and skills section to the job description.",
  ];

  const handleFeatureClick = (feature) => {
    setSelectedFeature((current) => current === feature ? "" : feature);
    if (feature === "analysis" && !resumeAnalysis && resumeName && !resumeLoading) {
      onAnalyzeResume();
    }
  };

  const cards = [
    { id: "analysis", icon: FileText, title: "Resume Analysis", description: "Analyze skills, projects, education and experience.", action: resumeAnalysis ? "View Analysis" : resumeLoading ? "Analyzing..." : "Analyze Resume" },
    { id: "questions", icon: Sparkles, title: "AI Questions", description: "View interview questions based on your uploaded resume.", action: "View Questions" },
    { id: "improvement", icon: TrendingUp, title: "Resume Improvement", description: "Get practical suggestions to improve your resume.", action: "View Suggestions" },
  ];

  return (
    <>
      <div className="grid gap-5 md:grid-cols-3">
        {cards.map(({ id, icon: Icon, title, description, action }) => (
          <motion.button
            key={id}
            type="button"
            whileHover={{ y: -3 }}
            whileTap={{ scale: 0.99 }}
            onClick={() => handleFeatureClick(id)}
            className={`rounded-3xl border bg-white p-5 text-left shadow-sm transition ${selectedFeature === id ? "border-indigo-400 ring-2 ring-indigo-100" : "border-slate-200 hover:border-indigo-200 hover:shadow-md"}`}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Icon size={20} /></div>
            <h3 className="mt-4 text-sm font-black text-slate-900">{title}</h3>
            <p className="mt-2 text-xs leading-5 text-slate-500">{description}</p>
            <span className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-indigo-600">{action} <ArrowRight size={14} /></span>
          </motion.button>
        ))}
      </div>

      {selectedFeature && (
        <section className="rounded-3xl border border-indigo-100 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Resume tools</p>
              <h3 className="mt-1 text-lg font-black text-slate-900">{selectedFeature === "analysis" ? "Resume Analysis" : selectedFeature === "questions" ? "Common Interview Questions" : "Resume Improvement Suggestions"}</h3>
            </div>
            <button type="button" onClick={() => setSelectedFeature("")} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close resume tool"><X size={18} /></button>
          </div>

          {!resumeName && !resumeAnalysis && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Upload your resume first, then click this card again to analyze it or personalize the questions.</div>
          )}

          {selectedFeature === "analysis" && (
            <div className="mt-4 space-y-3 text-sm text-slate-700">
              {resumeLoading && <p className="text-indigo-600">Analyzing your resume. Please wait...</p>}
              {resumeAnalysis ? (
                <>
                  {resumeAnalysis.overallScore != null && <p className="rounded-xl bg-indigo-50 p-3 font-bold text-indigo-900">Resume score: {resumeAnalysis.overallScore}/100</p>}
                  {resumeAnalysis.summary && <p>{resumeAnalysis.summary}</p>}
                  {skills.length > 0 && <div><h4 className="font-bold">Skills detected</h4><div className="mt-2 flex flex-wrap gap-2">{skills.map((skill) => <span key={skill} className="rounded-full bg-indigo-50 px-3 py-1 text-xs text-indigo-700">{skill}</span>)}</div></div>}
                  {Array.isArray(resumeAnalysis.strengths) && <div><h4 className="font-bold">Strengths</h4><ul className="mt-2 list-disc space-y-1 pl-5">{resumeAnalysis.strengths.map((item, index) => <li key={index}>{typeof item === "string" ? item : JSON.stringify(item)}</li>)}</ul></div>}
                  {!resumeAnalysis.summary && skills.length === 0 && <p>Resume analysis completed. No summary or skill details were returned by the API.</p>}
                </>
              ) : !resumeLoading && resumeName && <p>Click Analyze Resume to run the analysis.</p>}
            </div>
          )}

          {selectedFeature === "questions" && (
            <div className="mt-4 space-y-2">
              <p className="mb-3 text-sm text-slate-500">Practice these frequently asked placement interview questions{resumeAnalysis ? ", with prompts informed by the skills and projects found in your resume" : ". Analyze your resume to personalize them further"}.</p>
              {questions.map((question, index) => <div key={question} className="flex gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{index + 1}</span><p>{question}</p></div>)}
            </div>
          )}

          {selectedFeature === "improvement" && (
            <div className="mt-4 space-y-2">
              <p className="mb-3 text-sm text-slate-500">{resumeAnalysis ? "Suggestions returned from your resume analysis:" : "General resume improvement checklist. Analyze your resume for tailored feedback."}</p>
              {(improvements.length ? improvements : fallbackImprovements).map((item, index) => <div key={index} className="flex gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" /><span>{typeof item === "string" ? item : item.title || item.description || JSON.stringify(item)}</span></div>)}
            </div>
          )}
        </section>
      )}
    </>
  );
}

/* =====================================================
   RESUME MODAL
===================================================== */

function ResumeModal({
  onClose,
  onUpload,
  onAnalyze,
  loading,
  apiError,
  uploaded,
  resumeName,
}) {
  return (
    <motion.div
      initial={{
        opacity: 0,
      }}
      animate={{
        opacity: 1,
      }}
      exit={{
        opacity: 0,
      }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 px-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >

      <motion.div
        initial={{
          opacity: 0,
          scale: 0.95,
          y: 20,
        }}
        animate={{
          opacity: 1,
          scale: 1,
          y: 0,
        }}
        onMouseDown={(event) =>
          event.stopPropagation()
        }
        className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
      >

        <div className="flex items-center justify-between">

          <div>

            <h2 className="text-xl font-black text-slate-900">
              Upload Resume
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              PDF or DOC/DOCX format
            </p>

          </div>

          <button
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"
          >
            <X size={18} />
          </button>

        </div>

        <label className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-indigo-200 bg-indigo-50/50 p-10 text-center transition hover:border-indigo-400 hover:bg-indigo-50">

          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm">

            <Upload
              size={24}
            />

          </div>

          <p className="mt-4 text-sm font-bold text-slate-700">
            Choose your resume
          </p>

          <p className="mt-1 text-xs text-slate-400">
            Click here to select a file
          </p>

          <input
            type="file"
            accept=".pdf,.doc,.docx"
            onChange={
              onUpload
            }
            className="hidden"
          />

        </label>

        {uploaded && (

          <div className="mt-4 rounded-xl bg-emerald-50 p-4">

            <div className="flex items-center gap-3">

              <CheckCircle2
                size={20}
                className="text-emerald-500"
              />

              <div>

                <p className="text-xs font-bold text-slate-800">
                  Resume uploaded
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {resumeName}
                </p>

              </div>

            </div>

          </div>

        )}

        {apiError && <p className="mt-4 rounded-xl bg-red-50 p-3 text-xs text-red-700">{apiError}</p>}
        <button
          onClick={uploaded ? onClose : onAnalyze}
          disabled={loading || (!uploaded && !resumeName)}
          className="mt-5 w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Analyzing resume..." : uploaded ? "Done" : "Upload & Analyze Resume"}
        </button>

      </motion.div>

    </motion.div>
  );
}

/* =====================================================
   TEST MODAL
===================================================== */

function TestModal({ test, onClose, onSubmitTest, onSubmitInterview, onAnotherTest }) {
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [answerText, setAnswerText] = useState("");
  const [submitError, setSubmitError] = useState("");

  if (!test) return null;

  const questions = test.questionsList || [];
  const isInterview = test.kind === "interview";
  const submit = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      let response;
      if (isInterview) {
        response = await onSubmitInterview(test, answerText);
      } else {
        if (!test.testId) throw new Error("Test ID missing from backend response. Check /api/placement/test/start response.");
        response = await onSubmitTest(test.testId, answers);
      }
      setResult(response || { message: "Your response was submitted successfully." });
    } catch (error) {
      setSubmitError(error.message || "Could not submit your answers.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 px-4 py-6 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        onMouseDown={(event) => event.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Target size={20} /></div>
            <div><h2 className="font-black text-slate-900">{test.title}</h2><p className="mt-1 text-xs text-slate-400">{isInterview ? "AI Interview Practice" : "AI-generated mock test"}</p></div>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>

        {test.loading && <div className="py-12 text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600"/><p className="mt-4 text-sm text-slate-500">Connecting to AI StudyMate...</p></div>}
        {test.error && <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{test.error}<p className="mt-2 text-xs">Confirm that backend is running, you are logged in, and placement routes are registered.</p></div>}

        {!test.loading && !test.error && !result && isInterview && <div className="mt-6">
          <div className="rounded-2xl bg-indigo-50 p-5"><p className="text-xs font-bold uppercase tracking-wide text-indigo-600">Your interview question</p><p className="mt-3 text-base font-semibold leading-7 text-slate-800">{test.interviewQuestion || questions[0]?.question || "No question was returned by the backend."}</p></div>
          <label className="mt-5 block text-sm font-bold text-slate-700">Your answer</label>
          <textarea value={answerText} onChange={(event) => setAnswerText(event.target.value)} rows={6} placeholder="Type your answer here..." className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
          <button disabled={!answerText.trim() || submitting} onClick={submit} className="mt-4 w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white disabled:opacity-50">{submitting ? "Evaluating answer..." : "Submit Answer for AI Feedback"}</button>
        </div>}

        {!test.loading && !test.error && !result && !isInterview && <div className="mt-6">
          {questions.length === 0 ? <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">The backend did not return any questions. Please check the response format from <code>/api/placement/test/start</code>.</div> : <>
            <div className="mb-4 flex items-center justify-between text-xs text-slate-500"><span>{questions.length} questions</span><span>{Object.keys(answers).length} answered</span></div>
            <div className="space-y-5">{questions.map((question, index) => {
              const questionText = typeof question === "string" ? question : question.question || question.text || `Question ${index + 1}`;
              const options = Array.isArray(question.options) ? question.options : Array.isArray(question.choices) ? question.choices : [];
              return <div key={question._id || index} className="rounded-2xl border border-slate-200 p-4">
                <p className="text-sm font-bold leading-6 text-slate-800">{index + 1}. {questionText}</p>
                {options.length > 0 ? <div className="mt-3 space-y-2">{options.map((option, optionIndex) => {
                  const optionText = typeof option === "string" ? option : option.text || option.label || option.option || JSON.stringify(option);
                  return <label key={optionIndex} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${Number(answers[index]) === optionIndex ? "border-indigo-400 bg-indigo-50" : "border-slate-200 hover:bg-slate-50"}`}><input type="radio" name={`question-${index}`} checked={Number(answers[index]) === optionIndex} onChange={() => setAnswers((previous) => ({ ...previous, [index]: optionIndex }))} className="mt-1 accent-indigo-600"/><span>{optionText}</span></label>;
                })}</div> : <input value={answers[index] || ""} onChange={(event) => setAnswers((previous) => ({ ...previous, [index]: event.target.value }))} placeholder="Your answer" className="mt-3 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-indigo-400"/>}
              </div>;
            })}</div>
            <button disabled={submitting || Object.keys(answers).length === 0} onClick={submit} className="mt-5 w-full rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 py-3 text-sm font-semibold text-white disabled:opacity-50">{submitting ? "Submitting answers..." : "Submit Test & View Score"}</button>
          </>}
        </div>}

        {result && <div className="mt-6">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
            <div className="flex items-center gap-2 text-emerald-700"><CheckCircle2 size={22}/><h3 className="font-black">{isInterview ? "AI Feedback Received" : "Test Result"}</h3></div>
            {result.score != null && <p className="mt-3 text-2xl font-black text-slate-900">Score: {result.score}{result.totalQuestions != null ? ` / ${result.totalQuestions}` : ` / ${questions.length}`}</p>}
            {result.percentage != null && <p className="mt-1 text-sm font-semibold text-slate-700">Accuracy: {Math.round(Number(result.percentage))}%</p>}
            {(result.correctCount != null || Array.isArray(result.results)) && <p className="mt-1 text-sm text-emerald-800">Right answers: {result.correctCount ?? result.results.filter((item) => item.isCorrect).length}</p>}
            {(result.wrongCount != null || Array.isArray(result.results)) && <p className="mt-1 text-sm text-red-700">Wrong answers: {result.wrongCount ?? result.results.filter((item) => !item.isCorrect).length}</p>}
            {result.feedback && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{typeof result.feedback === "string" ? result.feedback : JSON.stringify(result.feedback, null, 2)}</p>}
            {result.message && <p className="mt-3 text-sm text-slate-700">{result.message}</p>}
          </div>
          {!isInterview && <div className="mt-4 space-y-3">
            <h3 className="text-base font-black text-slate-900">Answer review & solutions</h3>
            {questions.map((question, index) => {
              const review = Array.isArray(result.results) ? result.results[index] || question : question;
              const options = Array.isArray(review.options) ? review.options : Array.isArray(review.choices) ? review.choices : Array.isArray(question.options) ? question.options : [];
              const rawCorrect = review.correctOptionIndex ?? review.correctAnswerIndex ?? review.answerIndex ?? review.correctOption ?? review.correctAnswer ?? review.answer;
              let correctIndex = Number.isInteger(rawCorrect) ? rawCorrect : (typeof rawCorrect === "string" && /^\d+$/.test(rawCorrect) ? Number(rawCorrect) : -1);
              if (correctIndex < 0 && typeof rawCorrect === "string") correctIndex = options.findIndex((option) => (typeof option === "string" ? option : option.text || option.label || option.option) === rawCorrect);
              const correctText = correctIndex >= 0 && options[correctIndex] != null ? (typeof options[correctIndex] === "string" ? options[correctIndex] : options[correctIndex].text || options[correctIndex].label || options[correctIndex].option) : (typeof rawCorrect === "string" && !/^\d+$/.test(rawCorrect) ? rawCorrect : "Check the correct answer returned by the backend.");
              const selectedIndex = review.selectedAnswer != null ? Number(review.selectedAnswer) : Number(answers[index]);
              const selectedText = Number.isInteger(selectedIndex) && options[selectedIndex] != null ? (typeof options[selectedIndex] === "string" ? options[selectedIndex] : options[selectedIndex].text || options[selectedIndex].label || options[selectedIndex].option) : "Not answered";
              const isCorrect = typeof review.isCorrect === "boolean" ? review.isCorrect : correctIndex >= 0 && selectedIndex === correctIndex;
              const explanation = review.explanation || review.solution || review.reason || review.answerExplanation;
              return <div key={question._id || index} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-sm font-bold text-slate-800">{index + 1}. {review.question || question.question || question.text || `Question ${index + 1}`}</p>
                <p className={`mt-2 text-sm font-semibold ${isCorrect ? "text-emerald-700" : "text-red-700"}`}>{isCorrect ? "✓ Correct" : "✗ Incorrect"} · Your answer: {selectedText}</p>
                <p className="mt-1 text-sm text-emerald-800">Correct answer: {correctText}</p>
                {explanation && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">Solution: {typeof explanation === "string" ? explanation : JSON.stringify(explanation)}</p>}
              </div>;
            })}
          </div>}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {!isInterview && <button onClick={() => onAnotherTest?.(test)} className="rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 py-3 text-sm font-semibold text-white">Another Question Set</button>}
            <button onClick={onClose} className="rounded-xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700">Done</button>
          </div>
        </div>}
        {submitError && <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{submitError}</p>}
      </motion.div>
    </motion.div>
  );
}

export default Placement;