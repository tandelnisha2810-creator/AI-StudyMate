import React, {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  Plus,
  Search,
  FileText,
  Pin,
  Star,
  Trash2,
  Edit3,
  Save,
  X,
  Sparkles,
  Loader2,
  ChevronRight,
  Clock,
  BookOpen,
  Copy,
  Download,
  Check,
  RefreshCw,
} from "lucide-react";

import ReactMarkdown from "react-markdown";
import { jsPDF } from "jspdf";

import {
  getNotes,
  getNoteStats,
  generateNote,
  updateNote,
  toggleNotePin,
  toggleNoteFavorite,
  deleteNote,
} from "../../services/noteService";

import "./Notes.css";

// ==========================================
// CATEGORIES
// ==========================================

const CATEGORIES = [
  "React",
  "JavaScript",
  "Node.js",
  "Express",
  "MongoDB",
  "Database",
  "Python",
  "Machine Learning",
  "Data Analytics",
  "Flutter",
  "Web Development",
  "Placement",
  "Computer Networks",
  "Operating System",
  "DBMS",
  "Other",
];

// ==========================================
// LANGUAGES
// ==========================================

const LANGUAGES = [
  "English",
  "Hindi",
  "Hinglish",
  "Gujarati",
];

// ==========================================
// FORMAT DATE
// ==========================================

const formatDate = (date) => {
  if (!date) {
    return "";
  }

  const value =
    new Date(date);

  return value.toLocaleString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  );
};

// ==========================================
// FORMAT WORDS
// ==========================================

const formatWords = (value) => {
  const words =
    Number(value) || 0;

  if (words >= 1000) {
    return `${(
      words / 1000
    ).toFixed(1)}K`;
  }

  return words.toString();
};

// ==========================================
// GET NOTE PREVIEW
// ==========================================

