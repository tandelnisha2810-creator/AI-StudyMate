import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

import {
  MessageCircle,
  Plus,
  Search,
  Trash2,
  MoreHorizontal,
  Send,
  Sparkles,
  User,
  Copy,
  ThumbsUp,
  ThumbsDown,
  Paperclip,
  Mic,
  Menu,
  X,
  ArrowRight,
  Loader2,
  Pencil,
  Check,
  RefreshCw,
} from "lucide-react";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../../config/firebase";

import {
  createChat as createChatApi,
  getChats,
  getChat,
  sendChatMessage,
  deleteChat as deleteChatApi,
  renameChat as renameChatApi,
} from "../../services/chatServices";

/* =====================================================
   SUGGESTED PROMPTS
===================================================== */

const suggestedPrompts = [
  "Explain React Hooks",
  "Give me a JavaScript coding question",
  "Create a study plan for today",
  "Prepare me for a MERN interview",
];

/* =====================================================
   FORMAT TIME
===================================================== */

const formatTime = (date = new Date()) => {
  return new Date(date).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

/* =====================================================
   RELATIVE TIME
===================================================== */

const formatRelativeTime = (date) => {
  if (!date) return "Now";

  const messageDate = new Date(date);
  const now = new Date();

  const difference =
    now.getTime() - messageDate.getTime();

  const minutes = Math.floor(
    difference / 60000
  );

  const hours = Math.floor(
    difference / 3600000
  );

  const days = Math.floor(
    difference / 86400000
  );

  if (minutes < 1) {
    return "Just now";
  }

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  if (hours < 24) {
    return `${hours}h ago`;
  }

  if (days === 1) {
    return "Yesterday";
  }

  if (days < 7) {
    return `${days} days ago`;
  }

  return messageDate.toLocaleDateString([], {
    day: "2-digit",
    month: "short",
  });
};

/* =====================================================
   NORMALIZE MESSAGE
===================================================== */

const normalizeMessage = (
  message,
  index = 0
) => {
  return {
    id:
      message?._id ||
      message?.id ||
      `${Date.now()}-${index}`,

    role:
      message?.role ||
      "assistant",

    content:
      message?.content ||
      "",

    time: message?.createdAt
      ? formatTime(message.createdAt)
      : message?.time || formatTime(),
  };
};

/* =====================================================
   NORMALIZE CHAT
===================================================== */

const normalizeChat = (chat) => {
  if (!chat) return null;

  const messages = Array.isArray(
    chat.messages
  )
    ? chat.messages
    : [];

  const lastMessage =
    messages.length > 0
      ? messages[messages.length - 1]
      : null;

  return {
    ...chat,

    id:
      chat._id ||
      chat.id,

    title:
      chat.title ||
      "New Conversation",

    preview:
      lastMessage?.content ||
      "Start a new conversation...",

    time: chat.updatedAt
      ? formatRelativeTime(chat.updatedAt)
      : "Now",

    messages,
  };
};

/* =====================================================
   EXTRACT CHATS FROM API
===================================================== */

const extractChats = (data) => {
  if (Array.isArray(data)) {
    return data;
  }

  if (Array.isArray(data?.chats)) {
    return data.chats;
  }

  if (
    Array.isArray(data?.data?.chats)
  ) {
    return data.data.chats;
  }

  return [];
};

/* =====================================================
   EXTRACT SINGLE CHAT
===================================================== */

const extractChat = (data) => {
  return (
    data?.chat ||
    data?.data?.chat ||
    data?.data ||
    data
  );
};

/* =====================================================
   EXTRACT AI RESPONSE
===================================================== */

const extractAssistantMessage = (
  data
) => {
  const assistantMessage =
    data?.assistantMessage ||
    data?.data?.assistantMessage;

  if (
    assistantMessage?.content
  ) {
    return assistantMessage.content;
  }

  if (data?.assistant?.content) {
    return data.assistant.content;
  }

  if (data?.response) {
    return data.response;
  }

  if (data?.reply) {
    return data.reply;
  }

  if (
    typeof data?.message ===
      "string" &&
    data.message.length > 0
  ) {
    return data.message;
  }

  return "I couldn't generate a response. Please try again.";
};

/* =====================================================
   EXTRACT RETURNED MESSAGES
===================================================== */

const extractReturnedMessages = (
  data
) => {
  const chat = extractChat(data);

  if (
    Array.isArray(chat?.messages)
  ) {
    return chat.messages;
  }

  return null;
};

/* =====================================================
   MAIN COMPONENT
===================================================== */

function AIChat() {
  const [chats, setChats] =
    useState([]);

  const [messages, setMessages] =
    useState([]);

  const [input, setInput] =
    useState("");

  const [activeChat, setActiveChat] =
    useState(null);

  const [isTyping, setIsTyping] =
    useState(false);

  const [showSidebar, setShowSidebar] =
    useState(false);

  const [searchQuery, setSearchQuery] =
    useState("");

  const [isLoadingChats, setIsLoadingChats] =
    useState(true);

  const [isCreatingChat, setIsCreatingChat] =
    useState(false);

  const [error, setError] =
    useState("");

  const [currentUser, setCurrentUser] =
    useState(null);

  const [renamingChat, setRenamingChat] =
    useState(null);

  const [renameValue, setRenameValue] =
    useState("");

  const messagesEndRef =
    useRef(null);

  /* =====================================================
     FIREBASE AUTH STATE
  ===================================================== */

  useEffect(() => {
    const unsubscribe =
      onAuthStateChanged(
        auth,
        async (user) => {
          setCurrentUser(
            user || null
          );

          if (!user) {
            setChats([]);
            setMessages([]);
            setActiveChat(null);
            setIsLoadingChats(false);
            return;
          }

          await loadChats();
        }
      );

    return () => unsubscribe();
  }, []);

  /* =====================================================
     LOAD ALL CHATS
  ===================================================== */

  const loadChats = async () => {
    try {
      setIsLoadingChats(true);
      setError("");

      const data =
        await getChats();

      const serverChats =
        extractChats(data)
          .map(normalizeChat)
          .filter(Boolean);

      setChats(serverChats);

      if (
        serverChats.length > 0
      ) {
        const firstChat =
          serverChats[0];

        setActiveChat(
          firstChat.id
        );

        if (
          Array.isArray(
            firstChat.messages
          )
        ) {
          setMessages(
            firstChat.messages.map(
              normalizeMessage
            )
          );
        } else {
          await loadSingleChat(
            firstChat.id
          );
        }
      } else {
        setActiveChat(null);
        setMessages([]);
      }
    } catch (err) {
      console.error(
        "Load Chats Error:",
        err
      );

      setError(
        err.message ||
          "Unable to load your conversations."
      );
    } finally {
      setIsLoadingChats(false);
    }
  };

  /* =====================================================
     LOAD SINGLE CHAT
  ===================================================== */

  const loadSingleChat =
    async (chatId) => {
      if (!chatId) return;

      try {
        setError("");

        const data =
          await getChat(chatId);

        const chat =
          extractChat(data);

        if (
          Array.isArray(
            chat?.messages
          )
        ) {
          setMessages(
            chat.messages.map(
              normalizeMessage
            )
          );
        } else {
          setMessages([]);
        }
      } catch (err) {
        console.error(
          "Load Single Chat Error:",
          err
        );

        setError(
          err.message ||
            "Unable to load this conversation."
        );
      }
    };

  /* =====================================================
     AUTO SCROLL
  ===================================================== */

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView(
      {
        behavior: "smooth",
      }
    );
  }, [messages, isTyping]);

  /* =====================================================
     CREATE NEW CHAT
  ===================================================== */

  const createNewChat =
    async () => {
      try {
        setIsCreatingChat(true);
        setError("");

        const data =
          await createChatApi(
            "New Conversation"
          );

        const createdChat =
          normalizeChat(
            extractChat(data)
          );

        if (
          !createdChat?.id
        ) {
          throw new Error(
            "Chat was created but no chat ID was returned."
          );
        }

        setChats((prev) => [
          createdChat,
          ...prev.filter(
            (chat) =>
              chat.id !==
              createdChat.id
          ),
        ]);

        setActiveChat(
          createdChat.id
        );

        setMessages([]);

        setInput("");

        setShowSidebar(false);
      } catch (err) {
        console.error(
          "Create Chat Error:",
          err
        );

        setError(
          err.message ||
            "Unable to create a new conversation."
        );
      } finally {
        setIsCreatingChat(false);
      }
    };

  /* =====================================================
     SEND MESSAGE
  ===================================================== */

  const sendMessage = async (
    text = input
  ) => {
    const messageText =
      text.trim();

    if (
      !messageText ||
      isTyping
    ) {
      return;
    }

    try {
      setError("");

      /*
      --------------------------------------------------
      CREATE CHAT AUTOMATICALLY
      --------------------------------------------------
      */

      let chatId =
        activeChat;

      if (!chatId) {
        const createData =
          await createChatApi(
            messageText.slice(
              0,
              45
            )
          );

        const createdChat =
          normalizeChat(
            extractChat(
              createData
            )
          );

        if (
          !createdChat?.id
        ) {
          throw new Error(
            "Unable to create conversation."
          );
        }

        chatId =
          createdChat.id;

        setActiveChat(
          chatId
        );

        setChats((prev) => [
          createdChat,
          ...prev,
        ]);
      }

      /*
      --------------------------------------------------
      TEMPORARY USER MESSAGE
      --------------------------------------------------
      */

      const temporaryUserMessage =
        {
          id: `temp-user-${Date.now()}`,

          role: "user",

          content:
            messageText,

          time: formatTime(),
        };

      setMessages((prev) => [
        ...prev,
        temporaryUserMessage,
      ]);

      setInput("");

      setIsTyping(true);

      /*
      --------------------------------------------------
      REAL AI REQUEST
      --------------------------------------------------
      */

      const data =
        await sendChatMessage(
          chatId,
          messageText
        );

      /*
      --------------------------------------------------
      GET AI RESPONSE
      --------------------------------------------------
      */

      const aiContent =
        extractAssistantMessage(
          data
        );

      /*
      --------------------------------------------------
      CHECK IF COMPLETE MESSAGES
      WERE RETURNED
      --------------------------------------------------
      */

      const returnedMessages =
        extractReturnedMessages(
          data
        );

      if (
        returnedMessages &&
        returnedMessages.length > 0
      ) {
        setMessages(
          returnedMessages.map(
            normalizeMessage
          )
        );
      } else {
        /*
        ------------------------------------------------
        ADD AI RESPONSE
        ------------------------------------------------
        */

        const aiMessage = {
          id: `assistant-${Date.now()}`,

          role: "assistant",

          content: aiContent,

          time: formatTime(),
        };

        setMessages((prev) => [
          ...prev,
          aiMessage,
        ]);
      }

      /*
      --------------------------------------------------
      UPDATE SIDEBAR
      --------------------------------------------------
      */

      setChats((prev) =>
        prev.map((chat) =>
          chat.id === chatId
            ? {
                ...chat,

                preview:
                  aiContent,

                time: "Just now",

                title:
                  chat.title ===
                    "New Conversation" &&
                  messageText.length >
                    0
                    ? messageText.length >
                      45
                      ? `${messageText.slice(
                          0,
                          45
                        )}...`
                      : messageText
                    : chat.title,
              }
            : chat
        )
      );
    } catch (err) {
      console.error(
        "Send Message Error:",
        err
      );

      setError(
        err.message ||
          "Unable to get AI response."
      );

      /*
      --------------------------------------------------
      REMOVE TEMPORARY MESSAGE
      --------------------------------------------------
      */

      setMessages((prev) =>
        prev.filter(
          (message) =>
            !message.id.startsWith(
              "temp-user-"
            )
        )
      );
    } finally {
      setIsTyping(false);
    }
  };

  /* =====================================================
     SELECT CHAT
  ===================================================== */

  const selectChat =
    async (chatId) => {
      if (
        chatId === activeChat
      ) {
        setShowSidebar(false);
        return;
      }

      try {
        setError("");

        setActiveChat(
          chatId
        );

        setShowSidebar(false);

        setMessages([]);

        await loadSingleChat(
          chatId
        );
      } catch (err) {
        console.error(
          "Select Chat Error:",
          err
        );
      }
    };

  /* =====================================================
     DELETE CHAT
  ===================================================== */

  const handleDeleteChat =
    async (chatId) => {
      const confirmed =
        window.confirm(
          "Are you sure you want to delete this conversation?"
        );

      if (!confirmed) {
        return;
      }

      try {
        setError("");

        await deleteChatApi(
          chatId
        );

        const remainingChats =
          chats.filter(
            (chat) =>
              chat.id !== chatId
          );

        setChats(
          remainingChats
        );

        if (
          activeChat ===
          chatId
        ) {
          if (
            remainingChats.length >
            0
          ) {
            const nextChat =
              remainingChats[0];

            setActiveChat(
              nextChat.id
            );

            if (
              Array.isArray(
                nextChat.messages
              )
            ) {
              setMessages(
                nextChat.messages.map(
                  normalizeMessage
                )
              );
            } else {
              await loadSingleChat(
                nextChat.id
              );
            }
          } else {
            setActiveChat(null);
            setMessages([]);
          }
        }
      } catch (err) {
        console.error(
          "Delete Chat Error:",
          err
        );

        setError(
          err.message ||
            "Unable to delete conversation."
        );
      }
    };

  /* =====================================================
     START RENAME
  ===================================================== */

  const startRenameChat =
    (chat) => {
      setRenamingChat(
        chat.id
      );

      setRenameValue(
        chat.title
      );
    };

  /* =====================================================
     CANCEL RENAME
  ===================================================== */

  const cancelRename =
    () => {
      setRenamingChat(null);
      setRenameValue("");
    };

  /* =====================================================
     SAVE RENAME
  ===================================================== */

  const saveRename =
    async (chatId) => {
      const title =
        renameValue.trim();

      if (!title) {
        cancelRename();
        return;
      }

      try {
        setError("");

        await renameChatApi(
          chatId,
          title
        );

        setChats((prev) =>
          prev.map((chat) =>
            chat.id === chatId
              ? {
                  ...chat,
                  title,
                }
              : chat
          )
        );

        cancelRename();
      } catch (err) {
        console.error(
          "Rename Chat Error:",
          err
        );

        setError(
          err.message ||
            "Unable to rename conversation."
        );
      }
    };

  /* =====================================================
     SEARCH CHAT
  ===================================================== */

  const filteredChats =
    chats.filter((chat) => {
      const query =
        searchQuery
          .trim()
          .toLowerCase();

      if (!query) {
        return true;
      }

      return (
        chat.title
          ?.toLowerCase()
          .includes(query) ||
        chat.preview
          ?.toLowerCase()
          .includes(query)
      );
    });

  /* =====================================================
     USER NAME
  ===================================================== */

  const displayName =
    currentUser?.displayName ||
    currentUser?.email
      ?.split("@")[0] ||
    "Student";

  /* =====================================================
     UI
  ===================================================== */

  return (
    <div className="relative flex h-[calc(100vh-64px)] overflow-hidden bg-slate-50">
      {/* =================================================
          MOBILE OVERLAY
      ================================================= */}

      <AnimatePresence>
        {showSidebar && (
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
            onClick={() =>
              setShowSidebar(
                false
              )
            }
            className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* =================================================
          SIDEBAR
      ================================================= */}

      <motion.aside
        initial={false}
        animate={{
          x: showSidebar
            ? 0
            : undefined,
        }}
        className={`
          fixed bottom-0 left-0 top-16 z-40
          flex w-[290px] flex-col
          border-r border-slate-200
          bg-white
          lg:static lg:z-auto lg:flex
          ${
            showSidebar
              ? "translate-x-0"
              : "-translate-x-full lg:translate-x-0"
          }
        `}
      >
        {/* Sidebar Header */}

        <div className="border-b border-slate-100 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold tracking-wider text-indigo-600">
                AI STUDYMATE
              </p>

              <h2 className="mt-1 text-lg font-black text-slate-900">
                Conversations
              </h2>
            </div>

            <button
              onClick={() =>
                setShowSidebar(
                  false
                )
              }
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:hidden"
            >
              <X size={19} />
            </button>
          </div>

          {/* New Chat */}

          <button
            onClick={
              createNewChat
            }
            disabled={
              isCreatingChat
            }
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-100 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isCreatingChat ? (
              <Loader2
                size={17}
                className="animate-spin"
              />
            ) : (
              <Plus size={17} />
            )}

            {isCreatingChat
              ? "Creating..."
              : "New Chat"}
          </button>

          {/* Search */}

          <div className="relative mt-3">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              type="text"
              value={
                searchQuery
              }
              onChange={(e) =>
                setSearchQuery(
                  e.target.value
                )
              }
              placeholder="Search conversations..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-indigo-300 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>
        </div>

        {/* Chat History */}

        <div className="flex-1 overflow-y-auto p-3">
          <div className="mb-2 flex items-center justify-between px-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Recent Chats
            </p>

            {chats.length >
              0 && (
              <span className="text-[10px] font-semibold text-slate-400">
                {chats.length}
              </span>
            )}
          </div>

          {/* Loading */}

          {isLoadingChats ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2
                size={22}
                className="animate-spin text-indigo-500"
              />

              <p className="mt-3 text-xs text-slate-400">
                Loading conversations...
              </p>
            </div>
          ) : filteredChats.length ===
            0 ? (
            <div className="px-4 py-10 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                <MessageCircle
                  size={18}
                />
              </div>

              <p className="mt-3 text-sm font-semibold text-slate-600">
                {searchQuery
                  ? "No chats found"
                  : "No conversations yet"}
              </p>

              <p className="mt-1 text-xs leading-5 text-slate-400">
                {searchQuery
                  ? "Try another search."
                  : "Start your first AI learning conversation."}
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {filteredChats.map(
                (chat) => (
                  <motion.div
                    key={chat.id}
                    layout
                    className={`group relative rounded-xl transition ${
                      activeChat ===
                      chat.id
                        ? "bg-indigo-50"
                        : "hover:bg-slate-50"
                    }`}
                  >
                    {renamingChat ===
                    chat.id ? (
                      <div className="p-2">
                        <input
                          autoFocus
                          value={
                            renameValue
                          }
                          onChange={(
                            e
                          ) =>
                            setRenameValue(
                              e.target
                                .value
                            )
                          }
                          onKeyDown={(
                            e
                          ) => {
                            if (
                              e.key ===
                              "Enter"
                            ) {
                              saveRename(
                                chat.id
                              );
                            }

                            if (
                              e.key ===
                              "Escape"
                            ) {
                              cancelRename();
                            }
                          }}
                          className="w-full rounded-lg border border-indigo-300 bg-white px-2.5 py-2 text-xs outline-none ring-2 ring-indigo-50"
                        />

                        <div className="mt-2 flex justify-end gap-1">
                          <button
                            onClick={
                              cancelRename
                            }
                            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100"
                          >
                            <X
                              size={
                                13
                              }
                            />
                          </button>

                          <button
                            onClick={() =>
                              saveRename(
                                chat.id
                              )
                            }
                            className="rounded-md p-1.5 text-indigo-600 hover:bg-indigo-50"
                          >
                            <Check
                              size={
                                13
                              }
                            />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() =>
                            selectChat(
                              chat.id
                            )
                          }
                          className="w-full px-3 py-3 text-left"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                activeChat ===
                                chat.id
                                  ? "bg-indigo-600 text-white"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              <MessageCircle
                                size={
                                  15
                                }
                              />
                            </div>

                            <div className="min-w-0 flex-1 pr-5">
                              <p
                                className={`truncate text-sm font-semibold ${
                                  activeChat ===
                                  chat.id
                                    ? "text-indigo-700"
                                    : "text-slate-700"
                                }`}
                              >
                                {
                                  chat.title
                                }
                              </p>

                              <p className="mt-1 truncate text-xs text-slate-400">
                                {
                                  chat.preview
                                }
                              </p>

                              <p className="mt-1 text-[10px] text-slate-300">
                                {
                                  chat.time
                                }
                              </p>
                            </div>
                          </div>
                        </button>

                        {/* Chat Actions */}

                        <div className="absolute right-1.5 top-2.5 hidden items-center gap-0.5 group-hover:flex">
                          <button
                            onClick={(
                              e
                            ) => {
                              e.stopPropagation();

                              startRenameChat(
                                chat
                              );
                            }}
                            className="rounded-lg p-1.5 text-slate-300 hover:bg-indigo-50 hover:text-indigo-500"
                            title="Rename"
                          >
                            <Pencil
                              size={
                                13
                              }
                            />
                          </button>

                          <button
                            onClick={(
                              e
                            ) => {
                              e.stopPropagation();

                              handleDeleteChat(
                                chat.id
                              );
                            }}
                            className="rounded-lg p-1.5 text-slate-300 hover:bg-red-50 hover:text-red-500"
                            title="Delete"
                          >
                            <Trash2
                              size={
                                13
                              }
                            />
                          </button>
                        </div>
                      </>
                    )}
                  </motion.div>
                )
              )}
            </div>
          )}
        </div>

        {/* Sidebar Footer */}

        <div className="border-t border-slate-100 p-4">
          <div className="flex items-center gap-3 rounded-xl bg-indigo-50 p-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Sparkles
                size={17}
              />
            </div>

            <div>
              <p className="text-xs font-bold text-indigo-700">
                AI Assistant
              </p>

              <p className="text-[11px] text-indigo-500">
                Ready to help you learn
              </p>
            </div>

            <span className="ml-auto h-2 w-2 rounded-full bg-green-500" />
          </div>
        </div>
      </motion.aside>

      {/* =================================================
          MAIN CHAT
      ================================================= */}

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Header */}

        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            {/* Mobile Menu */}

            <button
              onClick={() =>
                setShowSidebar(
                  true
                )
              }
              className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
            >
              <Menu size={20} />
            </button>

            {/* AI Avatar */}

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-100">
              <Sparkles
                size={19}
              />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                  AI StudyMate
                </h1>

                <span className="rounded-full bg-green-50 px-2 py-0.5 text-[10px] font-semibold text-green-600">
                  Online
                </span>
              </div>

              <p className="hidden text-xs text-slate-400 sm:block">
                Your personal AI learning assistant
              </p>
            </div>
          </div>

          {/* Header Actions */}

          <div className="flex items-center gap-1">
            <button
              onClick={
                loadChats
              }
              disabled={
                isLoadingChats
              }
              className="rounded-xl p-2.5 text-slate-400 transition hover:bg-slate-100 hover:text-indigo-600 disabled:opacity-50"
              title="Refresh conversations"
            >
              <RefreshCw
                size={18}
                className={
                  isLoadingChats
                    ? "animate-spin"
                    : ""
                }
              />
            </button>

            <button
              className="rounded-xl p-2.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              title="More options"
              type="button"
            >
              <MoreHorizontal
                size={19}
              />
            </button>
          </div>
        </header>

        {/* =================================================
            ERROR
        ================================================= */}

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{
                opacity: 0,
                y: -10,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              exit={{
                opacity: 0,
                y: -10,
              }}
              className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-4xl items-center justify-between rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-xs text-red-600 sm:w-[calc(100%-3rem)]"
            >
              <span>
                {error}
              </span>

              <button
                onClick={() =>
                  setError("")
                }
                className="ml-4 rounded-md p-1 hover:bg-red-100"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* =================================================
            MESSAGES
        ================================================= */}

        <div className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
            {messages.length ===
            0 ? (
              <EmptyChat
                displayName={
                  displayName
                }
                onPromptClick={
                  sendMessage
                }
                createNewChat={
                  createNewChat
                }
              />
            ) : (
              <div className="space-y-6">
                {messages.map(
                  (message) => (
                    <ChatMessage
                      key={
                        message.id
                      }
                      message={
                        message
                      }
                    />
                  )
                )}

                {/* Typing Indicator */}

                <AnimatePresence>
                  {isTyping && (
                    <motion.div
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
                      }}
                      className="flex items-start gap-3"
                    >
                      <AIAvatar />

                      <div className="rounded-2xl rounded-tl-md border border-slate-200 bg-white px-5 py-4 shadow-sm">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 animate-bounce rounded-full bg-indigo-400" />

                          <span
                            className="h-2 w-2 animate-bounce rounded-full bg-indigo-400"
                            style={{
                              animationDelay:
                                "0.15s",
                            }}
                          />

                          <span
                            className="h-2 w-2 animate-bounce rounded-full bg-indigo-400"
                            style={{
                              animationDelay:
                                "0.3s",
                            }}
                          />
                        </div>

                        <p className="mt-2 text-[10px] text-slate-400">
                          AI StudyMate is thinking...
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div
                  ref={
                    messagesEndRef
                  }
                />
              </div>
            )}
          </div>
        </div>

        {/* =================================================
            INPUT AREA
        ================================================= */}

        <div className="shrink-0 border-t border-slate-200 bg-white/95 px-4 py-4 backdrop-blur-xl sm:px-6">
          <div className="mx-auto max-w-4xl">
            {/* Suggestions */}

            {messages.length >
              0 && (
              <div className="mb-3 hidden gap-2 overflow-x-auto md:flex">
                {suggestedPrompts
                  .slice(0, 3)
                  .map(
                    (prompt) => (
                      <button
                        key={
                          prompt
                        }
                        onClick={() =>
                          sendMessage(
                            prompt
                          )
                        }
                        disabled={
                          isTyping
                        }
                        className="whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {
                          prompt
                        }
                      </button>
                    )
                  )}
              </div>
            )}

            {/* Input Box */}

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2 shadow-sm transition focus-within:border-indigo-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-indigo-50">
              <div className="flex items-end gap-2">
                {/* Attachment */}

                <button
                  className="mb-1 rounded-xl p-2.5 text-slate-400 transition hover:bg-white hover:text-indigo-600"
                  title="Attach file"
                  type="button"
                >
                  <Paperclip
                    size={19}
                  />
                </button>

                {/* Text Input */}

                <textarea
                  value={
                    input
                  }
                  onChange={(e) =>
                    setInput(
                      e.target
                        .value
                    )
                  }
                  onKeyDown={(e) => {
                    if (
                      e.key ===
                        "Enter" &&
                      !e.shiftKey
                    ) {
                      e.preventDefault();

                      sendMessage();
                    }
                  }}
                  rows={1}
                  disabled={
                    isTyping
                  }
                  placeholder="Ask AI StudyMate anything..."
                  className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-2.5 text-sm text-slate-700 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                />

                {/* Voice */}

                <button
                  className="mb-1 hidden rounded-xl p-2.5 text-slate-400 transition hover:bg-white hover:text-indigo-600 sm:block"
                  title="Voice input"
                  type="button"
                >
                  <Mic size={19} />
                </button>

                {/* Send */}

                <motion.button
                  whileTap={{
                    scale: 0.92,
                  }}
                  onClick={() =>
                    sendMessage()
                  }
                  disabled={
                    !input.trim() ||
                    isTyping
                  }
                  className={`mb-1 flex h-11 w-11 items-center justify-center rounded-xl transition ${
                    input.trim() &&
                    !isTyping
                      ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-200 hover:shadow-lg"
                      : "bg-slate-200 text-slate-400"
                  }`}
                  type="button"
                >
                  {isTyping ? (
                    <Loader2
                      size={18}
                      className="animate-spin"
                    />
                  ) : (
                    <Send
                      size={18}
                    />
                  )}
                </motion.button>
              </div>
            </div>

            <p className="mt-2 text-center text-[10px] text-slate-400">
              AI StudyMate may make
              mistakes. Verify
              important information.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

