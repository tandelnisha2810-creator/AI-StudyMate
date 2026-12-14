import Chat from "../models/Chat.js";
import { generateAIResponse } from "../services/groqService.js";

/*
==================================================
CREATE CHAT
==================================================
*/

export const createChat = async (req, res) => {
  try {
    const userId = req.user.uid;

    const title =
      req.body?.title?.trim() || "New Conversation";

    const chat = await Chat.create({
      userId,
      title,
      messages: [],
    });

    console.log("======================================");
    console.log("NEW CHAT CREATED SUCCESSFULLY");
    console.log("Chat ID:", chat._id.toString());
    console.log("User ID:", chat.userId);
    console.log("Title:", chat.title);
    console.log("======================================");

    return res.status(201).json({
      success: true,
      message: "Chat created successfully.",
      chat,
    });
  } catch (error) {
    console.error("Create Chat Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create chat.",
    });
  }
};

/*
==================================================
GET ALL CHATS
==================================================
*/

export const getChats = async (req, res) => {
  try {
    const userId = req.user.uid;

    const chats = await Chat.find({
      userId,
    })
      .select("_id userId title messages createdAt updatedAt")
      .sort({ updatedAt: -1 })
      .lean();

    const formattedChats = chats.map((chat) => {
      const lastMessage =
        chat.messages?.[chat.messages.length - 1];

      return {
        id: chat._id,
        title: chat.title,
        preview: lastMessage?.content
          ? lastMessage.content.slice(0, 60)
          : "Start a new conversation...",
        time: chat.updatedAt,
      };
    });

    return res.status(200).json({
      success: true,
      chats: formattedChats,
    });
  } catch (error) {
    console.error("Get Chats Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load chats.",
    });
  }
};

/*
==================================================
GET SINGLE CHAT
==================================================
*/

export const getChat = async (req, res) => {
  try {
    const userId = req.user.uid;
    const { chatId } = req.params;

    const chat = await Chat.findOne({
      _id: chatId,
      userId,
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: "Chat not found.",
      });
    }

    return res.status(200).json({
      success: true,
      chat,
    });
  } catch (error) {
    console.error("Get Chat Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load chat.",
    });
  }
};

/*
==================================================
SEND MESSAGE
==================================================
*/

export const sendMessage = async (req, res) => {
  try {
    const userId = req.user.uid;
    const { chatId, message } = req.body;

    if (!chatId) {
      return res.status(400).json({
        success: false,
        message: "Chat ID is required.",
      });
    }

    if (!message || !message.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message cannot be empty.",
      });
    }

    const cleanMessage = message.trim();

    if (cleanMessage.length > 10000) {
      return res.status(400).json({
        success: false,
        message: "Message is too long.",
      });
    }

    /*
    ----------------------------------------------
    Find chat belonging to logged-in user
    ----------------------------------------------
    */

    const chat = await Chat.findOne({
      _id: chatId,
      userId,
    });

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: "Chat not found.",
      });
    }

    /*
    ----------------------------------------------
    Add user message
    ----------------------------------------------
    */

    chat.messages.push({
      role: "user",
      content: cleanMessage,
    });

    /*
    ----------------------------------------------
    Prepare conversation for Groq
    ----------------------------------------------
    */

    const aiMessages = chat.messages.map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    /*
    ----------------------------------------------
    Generate REAL AI response
    ----------------------------------------------
    */

    const aiResponse =
      await generateAIResponse(aiMessages);

    /*
    ----------------------------------------------
    Save AI response
    ----------------------------------------------
    */

    chat.messages.push({
      role: "assistant",
      content: aiResponse,
    });

    /*
    ----------------------------------------------
    Automatic title
    ----------------------------------------------
    */

    if (
      !chat.title ||
      chat.title === "New Conversation"
    ) {
      chat.title = cleanMessage.slice(0, 60);
    }

    /*
    ----------------------------------------------
    SAVE CHAT TO MONGODB
    ----------------------------------------------
    */

    await chat.save();

    console.log("======================================");
    console.log("CHAT SAVED SUCCESSFULLY");
    console.log("Chat ID:", chat._id.toString());
    console.log("User ID:", chat.userId);
    console.log("Title:", chat.title);
    console.log("Messages:", chat.messages.length);
    console.log("======================================");

    const lastTwoMessages =
      chat.messages.slice(-2);

    return res.status(200).json({
      success: true,
      message:
        "AI response generated successfully.",

      userMessage: lastTwoMessages[0],

      assistantMessage: lastTwoMessages[1],

      chat: {
        _id: chat._id,
        title: chat.title,
        updatedAt: chat.updatedAt,
      },
    });
  } catch (error) {
    console.error("Send Message Error:", error);

    return res.status(500).json({
      success: false,
      message:
        error.message ||
        "Failed to generate AI response.",
    });
  }
};

/*
==================================================
RENAME CHAT
==================================================
*/

export const renameChat = async (req, res) => {
  try {
    const userId = req.user.uid;
    const { chatId } = req.params;

    const title = req.body?.title?.trim();

    if (!title) {
      return res.status(400).json({
        success: false,
        message: "Chat title is required.",
      });
    }

    const chat = await Chat.findOneAndUpdate(
      {
        _id: chatId,
        userId,
      },
      {
        $set: {
          title: title.slice(0, 100),
        },
      },
      {
        new: true,
      }
    );

    if (!chat) {
      return res.status(404).json({
        success: false,
        message: "Chat not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Chat renamed successfully.",
      chat,
    });
  } catch (error) {
    console.error("Rename Chat Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to rename chat.",
    });
  }
};

/*
==================================================
DELETE CHAT
==================================================
*/

export const deleteChat = async (req, res) => {
  try {
    const userId = req.user.uid;
    const { chatId } = req.params;

    const deletedChat =
      await Chat.findOneAndDelete({
        _id: chatId,
        userId,
      });

    if (!deletedChat) {
      return res.status(404).json({
        success: false,
        message: "Chat not found.",
      });
    }

    console.log("======================================");
    console.log("CHAT DELETED");
    console.log("Chat ID:", chatId);
    console.log("======================================");

    return res.status(200).json({
      success: true,
      message: "Chat deleted successfully.",
    });
  } catch (error) {
    console.error("Delete Chat Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete chat.",
    });
  }
};