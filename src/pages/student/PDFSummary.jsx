import React, {
  useEffect,
  useRef,
  useState,
} from "react";
import { jsPDF } from "jspdf";

import {
  Upload,
  FileText,
  Clock3,
  BookOpen,
  Eye,
  Trash2,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  Lightbulb,
  Tags,
  X,
  ChevronRight,
  RefreshCw,
  Search,
} from "lucide-react";

import {
  uploadPdf,
  getPdfSummaries,
  getPdfStats,
  deletePdf,
} from "../../services/pdfSummaryServices";

import "./PDFSummary.css";

/*
==================================================
HELPERS
==================================================
*/

const formatFileSize = (bytes = 0) => {
  if (!bytes) {
    return "0 KB";
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(
      bytes / 1024
    ).toFixed(1)} KB`;
  }

  return `${(
    bytes /
    (1024 * 1024)
  ).toFixed(1)} MB`;
};

const formatDate = (date) => {
  if (!date) {
    return "Just now";
  }

  return new Date(
    date
  ).toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
};

/*
==================================================
COMPONENT
==================================================
*/

const PDFSummary = () => {
  const fileInputRef =
    useRef(null);

  const [pdfs, setPdfs] =
    useState([]);

  const [librarySearch, setLibrarySearch] =
    useState("");

  const [stats, setStats] =
    useState({
      totalPdfs: 0,
      summarized: 0,
      processing: 0,
      pagesStudied: 0,
    });

  const [
    selectedPdf,
    setSelectedPdf,
  ] = useState(null);

  const [
    loading,
    setLoading,
  ] = useState(true);

  const [
    uploading,
    setUploading,
  ] = useState(false);

  const [
    deleting,
    setDeleting,
  ] = useState(false);

  const [
    dragActive,
    setDragActive,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  /*
  ==================================================
  LOAD DATA
  ==================================================
  */

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        pdfResponse,
        statsResponse,
      ] = await Promise.all([
        getPdfSummaries(),
        getPdfStats(),
      ]);

      const pdfList =
        pdfResponse?.pdfs || [];

      const serverStats =
        statsResponse?.stats || {};

      setPdfs(pdfList);

      setStats({
        totalPdfs:
          serverStats.totalPdfs || 0,

        summarized:
          serverStats.summarized || 0,

        processing:
          serverStats.processing || 0,

        pagesStudied:
          serverStats.pagesStudied || 0,
      });

      /*
      ----------------------------------------------
      KEEP SELECTED PDF
      ----------------------------------------------
      */

      if (selectedPdf) {
        const updatedSelected =
          pdfList.find(
            (pdf) =>
              String(pdf._id) ===
              String(
                selectedPdf._id
              )
          );

        setSelectedPdf(
          updatedSelected ||
            (pdfList.length
              ? pdfList[0]
              : null)
        );
      } else if (
        pdfList.length
      ) {
        setSelectedPdf(
          pdfList[0]
        );
      }
    } catch (err) {
      console.error(
        "PDF loading error:",
        err
      );

      setError(
        err.message ||
          "Failed to load PDF data."
      );
    } finally {
      setLoading(false);
    }
  };

  /*
  ==================================================
  INITIAL LOAD
  ==================================================
  */

  useEffect(() => {
    loadData();
  }, []);

  /*
  ==================================================
  UPLOAD
  ==================================================
  */

  const processFile = async (
    file
  ) => {
    if (!file) {
      return;
    }

    try {
      setUploading(true);
      setError("");

      const response =
        await uploadPdf(file);

      const uploadedPdf =
        response?.pdf;

      if (uploadedPdf) {
        setSelectedPdf(
          uploadedPdf
        );
      }

      await loadData();
    } catch (err) {
      console.error(
        "PDF upload error:",
        err
      );

      setError(
        err.message ||
          "Failed to process PDF."
      );
    } finally {
      setUploading(false);
    }
  };

  /*
  ==================================================
  FILE INPUT
  ==================================================
  */

  const handleFileChange = (
    event
  ) => {
    const file =
      event.target.files?.[0];

    if (file) {
      processFile(file);
    }

    event.target.value = "";
  };

  /*
  ==================================================
  OPEN FILE PICKER
  ==================================================
  */

  const openFilePicker = () => {
    if (uploading) {
      return;
    }

    fileInputRef.current?.click();
  };

  /*
  ==================================================
  DRAG EVENTS
  ==================================================
  */

  const handleDragOver = (
    event
  ) => {
    event.preventDefault();

    setDragActive(true);
  };

  const handleDragLeave = (
    event
  ) => {
    event.preventDefault();

    setDragActive(false);
  };

  const handleDrop = (
    event
  ) => {
    event.preventDefault();

    setDragActive(false);

    if (uploading) {
      return;
    }

    const file =
      event.dataTransfer.files?.[0];

    if (file) {
      processFile(file);
    }
  };

  /*
  ==================================================
  DELETE
  ==================================================
  */

  const handleDelete = async (
    pdf
  ) => {
    if (!pdf?._id) {
      return;
    }

    const confirmed =
      window.confirm(
        `Delete "${pdf.originalName}"?`
      );

    if (!confirmed) {
      return;
    }

    try {
      setDeleting(true);
      setError("");

      await deletePdf(
        pdf._id
      );

      setSelectedPdf(null);

      await loadData();
    } catch (err) {
      console.error(
        "Delete PDF error:",
        err
      );

      setError(
        err.message ||
          "Failed to delete PDF."
      );
    } finally {
      setDeleting(false);
    }
  };

  /*
  ==================================================
  DOWNLOAD AI SUMMARY
  ==================================================
  */

  const handleDownloadSummary = (pdf) => {
    if (!pdf || pdf.status !== "completed") return;

    // Build a real, readable PDF with consistent headings, wrapping and page breaks.
    const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    const margin = 18;
    const contentWidth = pageWidth - margin * 2;
    let y = 20;

    const safeText = (value) => String(value ?? "")
      .replace(/[•●▪■]/g, "-")
      .replace(/[—–]/g, "-")
      .replace(/[^\x00-\xFF]/g, " ")
      .trim();

    const ensureSpace = (height) => {
      if (y + height > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
    };

    const addWrappedText = (value, { size = 10, lineHeight = 5, color = [55, 65, 81], indent = 0 } = {}) => {
      const text = safeText(value);
      if (!text) return;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(size);
      doc.setTextColor(...color);
      const lines = doc.splitTextToSize(text, contentWidth - indent);
      ensureSpace(lines.length * lineHeight + 2);
      doc.text(lines, margin + indent, y);
      y += lines.length * lineHeight + 2;
    };

    const addSectionHeading = (heading) => {
      ensureSpace(13);
      y += 3;
      doc.setFillColor(243, 240, 255);
      doc.roundedRect(margin, y - 5, contentWidth, 9, 2, 2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(91, 53, 245);
      doc.text(heading, margin + 3, y + 1);
      y += 10;
    };

    // Header
    doc.setFillColor(91, 53, 245);
    doc.roundedRect(margin, y - 8, contentWidth, 25, 3, 3, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.setTextColor(255, 255, 255);
    doc.text("AI StudyMate", margin + 5, y + 1);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text("PDF Study Summary", margin + 5, y + 9);
    y += 25;

    addWrappedText(pdf.originalName || "Study material", { size: 14, lineHeight: 7, color: [23, 32, 51] });
    addWrappedText(`Pages: ${pdf.pages || "Not available"}    Generated: ${formatDate(pdf.createdAt)}`, { size: 9, lineHeight: 4, color: [107, 114, 128] });

    addSectionHeading("SUMMARY");
    addWrappedText(pdf.summary || "No summary available.", { size: 10, lineHeight: 5.2 });

    addSectionHeading("IMPORTANT POINTS");
    if (pdf.importantPoints?.length) {
      pdf.importantPoints.forEach((point, index) => {
        addWrappedText(`${index + 1}. ${point}`, { size: 10, lineHeight: 5, indent: 1 });
      });
    } else {
      addWrappedText("No important points available.");
    }

    addSectionHeading("KEY TOPICS");
    if (pdf.keyTopics?.length) {
      pdf.keyTopics.forEach((topic) => addWrappedText(`- ${topic}`, { size: 10, lineHeight: 5, indent: 1 }));
    } else {
      addWrappedText("No key topics available.");
    }

    // Add a small footer on every page.
    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setDrawColor(229, 231, 235);
      doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(130, 140, 155);
      doc.text("Generated by AI StudyMate", margin, pageHeight - 7);
      doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: "right" });
    }

    const safeName = (pdf.originalName || "pdf-summary")
      .replace(/\.pdf$/i, "")
      .replace(/[^a-z0-9-_ ]/gi, "")
      .trim() || "pdf-summary";
    doc.save(`${safeName}-summary.pdf`);
  };

  /*
  ==================================================
  STATUS
  ==================================================
  */

  const getStatus = (
    status
  ) => {
    if (
      status ===
      "completed"
    ) {
      return {
        text: "Completed",
        className:
          "pdf-status completed",
        icon: (
          <CheckCircle2
            size={13}
          />
        ),
      };
    }

    if (
      status ===
      "processing"
    ) {
      return {
        text: "Processing",
        className:
          "pdf-status processing",
        icon: (
          <Loader2
            size={13}
            className="spin"
          />
        ),
      };
    }

    return {
      text: "Failed",
      className:
        "pdf-status failed",
      icon: (
        <AlertCircle
          size={13}
        />
      ),
    };
  };

  /*
  ==================================================
  RENDER
  ==================================================
  */

  return (
    <div className="pdf-page">
      <div className="pdf-container">

        {/* ======================================
            HEADER
        ====================================== */}

        <div className="pdf-header">
          <div>
            <div className="pdf-eyebrow">
              <span className="eyebrow-icon">
                <Sparkles size={15} />
              </span>

              AI POWERED LEARNING
            </div>

            <h1>
              AI PDF Summary
            </h1>

            <p>
              Upload your study materials
              and let AI turn long PDFs into
              clear, easy-to-understand
              summaries.
            </p>
          </div>

          <button
            className="upload-top-btn"
            onClick={
              openFilePicker
            }
            disabled={uploading}
          >
            {uploading ? (
              <>
                <Loader2
                  size={17}
                  className="spin"
                />

                Analyzing...
              </>
            ) : (
              <>
                <Upload size={17} />

                Upload PDF
              </>
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={
              handleFileChange
            }
            hidden
          />
        </div>

        {/* ======================================
            ERROR
        ====================================== */}

        {error && (
          <div className="pdf-error">
            <AlertCircle
              size={18}
            />

            <span>
              {error}
            </span>

            <button
              onClick={() =>
                setError("")
              }
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* ======================================
            STATS
        ====================================== */}

        <div className="pdf-stats">

          <div className="stat-card">
            <div>
              <span>
                Total PDFs
              </span>

              <strong>
                {stats.totalPdfs}
              </strong>
            </div>

            <div className="stat-icon">
              <FileText
                size={21}
              />
            </div>
          </div>

          <div className="stat-card">
            <div>
              <span>
                Summarized
              </span>

              <strong>
                {stats.summarized}
              </strong>
            </div>

            <div className="stat-icon">
              <CheckCircle2
                size={21}
              />
            </div>
          </div>

          <div className="stat-card">
            <div>
              <span>
                Processing
              </span>

              <strong>
                {stats.processing}
              </strong>
            </div>

            <div className="stat-icon">
              <Clock3
                size={21}
              />
            </div>
          </div>

          <div className="stat-card">
            <div>
              <span>
                Pages Studied
              </span>

              <strong>
                {stats.pagesStudied}
              </strong>
            </div>

            <div className="stat-icon">
              <BookOpen
                size={21}
              />
            </div>
          </div>

        </div>

        {/* ======================================
            UPLOAD AREA
        ====================================== */}

        <div
          className={`pdf-upload-box ${
            dragActive
              ? "drag-active"
              : ""
          }`}
          onDragOver={
            handleDragOver
          }
          onDragLeave={
            handleDragLeave
          }
          onDrop={
            handleDrop
          }
        >
          <div className="upload-big-icon">
            {uploading ? (
              <Loader2
                size={30}
                className="spin"
              />
            ) : (
              <Upload
                size={30}
              />
            )}
          </div>

          <h3>
            {uploading
              ? "AI is analyzing your PDF..."
              : dragActive
              ? "Drop your PDF here"
              : "Drop your PDF here"}
          </h3>

          <p>
            {uploading
              ? "Reading document, extracting important concepts and generating summary."
              : "or choose a file from your computer"}
          </p>

          {!uploading && (
            <button
              className="browse-btn"
              onClick={
                openFilePicker
              }
            >
              Browse PDF
            </button>
          )}

          <small>
            Supported format: PDF •
            Maximum size: 20 MB
          </small>
        </div>

        {/* ======================================
            MAIN CONTENT
        ====================================== */}

        <div className="pdf-content">

          {/* ====================================
              PDF LIBRARY
          ==================================== */}

          <div className="pdf-library">

            <div className="section-heading">
              <div>
                <span>
                  YOUR DOCUMENTS
                </span>

                <h2>
                  PDF Library
                </h2>
              </div>

              <div className="pdf-count">
                {pdfs.length} PDFs
              </div>
            </div>

            <div className="library-toolbar">
              <div className="library-search">
                <Search size={16} />
                <input
                  type="search"
                  value={librarySearch}
                  onChange={(event) => setLibrarySearch(event.target.value)}
                  placeholder="Search your PDFs..."
                  aria-label="Search PDF library"
                />
                {librarySearch && (
                  <button type="button" onClick={() => setLibrarySearch("")} aria-label="Clear search">
                    <X size={14} />
                  </button>
                )}
              </div>
              <span className="library-hint">Your study materials</span>
            </div>

            <div className="library-list">

              {loading ? (
                <div className="empty-state">
                  <Loader2
                    size={28}
                    className="spin"
                  />

                  <p>
                    Loading your PDFs...
                  </p>
                </div>
              ) : pdfs.length === 0 ? (
                <div className="empty-state">
                  <FileText
                    size={34}
                  />

                  <h3>
                    No PDFs yet
                  </h3>

                  <p>
                    Upload your first
                    study material to
                    generate an AI
                    summary.
                  </p>
                </div>
              ) : (
                pdfs
                  .filter((pdf) =>
                    (pdf.originalName || "")
                      .toLowerCase()
                      .includes(librarySearch.trim().toLowerCase())
                  )
                  .map(
                  (pdf) => {
                    const status =
                      getStatus(
                        pdf.status
                      );

                    const active =
                      selectedPdf &&
                      String(
                        selectedPdf._id
                      ) ===
                        String(
                          pdf._id
                        );

                    return (
                      <button
                        key={
                          pdf._id
                        }
                        className={`pdf-item ${
                          active
                            ? "active"
                            : ""
                        }`}
                        onClick={() =>
                          setSelectedPdf(
                            pdf
                          )
                        }
                      >
                        <div className="pdf-item-icon">
                          <FileText
                            size={19}
                          />
                        </div>

                        <div className="pdf-item-info">
                          <strong>
                            {
                              pdf.originalName
                            }
                          </strong>

                          <span>
                            {formatFileSize(
                              pdf.fileSize
                            )}

                            {" • "}

                            {pdf.pages ||
                              "--"}{" "}
                            pages
                          </span>

                          <div
                            className={
                              status.className
                            }
                          >
                            {
                              status.icon
                            }

                            {
                              status.text
                            }
                          </div>
                        </div>

                        <ChevronRight
                          size={17}
                        />
                      </button>
                    );
                  }
                )
              )}

              {!loading && pdfs.length > 0 &&
                !pdfs.some((pdf) =>
                  (pdf.originalName || "")
                    .toLowerCase()
                    .includes(librarySearch.trim().toLowerCase())
                ) && (
                  <div className="library-no-results">
                    <Search size={22} />
                    <strong>No matching PDFs</strong>
                    <span>Try another file name.</span>
                  </div>
                )}

            </div>
          </div>

          {/* ====================================
              DETAIL
          ==================================== */}

          <div className="pdf-detail">

            {selectedPdf ? (
              <>
                {/* DETAIL HEADER */}

                <div className="detail-header">

                  <div className="detail-file">
                    <div className="detail-file-icon">
                      <FileText
                        size={21}
                      />
                    </div>

                    <div>
                      <h2>
                        {
                          selectedPdf.originalName
                        }
                      </h2>

                      <p>
                        {
                          formatFileSize(
                            selectedPdf.fileSize
                          )
                        }

                        {" • "}

                        {
                          selectedPdf.pages ||
                            "--"
                        }{" "}
                        pages

                        {" • "}

                        {
                          formatDate(
                            selectedPdf.createdAt
                          )
                        }
                      </p>
                    </div>
                  </div>

                  <div className="detail-actions">

                    <button
                      title="Preview"
                      onClick={() =>
                        alert(
                          "PDF preview can be connected to browser PDF viewer."
                        )
                      }
                    >
                      <Eye
                        size={17}
                      />
                    </button>

                    <button
                      title="Delete"
                      disabled={
                        deleting
                      }
                      onClick={() =>
                        handleDelete(
                          selectedPdf
                        )
                      }
                    >
                      {deleting ? (
                        <Loader2
                          size={17}
                          className="spin"
                        />
                      ) : (
                        <Trash2
                          size={17}
                        />
                      )}
                    </button>

                  </div>
                </div>

                {/* PROCESSING */}

                {selectedPdf.status ===
                  "processing" && (
                  <div className="processing-box">
                    <Loader2
                      size={22}
                      className="spin"
                    />

                    <div>
                      <strong>
                        AI is analyzing this PDF
                      </strong>

                      <p>
                        Extracting content and
                        generating important
                        points...
                      </p>
                    </div>
                  </div>
                )}

                {/* FAILED */}

                {selectedPdf.status ===
                  "failed" && (
                  <div className="failed-box">
                    <AlertCircle
                      size={22}
                    />

                    <div>
                      <strong>
                        PDF processing failed
                      </strong>

                      <p>
                        {
                          selectedPdf.errorMessage ||
                          "Something went wrong while processing this PDF."
                        }
                      </p>
                    </div>
                  </div>
                )}

                {/* SUMMARY */}

                {selectedPdf.status ===
                  "completed" && (
                  <div className="summary-content">

                    {/* AI SUMMARY */}

                    <section className="summary-card main-summary">

                      <div className="summary-heading-row">
                        <div className="summary-title">
                          <div className="summary-title-icon">
                            <Sparkles size={18} />
                          </div>

                          <div>
                            <span>AI GENERATED</span>
                            <h3>Summary</h3>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="download-summary-btn"
                          onClick={() => handleDownloadSummary(selectedPdf)}
                          title="Download AI summary as a PDF file"
                        >
                          <Download size={16} />
                          <span>Download Summary</span>
                        </button>
                      </div>

                      <p className="summary-text">
                        {
                          selectedPdf.summary ||
                          "No summary available."
                        }
                      </p>

                    </section>

                    {/* IMPORTANT POINTS */}

                    <section className="summary-card">

                      <div className="summary-title">
                        <div className="summary-title-icon yellow">
                          <Lightbulb
                            size={18}
                          />
                        </div>

                        <div>
                          <span>
                            STUDY SMART
                          </span>

                          <h3>
                            Important Points
                          </h3>
                        </div>
                      </div>

                      {selectedPdf
                        .importantPoints
                        ?.length ? (
                        <div className="important-list">
                          {selectedPdf.importantPoints.map(
                            (
                              point,
                              index
                            ) => (
                              <div
                                className="important-point"
                                key={
                                  index
                                }
                              >
                                <div className="point-number">
                                  {index +
                                    1}
                                </div>

                                <p>
                                  {
                                    point
                                  }
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      ) : (
                        <p className="no-data">
                          No important points
                          were generated.
                        </p>
                      )}

                    </section>

                    {/* KEY TOPICS */}

                    <section className="summary-card">

                      <div className="summary-title">
                        <div className="summary-title-icon purple">
                          <Tags
                            size={18}
                          />
                        </div>

                        <div>
                          <span>
                            DOCUMENT OVERVIEW
                          </span>

                          <h3>
                            Key Topics
                          </h3>
                        </div>
                      </div>

                      {selectedPdf
                        .keyTopics
                        ?.length ? (
                        <div className="topics">
                          {selectedPdf.keyTopics.map(
                            (
                              topic,
                              index
                            ) => (
                              <span
                                key={
                                  index
                                }
                              >
                                {
                                  topic
                                }
                              </span>
                            )
                          )}
                        </div>
                      ) : (
                        <p className="no-data">
                          No key topics
                          available.
                        </p>
                      )}

                    </section>

                    {/* DOCUMENT INFO */}

                    <section className="document-info">

                      <div>
                        <span>
                          Document
                        </span>

                        <strong>
                          PDF
                        </strong>
                      </div>

                      <div>
                        <span>
                          Pages
                        </span>

                        <strong>
                          {
                            selectedPdf.pages ||
                              "--"
                          }
                        </strong>
                      </div>

                      <div>
                        <span>
                          Status
                        </span>

                        <strong className="ready">
                          Ready
                        </strong>
                      </div>

                    </section>

                  </div>
                )}

              </>
            ) : (
              <div className="detail-empty">

                <div className="empty-detail-icon">
                  <FileText
                    size={40}
                  />
                </div>

                <h2>
                  Select a PDF
                </h2>

                <p>
                  Choose a document from
                  your PDF Library to view
                  its AI-generated summary.
                </p>

                <button
                  onClick={
                    openFilePicker
                  }
                >
                  <Upload
                    size={17}
                  />

                  Upload PDF
                </button>

              </div>
            )}

          </div>

        </div>

      </div>
    </div>
  );
};

export default PDFSummary;