/* =====================================================
   EMPTY CHAT
===================================================== */

function EmptyChat({
  displayName,
  onPromptClick,
  createNewChat,
}) {
  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 20,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      className="flex min-h-[55vh] flex-col items-center justify-center text-center"
    >
      {/* AI Logo */}

      <motion.div
        animate={{
          y: [0, -6, 0],
        }}
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-xl shadow-indigo-200"
      >
        <Sparkles
          size={34}
        />

        <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full bg-green-400 ring-4 ring-white" />
      </motion.div>

      <h2 className="mt-7 text-2xl font-black text-slate-900 sm:text-3xl">
        Hi {displayName}! 👋
      </h2>

      <h3 className="mt-2 text-xl font-bold text-slate-800">
        How can I help you
        learn?
      </h3>

      <p className="mt-3 max-w-lg text-sm leading-6 text-slate-500">
        Ask questions, explain
        difficult concepts,
        practice coding,
        summarize topics, or
        prepare for your next
        interview.
      </p>

      {/* Suggestions */}

      <div className="mt-8 grid w-full max-w-2xl gap-3 sm:grid-cols-2">
        {suggestedPrompts.map(
          (prompt, index) => (
            <motion.button
              key={prompt}
              initial={{
                opacity: 0,
                y: 10,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                delay:
                  index * 0.08,
              }}
              onClick={() =>
                onPromptClick(
                  prompt
                )
              }
              className="group rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-100/40"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700 transition group-hover:text-indigo-600">
                  {prompt}
                </span>

                <ArrowRight
                  size={15}
                  className="shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-indigo-600"
                />
              </div>
            </motion.button>
          )
        )}
      </div>

      <button
        onClick={
          createNewChat
        }
        className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-indigo-600 hover:text-indigo-700"
      >
        <Plus size={16} />

        Start a new
        conversation
      </button>
    </motion.div>
  );
}

