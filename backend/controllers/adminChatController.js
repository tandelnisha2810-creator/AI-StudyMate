import mongoose from "mongoose";
import Chat from "../models/Chat.js";
import User from "../models/User.js";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;
const ACTIVE_DAYS = 30;
const ADMIN_ROLES = ["admin", "Admin", "ADMIN"];

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePositiveInt(value, fallback, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

function getConversationSpanMinutes(messages = []) {
  const dates = messages
    .map((message) => message?.createdAt ? new Date(message.createdAt).getTime() : NaN)
    .filter((time) => Number.isFinite(time));

  if (dates.length < 2) return null;
  const minutes = (Math.max(...dates) - Math.min(...dates)) / 60000;
  return Number.isFinite(minutes) && minutes >= 0 ? Math.round(minutes) : null;
}

function safeDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * GET /api/admin/chats?page=1&limit=10&search=
 * Returns system-wide aggregate stats and paginated conversation metadata.
 * Message bodies are deliberately excluded from the list response.
 */
export async function getAdminChats(req, res) {
  try {
    const page = parsePositiveInt(req.query.page, 1);
    const limit = parsePositiveInt(req.query.limit, DEFAULT_LIMIT, MAX_LIMIT);
    const search = String(req.query.search || "").trim().slice(0, 100);
    const activeSince = new Date(Date.now() - ACTIVE_DAYS * 24 * 60 * 60 * 1000);

    let filter = {};
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      const matchingUsers = await User.find({
        $or: [{ name: regex }, { email: regex }],
      })
        .select("firebaseUID")
        .lean();

      const matchingUIDs = matchingUsers
        .map((user) => String(user.firebaseUID || ""))
        .filter(Boolean);

      filter = {
        $or: [
          { title: regex },
          { userId: regex },
          { userId: { $in: matchingUIDs } },
        ],
      };
    }

    const messageCountRows = await Chat.aggregate([
      {
        $project: {
          count: { $size: { $ifNull: ["$messages", []] } },
        },
      },
      { $group: { _id: null, totalMessages: { $sum: "$count" } } },
    ]);

    const durationRows = await Chat.aggregate([
      { $unwind: "$messages" },
      { $match: { "messages.createdAt": { $type: "date" } } },
      {
        $group: {
          _id: "$_id",
          firstMessageAt: { $min: "$messages.createdAt" },
          lastMessageAt: { $max: "$messages.createdAt" },
          messageCount: { $sum: 1 },
        },
      },
      { $match: { messageCount: { $gte: 2 } } },
      {
        $project: {
          spanMinutes: {
            $divide: [{ $subtract: ["$lastMessageAt", "$firstMessageAt"] }, 60000],
          },
        },
      },
      { $match: { spanMinutes: { $gte: 0 } } },
      {
        $group: {
          _id: null,
          averageSpanMinutes: { $avg: "$spanMinutes" },
          sessionsWithDuration: { $sum: 1 },
        },
      },
    ]);

    const [totalSessions, activeChatUIDs, chats, filteredTotal] = await Promise.all([
      Chat.countDocuments({}),
      Chat.distinct("userId", { updatedAt: { $gte: activeSince } }),
      Chat.find(filter)
        .select("userId title createdAt updatedAt messages.role messages.createdAt")
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Chat.countDocuments(filter),
    ]);

    const activeUIDs = [...new Set(activeChatUIDs.map(String).filter(Boolean))];
    const activeStudents = activeUIDs.length
      ? await User.countDocuments({
          firebaseUID: { $in: activeUIDs },
          role: { $nin: ADMIN_ROLES },
        })
      : 0;

    const uidsForRows = [...new Set(chats.map((chat) => String(chat.userId || "")).filter(Boolean))];
    const users = uidsForRows.length
      ? await User.find({ firebaseUID: { $in: uidsForRows } })
          .select("firebaseUID name email photoURL role isActive")
          .lean()
      : [];
    const userByUID = new Map(users.map((user) => [String(user.firebaseUID), user]));

    const formattedChats = chats.map((chat) => {
      const messages = Array.isArray(chat.messages) ? chat.messages : [];
      const student = userByUID.get(String(chat.userId || ""));
      const lastMessageDate = messages.reduce((latest, message) => {
        const date = safeDate(message?.createdAt);
        return date && (!latest || date > latest) ? date : latest;
      }, null);
      const updatedAt = safeDate(chat.updatedAt) || lastMessageDate || safeDate(chat.createdAt);

      return {
        id: String(chat._id),
        userId: String(chat.userId || ""),
        studentName: student?.name || "User record not found",
        studentEmail: student?.email || "",
        studentPhotoURL: student?.photoURL || "",
        studentActive: student?.isActive === true,
        title: String(chat.title || "Untitled conversation"),
        totalMessages: messages.length,
        userMessages: messages.filter((message) => message.role === "user").length,
        assistantMessages: messages.filter((message) => message.role === "assistant").length,
        sessionSpanMinutes: getConversationSpanMinutes(messages),
        createdAt: chat.createdAt || null,
        updatedAt: updatedAt || null,
        status: updatedAt && updatedAt >= activeSince ? "Recent" : "Older",
      };
    });

    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      stats: {
        totalSessions,
        activeStudents,
        totalMessages: Number(messageCountRows[0]?.totalMessages || 0),
        avgSessionSpanMinutes: durationRows[0]?.averageSpanMinutes == null
          ? null
          : Math.round(durationRows[0].averageSpanMinutes),
        sessionsWithDuration: Number(durationRows[0]?.sessionsWithDuration || 0),
        activeWindowDays: ACTIVE_DAYS,
      },
      chats: formattedChats,
      pagination: {
        page,
        limit,
        total: filteredTotal,
        pages: Math.max(1, Math.ceil(filteredTotal / limit)),
        hasPreviousPage: page > 1,
        hasNextPage: page * limit < filteredTotal,
      },
    });
  } catch (error) {
    console.error("[Admin AI Chat] List failed:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load AI Chat analytics from MongoDB.",
    });
  }
}