const getPreview = (content) => {
  if (!content) {
    return "No content available.";
  }

  return content
    .replace(
      /[#*`>-]/g,
      ""
    )
    .replace(
      /\s+/g,
      " "
    )
    .trim()
    .slice(0, 150);
};

// ==========================================
// MAIN COMPONENT
// ==========================================

const Notes = () => {
  // ========================================
  // NOTES
  // ========================================

  const [notes, setNotes] =
    useState([]);

  // ========================================
  // STATS
  // ========================================

  const [stats, setStats] =
    useState({
      totalNotes: 0,
      pinned: 0,
      favorites: 0,
      wordsWritten: 0,
    });

  // ========================================
  // SELECTED NOTE
  // ========================================

  const [
    selectedNoteId,
    setSelectedNoteId,
  ] = useState(null);

  // ========================================
  // SEARCH
  // ========================================

  const [search, setSearch] =
    useState("");

  // ========================================
  // CATEGORY FILTER
  // ========================================

  const [
    selectedCategory,
    setSelectedCategory,
  ] = useState("All Notes");

  // ========================================
  // CREATE MODAL
  // ========================================

  const [
    showCreateModal,
    setShowCreateModal,
  ] = useState(false);

  // ========================================
  // CREATE FORM
  // ========================================

  const [
    category,
    setCategory,
  ] = useState("React");

  const [
    language,
    setLanguage,
  ] = useState("English");

  const [
    topic,
    setTopic,
  ] = useState("");

  // ========================================
  // LOADING
  // ========================================

  const [loading, setLoading] =
    useState(true);

  const [
    generating,
    setGenerating,
  ] = useState(false);

  const [
    saving,
    setSaving,
  ] = useState(false);

  const [
    deleting,
    setDeleting,
  ] = useState(false);

  const [
    actionLoading,
    setActionLoading,
  ] = useState(false);

  // ========================================
  // EDIT MODE
  // ========================================

  const [editing, setEditing] =
    useState(false);

  const [
    editTitle,
    setEditTitle,
  ] = useState("");

  const [
    editContent,
    setEditContent,
  ] = useState("");

  // ========================================
  // ERROR
  // ========================================

  const [error, setError] =
    useState("");

  // ========================================
  // COPY
  // ========================================

  const [copied, setCopied] =
    useState(false);

  // ========================================
  // LOAD NOTES
  // ========================================

  const loadNotes = async () => {
    try {
      setLoading(true);

      setError("");

      const [
        notesResponse,
        statsResponse,
      ] = await Promise.all([
        getNotes(),
        getNoteStats(),
      ]);

      const loadedNotes =
        notesResponse?.notes ||
        [];

      setNotes(
        loadedNotes
      );

      setStats(
        statsResponse?.stats || {
          totalNotes: 0,
          pinned: 0,
          favorites: 0,
          wordsWritten: 0,
        }
      );

      // ====================================
      // SELECT FIRST NOTE
      // ====================================

      if (
        loadedNotes.length > 0 &&
        !selectedNoteId
      ) {
        setSelectedNoteId(
          loadedNotes[0]._id
        );
      }
    } catch (err) {
      console.error(
        "Load Notes Error:",
        err
      );

      setError(
        err.message ||
          "Failed to load notes."
      );
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // INITIAL LOAD
  // ========================================

  useEffect(() => {
    loadNotes();
  }, []);

  // ========================================
  // SELECTED NOTE
  // ========================================

  const selectedNote =
    notes.find(
      (note) =>
        note._id ===
        selectedNoteId
    ) || null;

  // ========================================
  // START EDIT
  // ========================================

  const startEditing = () => {
    if (!selectedNote) {
      return;
    }

    setEditTitle(
      selectedNote.title
    );

    setEditContent(
      selectedNote.content
    );

    setEditing(true);

    setError("");
  };

  // ========================================
  // CANCEL EDIT
  // ========================================

  const cancelEditing = () => {
    setEditing(false);

    setEditTitle("");

    setEditContent("");
  };

  // ========================================
  // SAVE EDIT
  // ========================================

  const handleSave = async () => {
    if (!selectedNote) {
      return;
    }

    if (!editTitle.trim()) {
      setError(
        "Note title cannot be empty."
      );

      return;
    }

    try {
      setSaving(true);

      setError("");

      const response =
        await updateNote(
          selectedNote._id,
          {
            title:
              editTitle.trim(),

            content:
              editContent,
          }
        );

      const updatedNote =
        response?.note;

      setNotes((current) =>
        current.map(
          (note) =>
            note._id ===
            selectedNote._id
              ? updatedNote
              : note
        )
      );

      setEditing(false);

      setEditTitle("");

      setEditContent("");
    } catch (err) {
      console.error(
        "Save Note Error:",
        err
      );

      setError(
        err.message ||
          "Failed to save note."
      );
    } finally {
      setSaving(false);
    }
  };

  // ========================================
  // CREATE AI NOTE
  // ========================================

  const handleGenerate = async () => {
    if (!topic.trim()) {
      setError(
        "Please enter a topic."
      );

      return;
    }

    try {
      setGenerating(true);

      setError("");

      const response =
        await generateNote({
          category,
          language,
          topic:
            topic.trim(),
        });

      const newNote =
        response?.note;

      if (!newNote) {
        throw new Error(
          "AI did not return a note."
        );
      }

      setNotes((current) => [
        newNote,
        ...current,
      ]);

      // ====================================
      // UPDATE STATS
      // ====================================

      setStats((current) => ({
        ...current,

        totalNotes:
          current.totalNotes + 1,

        wordsWritten:
          current.wordsWritten +
          (newNote.wordCount ||
            0),
      }));

      // ====================================
      // SELECT NEW NOTE
      // ====================================

      setSelectedNoteId(
        newNote._id
      );

      // ====================================
      // CLOSE MODAL
      // ====================================

      setShowCreateModal(false);

      setTopic("");
    } catch (err) {
      console.error(
        "Generate Note Error:",
        err
      );

      setError(
        err.message ||
          "Failed to generate AI note."
      );
    } finally {
      setGenerating(false);
    }
  };

  // ========================================
  // PIN NOTE
  // ========================================

  const handlePin = async (
    note
  ) => {
    try {
      setActionLoading(true);

      const response =
        await toggleNotePin(
          note._id
        );

      const updatedNote =
        response?.note;

      setNotes((current) =>
        current.map(
          (item) =>
            item._id ===
            note._id
              ? updatedNote
              : item
        )
      );

      setStats((current) => ({
        ...current,

        pinned:
          updatedNote.isPinned
            ? current.pinned + 1
            : Math.max(
                0,
                current.pinned - 1
              ),
      }));
    } catch (err) {
      setError(
        err.message ||
          "Failed to update pin."
      );
    } finally {
      setActionLoading(false);
    }
  };

  // ========================================
  // FAVORITE NOTE
  // ========================================

  const handleFavorite =
    async (note) => {
      try {
        setActionLoading(true);

        const response =
          await toggleNoteFavorite(
            note._id
          );

        const updatedNote =
          response?.note;

        setNotes((current) =>
          current.map(
            (item) =>
              item._id ===
              note._id
                ? updatedNote
                : item
          )
        );

        setStats((current) => ({
          ...current,

          favorites:
            updatedNote.isFavorite
              ? current.favorites +
                1
              : Math.max(
                  0,
                  current.favorites -
                    1
                ),
        }));
      } catch (err) {
        setError(
          err.message ||
            "Failed to update favorite."
        );
      } finally {
        setActionLoading(false);
      }
    };

  // ========================================
  // DELETE NOTE
  // ========================================

  const handleDelete = async (
    note
  ) => {
    const confirmed =
      window.confirm(
        `Delete "${note.title}"?`
      );

    if (!confirmed) {
      return;
    }

    try {
      setDeleting(true);

      setError("");

      await deleteNote(
        note._id
      );

      const remaining =
        notes.filter(
          (item) =>
            item._id !==
            note._id
        );

      setNotes(remaining);

      setStats((current) => ({
        ...current,

        totalNotes:
          Math.max(
            0,
            current.totalNotes - 1
          ),

        pinned:
          note.isPinned
            ? Math.max(
                0,
                current.pinned - 1
              )
            : current.pinned,

        favorites:
          note.isFavorite
            ? Math.max(
                0,
                current.favorites - 1
              )
            : current.favorites,

        wordsWritten:
          Math.max(
            0,
            current.wordsWritten -
              (note.wordCount ||
                0)
          ),
      }));

      // ====================================
      // SELECT ANOTHER NOTE
      // ====================================

      if (
        selectedNoteId ===
        note._id
      ) {
        setSelectedNoteId(
          remaining[0]?._id ||
            null
        );
      }
    } catch (err) {
      console.error(
        "Delete Note Error:",
        err
      );

      setError(
        err.message ||
          "Failed to delete note."
      );
    } finally {
      setDeleting(false);
    }
  };

  // ========================================
  // COPY NOTE
  // ========================================

  const handleCopy = async () => {
    if (!selectedNote) {
      return;
    }

    try {
      await navigator.clipboard.writeText(
        selectedNote.content
      );

      setCopied(true);

      setTimeout(() => {
        setCopied(false);
      }, 1500);
    } catch (err) {
      console.error(
        "Copy Error:",
        err
      );
    }
  };

  // ========================================
  // DOWNLOAD NOTE AS A FORMATTED PDF
  // ========================================

  const handleDownloadPdf = () => {
    if (!selectedNote) return;

    try {
      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4",
        compress: true,
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 18;
      const contentWidth = pageWidth - margin * 2;
      let y = 20;
      let inCodeBlock = false;

      const ensureSpace = (height = 8) => {
        if (y + height > pageHeight - 17) {
          pdf.addPage();
          y = 20;
        }
      };

      const writeWrapped = (text, options = {}) => {
        const {
          font = "helvetica",
          style = "normal",
          size = 10.5,
          color = [45, 57, 77],
          indent = 0,
          lineHeight = 5.2,
        } = options;

        pdf.setFont(font, style);
        pdf.setFontSize(size);
        pdf.setTextColor(...color);
        const lines = pdf.splitTextToSize(
          text || " ",
          contentWidth - indent
        );

        lines.forEach((line) => {
          ensureSpace(lineHeight + 1);
          pdf.text(line, margin + indent, y);
          y += lineHeight;
        });
      };

      // Document header
      pdf.setFillColor(86, 51, 245);
      pdf.roundedRect(margin, y - 7, 7, 7, 1.5, 1.5, "F");
      pdf.setTextColor(86, 51, 245);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9);
      pdf.text("AI STUDYMATE  |  STUDY NOTES", margin + 11, y - 2);
      y += 7;

      pdf.setTextColor(20, 33, 61);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(20);
      const titleLines = pdf.splitTextToSize(
        selectedNote.title || "Study Note",
        contentWidth
      );
      titleLines.forEach((line) => {
        ensureSpace(9);
        pdf.text(line, margin, y);
        y += 8.5;
      });

      pdf.setDrawColor(225, 231, 242);
      pdf.line(margin, y + 1, pageWidth - margin, y + 1);
      y += 8;

      writeWrapped(
        `Category: ${selectedNote.category || "General"}   |   Language: ${selectedNote.language || "English"}`,
        { size: 9, color: [105, 120, 145], lineHeight: 5 }
      );
      writeWrapped(
        `Last updated: ${formatDate(selectedNote.updatedAt) || "Not available"}`,
        { size: 9, color: [105, 120, 145], lineHeight: 5 }
      );
      y += 5;

      const content = String(selectedNote.content || "").replace(/\r\n/g, "\n");
      const lines = content.split("\n");

      lines.forEach((rawLine) => {
        const line = rawLine.trimEnd();
        const trimmed = line.trim();

        if (trimmed.startsWith("```") || trimmed.startsWith("~~~")) {
          inCodeBlock = !inCodeBlock;
          y += 2;
          return;
        }

        if (!trimmed) {
          y += inCodeBlock ? 2 : 3;
          if (y > pageHeight - 18) {
            pdf.addPage();
            y = 20;
          }
          return;
        }

        if (inCodeBlock) {
          const codeText = line || " ";
          pdf.setFont("courier", "normal");
          pdf.setFontSize(8.5);
          const codeLines = pdf.splitTextToSize(codeText, contentWidth - 10);
          codeLines.forEach((codeLine) => {
            ensureSpace(6.2);
            pdf.setFillColor(245, 247, 251);
            pdf.roundedRect(margin, y - 4, contentWidth, 5.5, 1, 1, "F");
            pdf.setTextColor(39, 53, 74);
            pdf.text(codeLine, margin + 4, y);
            y += 5.5;
          });
          return;
        }

        const heading = trimmed.match(/^(#{1,3})\s+(.*)$/);
        if (heading) {
          const level = heading[1].length;
          const headingText = heading[2].replace(/[*_`]/g, "");
          y += level === 1 ? 4 : 2;
          writeWrapped(headingText, {
            font: "helvetica",
            style: "bold",
            size: level === 1 ? 16 : level === 2 ? 13 : 11,
            color: [24, 35, 59],
            lineHeight: level === 1 ? 8 : 6.5,
          });
          y += 1.5;
          return;
        }

        const bullet = trimmed.match(/^[-*+]\s+(.*)$/);
        const numbered = trimmed.match(/^\d+[.)]\s+(.*)$/);
        const quote = trimmed.match(/^>\s?(.*)$/);
        let text = trimmed;
        let indent = 0;
        if (bullet) {
          text = `•  ${bullet[1]}`;
          indent = 2;
        } else if (numbered) {
          text = trimmed;
          indent = 2;
        } else if (quote) {
          text = quote[1];
          indent = 4;
        }

        // Keep readable text while removing common Markdown markers.
        text = text
          .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
          .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
          .replace(/\*\*(.*?)\*\*/g, "$1")
          .replace(/__(.*?)__/g, "$1")
          .replace(/\*(.*?)\*/g, "$1")
          .replace(/_(.*?)_/g, "$1")
          .replace(/`([^`]+)`/g, "$1")
          .replace(/~~(.*?)~~/g, "$1");

        writeWrapped(text, { indent, lineHeight: 5.2 });
      });

      // Add a small footer with page numbers to every page.
      const pageCount = pdf.getNumberOfPages();
      for (let page = 1; page <= pageCount; page += 1) {
        pdf.setPage(page);
        pdf.setDrawColor(225, 231, 242);
        pdf.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(130, 145, 166);
        pdf.text("Generated by AI StudyMate", margin, pageHeight - 7);
        pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 7, {
          align: "right",
        });
      }

      const safeTitle = (selectedNote.title || "study-note")
        .replace(/[^a-z0-9-_ ]/gi, "")
        .trim()
        .replace(/\s+/g, "-") || "study-note";
      pdf.save(`${safeTitle}.pdf`);
    } catch (err) {
      console.error("Download Note PDF Error:", err);
      setError("Could not create the PDF. Please try again.");
    }
  };

  // ========================================
  // FILTER NOTES
  // ========================================

  const filteredNotes =
    useMemo(() => {
      const searchValue =
        search
          .trim()
          .toLowerCase();

      return notes.filter(
        (note) => {
          const matchesSearch =
            !searchValue ||
            note.title
              ?.toLowerCase()
              .includes(
                searchValue
              ) ||
            note.topic
              ?.toLowerCase()
              .includes(
                searchValue
              ) ||
            note.category
              ?.toLowerCase()
              .includes(
                searchValue
              ) ||
            note.content
              ?.toLowerCase()
              .includes(
                searchValue
              );

          const matchesCategory =
            selectedCategory ===
              "All Notes" ||
            note.category ===
              selectedCategory;

          return (
            matchesSearch &&
            matchesCategory
          );
        }
      );
    }, [
      notes,
      search,
      selectedCategory,
    ]);

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="notes-page">

      {/* ====================================
          HEADER
      ==================================== */}

      <section className="notes-header">

        <div className="notes-title-area">

          <div className="notes-label">
            <div className="notes-label-icon">
              <FileText size={18} />
            </div>

            <span>
              STUDY NOTES
            </span>
          </div>

          <h1>
            My Notes
          </h1>

          <p>
            Organize your ideas, class
            notes, important concepts,
            and revision material in
            one place.
          </p>

        </div>

        <button
          className="new-note-button"
          onClick={() =>
            setShowCreateModal(
              true
            )
          }
        >
          <Plus size={19} />

          New Note
        </button>

      </section>

      {/* ====================================
          ERROR
      ==================================== */}

      {error && (
        <div className="notes-error">

          <span>
            {error}
          </span>

          <button
            onClick={() =>
              setError("")
            }
          >
            <X size={17} />
          </button>

        </div>
      )}

      {/* ====================================
          STATS
      ==================================== */}

      <section className="notes-stats">

        <div className="stat-card">

          <div>
            <span>
              Total Notes
            </span>

            <strong>
              {stats.totalNotes}
            </strong>
          </div>

          <div className="stat-icon">
            <FileText size={21} />
          </div>

        </div>

        <div className="stat-card">

          <div>
            <span>
              Pinned
            </span>

            <strong>
              {stats.pinned}
            </strong>
          </div>

          <div className="stat-icon">
            <Pin size={21} />
          </div>

        </div>

        <div className="stat-card">

          <div>
            <span>
              Favorites
            </span>

            <strong>
              {stats.favorites}
            </strong>
          </div>

          <div className="stat-icon">
            <Star size={21} />
          </div>

        </div>

        <div className="stat-card">

          <div>
            <span>
              Words Written
            </span>

            <strong>
              {formatWords(
                stats.wordsWritten
              )}
            </strong>
          </div>

          <div className="stat-icon">
            <BookOpen size={21} />
          </div>

        </div>

      </section>

      {/* ====================================
          MAIN CONTENT
      ==================================== */}

      <section className="notes-workspace">

        {/* ==================================
            LEFT PANEL
        ================================== */}

        <aside className="notes-sidebar">

          {/* SEARCH */}

          <div className="notes-search">

            <Search size={18} />

            <input
              type="text"
              placeholder="Search your notes..."
              value={search}
              onChange={(event) =>
                setSearch(
                  event.target.value
                )
              }
            />

          </div>

          {/* CATEGORIES */}

          <div className="categories-section">

            <div className="section-caption">
              CATEGORIES
            </div>

            <div className="category-list">

              <button
                className={
                  selectedCategory ===
                  "All Notes"
                    ? "active"
                    : ""
                }
                onClick={() =>
                  setSelectedCategory(
                    "All Notes"
                  )
                }
              >
                All Notes
              </button>

              {CATEGORIES.map(
                (item) => (
                  <button
                    key={item}
                    className={
                      selectedCategory ===
                      item
                        ? "active"
                        : ""
                    }
                    onClick={() =>
                      setSelectedCategory(
                        item
                      )
                    }
                  >
                    {item}
                  </button>
                )
              )}

            </div>

          </div>

          {/* NOTE LIST */}

          <div className="note-list">

            {loading ? (
              <div className="notes-loading">

                <Loader2
                  size={25}
                  className="spin"
                />

                <span>
                  Loading notes...
                </span>

              </div>
            ) : filteredNotes.length ===
              0 ? (
              <div className="empty-notes">

                <FileText
                  size={40}
                />

                <h3>
                  No notes found
                </h3>

                <p>
                  Create your first
                  AI-powered note.
                </p>

                <button
                  onClick={() =>
                    setShowCreateModal(
                      true
                    )
                  }
                >
                  <Plus size={17} />
                  Create Note
                </button>

              </div>
            ) : (
              filteredNotes.map(
                (note) => (
                  <button
                    key={note._id}
                    className={
                      selectedNoteId ===
                      note._id
                        ? "note-list-item active"
                        : "note-list-item"
                    }
                    onClick={() =>
                      setSelectedNoteId(
                        note._id
                      )
                    }
                  >

                    <div className="note-list-icon">
                      <FileText
                        size={18}
                      />
                    </div>

                    <div className="note-list-info">

                      <div className="note-list-title">

                        <span>
                          {note.title}
                        </span>

                        {note.isPinned && (
                          <Pin
                            size={13}
                            fill="currentColor"
                          />
                        )}

                      </div>

                      <p>
                        {getPreview(
                          note.content
                        )}
                      </p>

                      <div className="note-list-meta">

                        <span>
                          {note.category}
                        </span>

                        <span>
                          {formatDate(
                            note.updatedAt
                          )}
                        </span>

                      </div>

                    </div>

                    <ChevronRight
                      size={17}
                      className="note-arrow"
                    />

                  </button>
                )
              )
            )}

          </div>

        </aside>

        {/* ==================================
            RIGHT PANEL
        ================================== */}

        <main className="note-detail">

          {!selectedNote ? (
            <div className="note-detail-empty">

              <Sparkles size={42} />

              <h2>
                Create AI Study Notes
              </h2>

              <p>
                Choose a category and
                topic to generate
                complete study notes.
              </p>

              <button
                onClick={() =>
                  setShowCreateModal(
                    true
                  )
                }
              >
                <Sparkles size={18} />

                Generate AI Note
              </button>

            </div>
          ) : (
            <>
              {/* ==================================
                  DETAIL HEADER
              ================================== */}

              <div className="note-detail-header">

                <div>

                  {editing ? (
                    <input
                      className="edit-title-input"
                      value={editTitle}
                      onChange={(event) =>
                        setEditTitle(
                          event.target
                            .value
                        )
                      }
                    />
                  ) : (
                    <h2>
                      {
                        selectedNote.title
                      }
                    </h2>
                  )}

                  <div className="detail-meta">

                    <span className="category-badge">
                      {selectedNote.category}
                    </span>

                    <span>
                      <Clock
                        size={13}
                      />

                      {formatDate(
                        selectedNote.updatedAt
                      )}
                    </span>

                    <span>
                      {selectedNote.language}
                    </span>

                  </div>

                </div>

                <div className="note-actions">

                  <button
                    title="Pin"
                    className={
                      selectedNote.isPinned
                        ? "action active"
                        : "action"
                    }
                    disabled={
                      actionLoading
                    }
                    onClick={() =>
                      handlePin(
                        selectedNote
                      )
                    }
                  >
                    <Pin
                      size={17}
                      fill={
                        selectedNote.isPinned
                          ? "currentColor"
                          : "none"
                      }
                    />
                  </button>

                  <button
                    title="Favorite"
                    className={
                      selectedNote.isFavorite
                        ? "action favorite active"
                        : "action favorite"
                    }
                    disabled={
                      actionLoading
                    }
                    onClick={() =>
                      handleFavorite(
                        selectedNote
                      )
                    }
                  >
                    <Star
                      size={17}
                      fill={
                        selectedNote.isFavorite
                          ? "currentColor"
                          : "none"
                      }
                    />
                  </button>

                  {!editing && (
                    <button
                      title="Edit"
                      className="action"
                      onClick={
                        startEditing
                      }
                    >
                      <Edit3
                        size={17}
                      />
                    </button>
                  )}

                  {editing && (
                    <button
                      title="Save"
                      className="action save-action"
                      disabled={saving}
                      onClick={
                        handleSave
                      }
                    >
                      {saving ? (
                        <Loader2
                          size={17}
                          className="spin"
                        />
                      ) : (
                        <Save
                          size={17}
                        />
                      )}
                    </button>
                  )}

                  <button
                    title="Copy"
                    className="action"
                    onClick={
                      handleCopy
                    }
                  >
                    {copied ? (
                      <Check
                        size={17}
                      />
                    ) : (
                      <Copy
                        size={17}
                      />
                    )}
                  </button>

                  <button
                    title="Download note as PDF"
                    aria-label="Download note as PDF"
                    className="action download-action"
                    onClick={handleDownloadPdf}
                  >
                    <Download size={17} />
                  </button>

                  <button
                    title="Delete"
                    className="action danger"
                    disabled={deleting}
                    onClick={() =>
                      handleDelete(
                        selectedNote
                      )
                    }
                  >
                    <Trash2
                      size={17}
                    />
                  </button>

                </div>

              </div>

              {/* ==================================
                  NOTE CONTENT
              ================================== */}

              <div className="note-content-area">

                {editing ? (
                  <textarea
                    className="note-editor"
                    value={editContent}
                    onChange={(event) =>
                      setEditContent(
                        event.target
                          .value
                      )
                    }
                  />
                ) : (
                  <article className="markdown-note">

                    <ReactMarkdown>
                      {
                        selectedNote.content
                      }
                    </ReactMarkdown>

                  </article>
                )}

              </div>

              {/* ==================================
                  TAGS
              ================================== */}

              {!editing &&
                selectedNote.tags
                  ?.length > 0 && (
                  <div className="note-tags">

                    <span>
                      TAGS
                    </span>

                    <div>
                      {selectedNote.tags.map(
                        (tag) => (
                          <span
                            key={tag}
                          >
                            #{tag}
                          </span>
                        )
                      )}
                    </div>

                  </div>
                )}

              {/* ==================================
                  FOOTER
              ================================== */}

              <div className="note-detail-footer">

                <span>
                  <BookOpen
                    size={15}
                  />

                  {
                    selectedNote.wordCount
                  }{" "}
                  words
                </span>

                <span>
                  Last updated{" "}
                  {formatDate(
                    selectedNote.updatedAt
                  )}
                </span>

              </div>

            </>
          )}

        </main>

      </section>

      {/* ====================================
          CREATE NOTE MODAL
      ==================================== */}

      {showCreateModal && (
        <div
          className="note-modal-overlay"
          onMouseDown={() =>
            !generating &&
            setShowCreateModal(
              false
            )
          }
        >

          <div
            className="note-modal"
            onMouseDown={(event) =>
              event.stopPropagation()
            }
          >

            <div className="modal-header">

              <div>

                <div className="modal-icon">
                  <Sparkles
                    size={21}
                  />
                </div>

                <h2>
                  Create AI Note
                </h2>

                <p>
                  Choose your subject,
                  language and topic.
                </p>

              </div>

              <button
                onClick={() =>
                  !generating &&
                  setShowCreateModal(
                    false
                  )
                }
                disabled={generating}
              >
                <X size={20} />
              </button>

            </div>

            <div className="modal-form">

              {/* CATEGORY */}

              <label>
                Category

                <select
                  value={category}
                  onChange={(event) =>
                    setCategory(
                      event.target
                        .value
                    )
                  }
                  disabled={generating}
                >
                  {CATEGORIES.map(
                    (item) => (
                      <option
                        key={item}
                        value={item}
                      >
                        {item}
                      </option>
                    )
                  )}
                </select>

              </label>

              {/* LANGUAGE */}

              <label>
                Language

                <select
                  value={language}
                  onChange={(event) =>
                    setLanguage(
                      event.target
                        .value
                    )
                  }
                  disabled={generating}
                >
                  {LANGUAGES.map(
                    (item) => (
                      <option
                        key={item}
                        value={item}
                      >
                        {item}
                      </option>
                    )
                  )}
                </select>

              </label>

              {/* TOPIC */}

              <label>
                Topic

                <input
                  type="text"
                  value={topic}
                  onChange={(event) =>
                    setTopic(
                      event.target
                        .value
                    )
                  }
                  onKeyDown={(event) => {
                    if (
                      event.key ===
                        "Enter" &&
                      !generating
                    ) {
                      handleGenerate();
                    }
                  }}
                  placeholder="e.g. React Hooks"
                  disabled={generating}
                  autoFocus
                />

              </label>

              <div className="topic-help">
                <Sparkles
                  size={15}
                />

                Example: Hooks,
                Promises, MongoDB
                Aggregation, Logistic
                Regression, Flutter
                Widgets, etc.
              </div>

            </div>

            <div className="modal-footer">

              <button
                className="cancel-button"
                onClick={() =>
                  setShowCreateModal(
                    false
                  )
                }
                disabled={generating}
              >
                Cancel
              </button>

              <button
                className="generate-button"
                onClick={
                  handleGenerate
                }
                disabled={
                  generating ||
                  !topic.trim()
                }
              >
                {generating ? (
                  <>
                    <Loader2
                      size={18}
                      className="spin"
                    />

                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles
                      size={18}
                    />

                    Generate Notes
                  </>
                )}
              </button>

            </div>

          </div>

        </div>
      )}

    </div>
  );
};

export default Notes;