/* =====================================================
   CHAT MESSAGE
===================================================== */

function ChatMessage({
  message,
}) {
  const isUser =
    message.role ===
    "user";

  const [copied, setCopied] =
    useState(false);

  const [liked, setLiked] =
    useState(false);

  const [disliked, setDisliked] =
    useState(false);

  /* ===================================================
     COPY MESSAGE
  =================================================== */

  const copyMessage =
    async () => {
      try {
        await navigator.clipboard.writeText(
          message.content
        );

        setCopied(true);

        setTimeout(() => {
          setCopied(false);
        }, 1500);
      } catch (error) {
        console.error(
          "Copy message error:",
          error
        );
      }
    };

  /* ===================================================
     LIKE
  =================================================== */

  const handleLike = () => {
    setLiked(
      (previous) =>
        !previous
    );

    setDisliked(false);
  };

  /* ===================================================
     DISLIKE
  =================================================== */

  const handleDislike = () => {
    setDisliked(
      (previous) =>
        !previous
    );

    setLiked(false);
  };

  return (
    <motion.div
      initial={{
        opacity: 0,
        y: 12,
      }}
      animate={{
        opacity: 1,
        y: 0,
      }}
      transition={{
        duration: 0.3,
      }}
      className={`flex items-start gap-3 ${
        isUser
          ? "flex-row-reverse"
          : ""
      }`}
    >
      {/* Avatar */}

      {isUser ? (
        <UserAvatar />
      ) : (
        <AIAvatar />
      )}

      <div
        className={`max-w-[85%] sm:max-w-[75%] ${
          isUser
            ? "items-end"
            : "items-start"
        }`}
      >
        {/* Message Bubble */}

        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-6 ${
            isUser
              ? "rounded-tr-md bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-100"
              : "rounded-tl-md border border-slate-200 bg-white text-slate-700 shadow-sm"
          }`}
        >
          <MessageContent
            content={
              message.content
            }
            isUser={
              isUser
            }
          />
        </div>

        {/* Time + Actions */}

        <div
          className={`mt-1.5 flex items-center gap-2 ${
            isUser
              ? "justify-end"
              : "justify-start"
          }`}
        >
          <span className="text-[10px] text-slate-400">
            {
              message.time
            }
          </span>

          {!isUser && (
            <div className="flex items-center gap-0.5">
              {/* Copy */}

              <button
                onClick={
                  copyMessage
                }
                className={`rounded-md p-1 ${
                  copied
                    ? "text-green-500"
                    : "text-slate-300 hover:bg-slate-100 hover:text-slate-500"
                }`}
                title={
                  copied
                    ? "Copied"
                    : "Copy"
                }
              >
                {copied ? (
                  <Check
                    size={
                      12
                    }
                  />
                ) : (
                  <Copy
                    size={
                      12
                    }
                  />
                )}
              </button>

              {/* Like */}

              <button
                onClick={
                  handleLike
                }
                className={`rounded-md p-1 ${
                  liked
                    ? "bg-green-50 text-green-500"
                    : "text-slate-300 hover:bg-slate-100 hover:text-green-500"
                }`}
                title="Helpful"
              >
                <ThumbsUp
                  size={
                    12
                  }
                />
              </button>

              {/* Dislike */}

              <button
                onClick={
                  handleDislike
                }
                className={`rounded-md p-1 ${
                  disliked
                    ? "bg-red-50 text-red-500"
                    : "text-slate-300 hover:bg-slate-100 hover:text-red-500"
                }`}
                title="Not helpful"
              >
                <ThumbsDown
                  size={
                    12
                  }
                />
              </button>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/* =====================================================
   MARKDOWN MESSAGE
===================================================== */

function MessageContent({
  content,
  isUser,
}) {
  if (!content) {
    return null;
  }

  /*
  --------------------------------------------------
  CLEAN ESCAPED MARKDOWN
  --------------------------------------------------
  */

  const cleanedContent =
    content
      .replace(
        /\\\*/g,
        "*"
      )
      .replace(
        /\\_/g,
        "_"
      )
      .replace(
        /\\#/g,
        "#"
      )
      .replace(
        /\\\|/g,
        "|"
      )
      .replace(
        /\\`/g,
        "`"
      );

  /*
  --------------------------------------------------
  USER MESSAGE
  --------------------------------------------------
  */

  if (isUser) {
    return (
      <div className="whitespace-pre-wrap break-words">
        {cleanedContent}
      </div>
    );
  }

  /*
  --------------------------------------------------
  AI MESSAGE
  --------------------------------------------------
  */

  return (
    <div className="ai-markdown break-words">
      <ReactMarkdown
        remarkPlugins={[
          remarkGfm,
        ]}
        components={{
          /* =========================================
             H1
          ========================================= */

          h1: ({
            children,
          }) => (
            <h1 className="mb-4 mt-2 text-xl font-black text-slate-900">
              {children}
            </h1>
          ),

          /* =========================================
             H2
          ========================================= */

          h2: ({
            children,
          }) => (
            <h2 className="mb-3 mt-5 text-lg font-bold text-slate-900">
              {children}
            </h2>
          ),

          /* =========================================
             H3
          ========================================= */

          h3: ({
            children,
          }) => (
            <h3 className="mb-2 mt-4 text-base font-bold text-slate-900">
              {children}
            </h3>
          ),

          /* =========================================
             PARAGRAPH
          ========================================= */

          p: ({
            children,
          }) => (
            <p className="mb-3 leading-7 last:mb-0">
              {children}
            </p>
          ),

          /* =========================================
             BOLD
          ========================================= */

          strong: ({
            children,
          }) => (
            <strong className="font-bold text-slate-900">
              {children}
            </strong>
          ),

          /* =========================================
             ITALIC
          ========================================= */

          em: ({
            children,
          }) => (
            <em className="italic">
              {children}
            </em>
          ),

          /* =========================================
             INLINE + BLOCK CODE
          ========================================= */

          code: ({
            inline,
            className,
            children,
            ...props
          }) => {
            const match =
              /language-(\w+)/.exec(
                className || ""
              );

            if (
              !inline &&
              match
            ) {
              return (
                <CodeBlock
                  language={
                    match[1]
                  }
                  code={String(
                    children
                  ).replace(
                    /\n$/,
                    ""
                  )}
                />
              );
            }

            if (!inline) {
              return (
                <CodeBlock
                  code={String(
                    children
                  ).replace(
                    /\n$/,
                    ""
                  )}
                />
              );
            }

            return (
              <code
                className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] font-medium text-indigo-700"
                {...props}
              >
                {
                  children
                }
              </code>
            );
          },

          /* =========================================
             UNORDERED LIST
          ========================================= */

          ul: ({
            children,
          }) => (
            <ul className="mb-4 ml-5 list-disc space-y-1.5 last:mb-0">
              {children}
            </ul>
          ),

          /* =========================================
             ORDERED LIST
          ========================================= */

          ol: ({
            children,
          }) => (
            <ol className="mb-4 ml-5 list-decimal space-y-1.5 last:mb-0">
              {children}
            </ol>
          ),

          /* =========================================
             LIST ITEM
          ========================================= */

          li: ({
            children,
          }) => (
            <li className="pl-1 leading-6">
              {children}
            </li>
          ),

          /* =========================================
             BLOCKQUOTE
          ========================================= */

          blockquote: ({
            children,
          }) => (
            <blockquote className="my-4 border-l-4 border-indigo-400 bg-indigo-50/60 px-4 py-3 italic text-slate-600">
              {children}
            </blockquote>
          ),

          /* =========================================
             HORIZONTAL LINE
          ========================================= */

          hr: () => (
            <hr className="my-5 border-slate-200" />
          ),

          /* =========================================
             LINKS
          ========================================= */

          a: ({
            children,
            href,
          }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 underline decoration-indigo-200 underline-offset-2 hover:text-indigo-700"
            >
              {children}
            </a>
          ),

          /* =========================================
             TABLE
          ========================================= */

          table: ({
            children,
          }) => (
            <div className="my-5 w-full overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[500px] border-collapse text-sm">
                {children}
              </table>
            </div>
          ),

          /* =========================================
             TABLE HEADER
          ========================================= */

          thead: ({
            children,
          }) => (
            <thead className="bg-slate-100">
              {children}
            </thead>
          ),

          /* =========================================
             TABLE BODY
          ========================================= */

          tbody: ({
            children,
          }) => (
            <tbody className="divide-y divide-slate-100 bg-white">
              {children}
            </tbody>
          ),

          /* =========================================
             TABLE ROW
          ========================================= */

          tr: ({
            children,
          }) => (
            <tr className="transition hover:bg-slate-50">
              {children}
            </tr>
          ),

          /* =========================================
             TABLE HEADER CELL
          ========================================= */

          th: ({
            children,
          }) => (
            <th className="border-b border-slate-200 px-4 py-3 text-left text-xs font-bold uppercase tracking-wide text-slate-600">
              {children}
            </th>
          ),

          /* =========================================
             TABLE DATA CELL
          ========================================= */

          td: ({
            children,
          }) => (
            <td className="border-b border-slate-100 px-4 py-3 align-top leading-6 text-slate-600">
              {children}
            </td>
          ),

          /* =========================================
             LINE BREAK
          ========================================= */

          br: () => (
            <br />
          ),
        }}
      >
        {
          cleanedContent
        }
      </ReactMarkdown>
    </div>
  );
}

