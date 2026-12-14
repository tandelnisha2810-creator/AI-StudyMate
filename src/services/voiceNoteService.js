import { auth } from "../config/firebase";


// ============================================================
// API URL
// ============================================================

const API_URL =
  "http://localhost:5000/api/voice-notes";


// ============================================================
// GET FIREBASE TOKEN
// ============================================================

const getAuthToken = async () => {

  const user =
    auth.currentUser;


  if (!user) {

    throw new Error(
      "Please login first."
    );
  }


  const token =
    await user.getIdToken(true);


  if (!token) {

    throw new Error(
      "Authentication token not available."
    );
  }


  return token;
};


// ============================================================
// GET VOICE NOTES
// ============================================================

export const getVoiceNotes =
  async () => {

    const token =
      await getAuthToken();


    const response =
      await fetch(
        API_URL,
        {
          method: "GET",

          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to load voice notes."
      );
    }


    return data;
  };


// ============================================================
// GET STATS
// ============================================================

export const getVoiceNoteStats =
  async () => {

    const token =
      await getAuthToken();


    const response =
      await fetch(
        `${API_URL}/stats`,
        {
          method: "GET",

          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to load voice statistics."
      );
    }


    return data;
  };


// ============================================================
// UPLOAD VOICE
// ============================================================

export const uploadVoiceNote =
  async ({
    blob,
    title,
    category,
    duration,
    language,
  }) => {

    const token =
      await getAuthToken();


    const formData =
      new FormData();


    formData.append(
      "audio",
      blob,
      `voice-${Date.now()}.webm`
    );


    formData.append(
      "title",
      title ||
        "Voice Question"
    );


    formData.append(
      "category",
      category ||
        "Other"
    );


    formData.append(
      "duration",
      String(
        duration || 0
      )
    );


    if (language) {

      formData.append(
        "language",
        language
      );
    }


    const response =
      await fetch(
        `${API_URL}/upload`,
        {
          method: "POST",

          headers: {
            Authorization:
              `Bearer ${token}`,
          },

          body: formData,
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to process voice."
      );
    }


    return data;
  };


// ============================================================
// RENAME
// ============================================================

export const renameVoiceNote =
  async (
    voiceNoteId,
    title
  ) => {

    const token =
      await getAuthToken();


    const response =
      await fetch(
        `${API_URL}/${voiceNoteId}/rename`,
        {
          method: "PATCH",

          headers: {
            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            title,
          }),
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to rename."
      );
    }


    return data;
  };


// ============================================================
// FAVORITE
// ============================================================

export const toggleVoiceFavorite =
  async (
    voiceNoteId
  ) => {

    const token =
      await getAuthToken();


    const response =
      await fetch(
        `${API_URL}/${voiceNoteId}/favorite`,
        {
          method: "PATCH",

          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to update favorite."
      );
    }


    return data;
  };


// ============================================================
// PIN
// ============================================================

export const toggleVoicePin =
  async (
    voiceNoteId
  ) => {

    const token =
      await getAuthToken();


    const response =
      await fetch(
        `${API_URL}/${voiceNoteId}/pin`,
        {
          method: "PATCH",

          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to update pin."
      );
    }


    return data;
  };


// ============================================================
// LISTENING TIME
// ============================================================

export const updateListeningTime =
  async (
    voiceNoteId,
    seconds
  ) => {

    const token =
      await getAuthToken();


    const response =
      await fetch(
        `${API_URL}/${voiceNoteId}/listening`,
        {
          method: "PATCH",

          headers: {
            "Content-Type":
              "application/json",

            Authorization:
              `Bearer ${token}`,
          },

          body: JSON.stringify({
            seconds,
          }),
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to update listening time."
      );
    }


    return data;
  };


// ============================================================
// DELETE
// ============================================================

export const deleteVoiceNote =
  async (
    voiceNoteId
  ) => {

    const token =
      await getAuthToken();


    const response =
      await fetch(
        `${API_URL}/${voiceNoteId}`,
        {
          method: "DELETE",

          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );


    const data =
      await response.json();


    if (!response.ok) {

      throw new Error(
        data?.message ||
        "Failed to delete voice note."
      );
    }


    return data;
  };