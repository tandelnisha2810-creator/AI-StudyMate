import { auth } from "../config/firebase";

// ==========================================
// API URL
// ==========================================

const API_URL =
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000";

// ==========================================
// GET FIREBASE TOKEN
// ==========================================

const getAuthToken = async () => {
  const user = auth.currentUser;

  if (!user) {
    throw new Error(
      "Please login first."
    );
  }

  try {
    const token =
      await user.getIdToken(true);

    if (!token) {
      throw new Error(
        "Authentication token not available."
      );
    }

    return token;
  } catch (error) {
    console.error(
      "Firebase Token Error:",
      error
    );

    throw new Error(
      "Authentication failed. Please login again."
    );
  }
};

// ==========================================
// COMMON API REQUEST
// ==========================================

const apiRequest = async (
  endpoint,
  options = {}
) => {
  const token =
    await getAuthToken();

  const response =
    await fetch(
      `${API_URL}/api/notes${endpoint}`,
      {
        ...options,

        headers: {
          "Content-Type":
            "application/json",

          Authorization:
            `Bearer ${token}`,

          ...(options.headers || {}),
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
      data?.message ||
        "Something went wrong."
    );
  }

  return data;
};

// ==========================================
// GENERATE AI NOTE
// ==========================================

export const generateNote = async ({
  category,
  language,
  topic,
}) => {
  return await apiRequest(
    "/generate",
    {
      method: "POST",

      body: JSON.stringify({
        category,
        language,
        topic,
      }),
    }
  );
};

// ==========================================
// GET ALL NOTES
// ==========================================

export const getNotes = async () => {
  return await apiRequest(
    "",
    {
      method: "GET",
    }
  );
};

// ==========================================
// GET NOTE STATS
// ==========================================

export const getNoteStats =
  async () => {
    return await apiRequest(
      "/stats",
      {
        method: "GET",
      }
    );
  };

// ==========================================
// GET SINGLE NOTE
// ==========================================

export const getNote = async (
  noteId
) => {
  if (!noteId) {
    throw new Error(
      "Note ID is required."
    );
  }

  return await apiRequest(
    `/${noteId}`,
    {
      method: "GET",
    }
  );
};

// ==========================================
// UPDATE NOTE
// ==========================================

export const updateNote = async (
  noteId,
  noteData
) => {
  if (!noteId) {
    throw new Error(
      "Note ID is required."
    );
  }

  return await apiRequest(
    `/${noteId}`,
    {
      method: "PUT",

      body: JSON.stringify(
        noteData
      ),
    }
  );
};

// ==========================================
// TOGGLE PIN
// ==========================================

export const toggleNotePin =
  async (noteId) => {
    if (!noteId) {
      throw new Error(
        "Note ID is required."
      );
    }

    return await apiRequest(
      `/${noteId}/pin`,
      {
        method: "PATCH",
      }
    );
  };

// ==========================================
// TOGGLE FAVORITE
// ==========================================

export const toggleNoteFavorite =
  async (noteId) => {
    if (!noteId) {
      throw new Error(
        "Note ID is required."
      );
    }

    return await apiRequest(
      `/${noteId}/favorite`,
      {
        method: "PATCH",
      }
    );
  };

// ==========================================
// DELETE NOTE
// ==========================================

export const deleteNote = async (
  noteId
) => {
  if (!noteId) {
    throw new Error(
      "Note ID is required."
    );
  }

  return await apiRequest(
    `/${noteId}`,
    {
      method: "DELETE",
    }
  );
};

// ==========================================
// REFRESH ALL DATA
// ==========================================

export const refreshNotesData =
  async () => {
    const [
      notesResponse,
      statsResponse,
    ] = await Promise.all([
      getNotes(),
      getNoteStats(),
    ]);

    return {
      notes:
        notesResponse?.notes ||
        [],

      stats:
        statsResponse?.stats || {
          totalNotes: 0,
          pinned: 0,
          favorites: 0,
          wordsWritten: 0,
        },
    };
  };