/* =====================================================
   CODE BLOCK
===================================================== */

function CodeBlock({
  language,
  code,
}) {
  const [copied, setCopied] =
    useState(false);

  /* ===================================================
     COPY CODE
  =================================================== */

  const copyCode =
    async () => {
      try {
        await navigator.clipboard.writeText(
          code
        );

        setCopied(true);

        setTimeout(() => {
          setCopied(false);
        }, 1500);
      } catch (error) {
        console.error(
          "Copy code error:",
          error
        );
      }
    };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-slate-700 bg-slate-950 shadow-sm">
      {/* Code Header */}

      <div className="flex items-center justify-between border-b border-slate-700 bg-slate-900 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-red-400" />

          <span className="h-2 w-2 rounded-full bg-yellow-400" />

          <span className="h-2 w-2 rounded-full bg-green-400" />

          <span className="ml-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {language ||
              "code"}
          </span>
        </div>

        <button
          onClick={
            copyCode
          }
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-medium text-slate-400 transition hover:bg-slate-800 hover:text-white"
          type="button"
        >
          {copied ? (
            <>
              <Check
                size={12}
              />
              Copied
            </>
          ) : (
            <>
              <Copy
                size={12}
              />
              Copy
            </>
          )}
        </button>
      </div>

      {/* Code */}

      <pre className="overflow-x-auto p-4 text-xs leading-6 text-slate-200">
        <code>
          {code}
        </code>
      </pre>
    </div>
  );
}

/* =====================================================
   AI AVATAR
===================================================== */

function AIAvatar() {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-100">
      <Sparkles
        size={17}
      />
    </div>
  );
}

/* =====================================================
   USER AVATAR
===================================================== */

function UserAvatar() {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600">
      <User
        size={17}
      />
    </div>
  );
}

/* =====================================================
   EXPORT
===================================================== */

export default AIChat;