/**
 * GET /api/admin/chats/:chatId
 * Returns a selected conversation to an authenticated admin only.
 * The list endpoint itself never returns message content.
 */
export async function getAdminChatDetail(req, res) {
  try {
    const { chatId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(chatId)) {
      return res.status(400).json({ success: false, message: "Invalid chat ID." });
    }

    const chat = await Chat.findById(chatId)
      .select("userId title messages.role messages.content messages.createdAt createdAt updatedAt")
      .lean();

    if (!chat) {
      return res.status(404).json({ success: false, message: "Conversation not found." });
    }

    const student = await User.findOne({ firebaseUID: String(chat.userId || "") })
      .select("firebaseUID name email photoURL role")
      .lean();

    res.set("Cache-Control", "no-store");
    return res.status(200).json({
      success: true,
      chat: {
        id: String(chat._id),
        title: chat.title || "Untitled conversation",
        createdAt: chat.createdAt || null,
        updatedAt: chat.updatedAt || null,
        student: {
          name: student?.name || "User record not found",
          email: student?.email || "",
          photoURL: student?.photoURL || "",
        },
        // Keep the modal bounded while allowing recent context to be reviewed.
        messages: (Array.isArray(chat.messages) ? chat.messages : []).slice(-200).map((message) => ({
          role: message.role || "unknown",
          content: String(message.content || ""),
          createdAt: message.createdAt || null,
        })),
        totalMessages: Array.isArray(chat.messages) ? chat.messages.length : 0,
      },
    });
  } catch (error) {
    console.error("[Admin AI Chat] Detail failed:", error);
    return res.status(500).json({ success: false, message: "Failed to load conversation detail." });
  }
}
