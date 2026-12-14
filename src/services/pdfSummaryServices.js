import { auth } from "../config/firebase";

const API_URL = "http://localhost:5000/api/pdf-summary";

/* =========================================================
   GET FIREBASE AUTH TOKEN
========================================================= */

const getAuthToken = async () => {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Please login first to use AI PDF Summary.");
  }

  try {
    const token = await user.getIdToken(true);

    if (!token) {
      throw new Error("Authentication token not available.");
    }

    return token;
  } catch (error) {
    console.error("Firebase Token Error:", error);

    throw new Error(
      "Authentication failed. Please login again."
    );
  }
};

/* =========================================================
   ERROR MESSAGE HELPER
========================================================= */

const getErrorMessage = (data, defaultMessage) => {
  if (
    data &&
    typeof data.message === "string" &&
    data.message.trim()
  ) {
    return data.message;
  }

  return defaultMessage;
};

/* =========================================================
   UPLOAD PDF + AI SUMMARY
========================================================= */

export const uploadPdf = async (file, onProgress = null) => {
  if (!file) {
    throw new Error("Please select a PDF file.");
  }

  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    throw new Error("Only PDF files are allowed.");
  }

  const MAX_FILE_SIZE = 20 * 1024 * 1024;

  if (file.size > MAX_FILE_SIZE) {
    throw new Error("PDF size must be less than 20 MB.");
  }

  const token = await getAuthToken();

  const formData = new FormData();

  formData.append("pdf", file);

  if (typeof onProgress === "function") {
    onProgress(10);
  }

  const response = await fetch(`${API_URL}/upload`, {
    method: "POST",

    headers: {
      Authorization: `Bearer ${token}`,
    },

    body: formData,
  });

  if (typeof onProgress === "function") {
    onProgress(70);
  }

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        "Failed to upload and summarize PDF."
      )
    );
  }

  if (typeof onProgress === "function") {
    onProgress(100);
  }

  console.log(
    "PDF uploaded and summarized successfully."
  );

  return data;
};

/* =========================================================
   GET ALL PDF SUMMARIES
========================================================= */

export const getPdfSummaries = async () => {
  const token = await getAuthToken();

  const response = await fetch(API_URL, {
    method: "GET",

    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        "Failed to load PDF library."
      )
    );
  }

  return data;
};

/* =========================================================
   GET PDF STATISTICS
========================================================= */

export const getPdfStats = async () => {
  const token = await getAuthToken();

  const response = await fetch(`${API_URL}/stats`, {
    method: "GET",

    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        "Failed to load PDF statistics."
      )
    );
  }

  return data;
};

/* =========================================================
   GET SINGLE PDF SUMMARY
========================================================= */

export const getPdfSummary = async (pdfId) => {
  if (!pdfId) {
    throw new Error("PDF ID is required.");
  }

  const token = await getAuthToken();

  const response = await fetch(
    `${API_URL}/${pdfId}`,
    {
      method: "GET",

      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    }
  );

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        "Failed to load PDF summary."
      )
    );
  }

  return data;
};

/* =========================================================
   DELETE PDF
========================================================= */

export const deletePdf = async (pdfId) => {
  if (!pdfId) {
    throw new Error("PDF ID is required.");
  }

  const token = await getAuthToken();

  const response = await fetch(
    `${API_URL}/${pdfId}`,
    {
      method: "DELETE",

      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    }
  );

  let data = {};

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      getErrorMessage(
        data,
        "Failed to delete PDF."
      )
    );
  }

  console.log("PDF deleted successfully.");

  return data;
};

/* =========================================================
   REFRESH PDF DATA
========================================================= */

export const refreshPdfData = async () => {
  const [pdfResponse, statsResponse] =
    await Promise.all([
      getPdfSummaries(),
      getPdfStats(),
    ]);

  return {
    pdfs: pdfResponse?.pdfs || [],

    stats:
      statsResponse?.stats || {
        totalPdfs: 0,
        summarized: 0,
        processing: 0,
        pagesStudied: 0,
      },
  };
};