import { auth } from "../config/firebase";

const API_URL = "http://localhost:5000/api/chat";

/*
==================================================
GET FIREBASE ID TOKEN
==================================================
*/

const getAuthToken = async () => {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("Please login first.");
  }

const token = await user.getIdToken(true);

  if (!token) {
    throw new Error("Authentication token not available.");
  }

  return token;
};


/*
==================================================
COMMON API REQUEST
==================================================
*/

const apiRequest = async (url, options = {}) => {
  const token = await getAuthToken();

  const response = await fetch(url, {
    ...options,

    headers: {
      "Content-Type": "application/json",

      Authorization: `Bearer ${token}`,

      ...(options.headers || {}),
    },
  });

  let data;

  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(
      data.message || "Something went wrong. Please try again."
    );
  }

  return data;
};


/*
==================================================
CREATE NEW CHAT
==================================================
*/

export const createChat = async (
  title = "New Conversation"
) => {
  try {
    const data = await apiRequest(API_URL, {
      method: "POST",

      body: JSON.stringify({
        title,
      }),
    });

    return data;
  } catch (error) {
    console.error("Create Chat Error:", error);

    throw error;
  }
};


/*
==================================================
GET ALL CHATS
==================================================
*/

export const getChats = async () => {
  try {
    const data = await apiRequest(API_URL, {
      method: "GET",
    });

    return data;
  } catch (error) {
    console.error("Get Chats Error:", error);

    throw error;
  }
};


/*
==================================================
GET SINGLE CHAT
==================================================
*/

export const getChat = async (chatId) => {
  try {
    if (!chatId) {
      throw new Error("Chat ID is required.");
    }

    const data = await apiRequest(
      `${API_URL}/${chatId}`,
      {
        method: "GET",
      }
    );

    return data;
  } catch (error) {
    console.error("Get Chat Error:", error);

    throw error;
  }
};


/*
==================================================
SEND MESSAGE TO AI
==================================================
*/

export const sendChatMessage = async (
  chatId,
  message
) => {
  try {
    if (!chatId) {
      throw new Error("Chat ID is required.");
    }

    if (!message || !message.trim()) {
      throw new Error("Message cannot be empty.");
    }

    const data = await apiRequest(
      `${API_URL}/message`,
      {
        method: "POST",

        body: JSON.stringify({
          chatId,
          message: message.trim(),
        }),
      }
    );

    return data;
  } catch (error) {
    console.error("Send Message Error:", error);

    throw error;
  }
};


/*
==================================================
RENAME CHAT
==================================================
*/

export const renameChat = async (
  chatId,
  title
) => {
  try {
    if (!chatId) {
      throw new Error("Chat ID is required.");
    }

    if (!title || !title.trim()) {
      throw new Error("Chat title cannot be empty.");
    }

    const data = await apiRequest(
      `${API_URL}/${chatId}`,
      {
        method: "PATCH",

        body: JSON.stringify({
          title: title.trim(),
        }),
      }
    );

    return data;
  } catch (error) {
    console.error("Rename Chat Error:", error);

    throw error;
  }
};


/*
==================================================
DELETE CHAT
==================================================
*/

export const deleteChat = async (chatId) => {
  try {
    if (!chatId) {
      throw new Error("Chat ID is required.");
    }

    const data = await apiRequest(
      `${API_URL}/${chatId}`,
      {
        method: "DELETE",
      }
    );

    return data;
  } catch (error) {
    console.error("Delete Chat Error:", error);

    throw error;
  }
};