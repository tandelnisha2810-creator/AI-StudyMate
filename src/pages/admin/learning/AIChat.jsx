import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bot,
  Search,
  Users,
  Clock3,
  MessageSquare,
  RefreshCw,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  UserRound,
  CalendarClock,
  MessagesSquare,
} from "lucide-react";
import { auth } from "../../../config/firebase";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");
const PAGE_SIZE = 10;
const EMPTY_STATS = {
  totalSessions: 0,
  activeStudents: 0,
  totalMessages: 0,
  avgSessionSpanMinutes: null,
  sessionsWithDuration: 0,
  activeWindowDays: 30,
};

function numberText(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function dateText(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function relativeTime(value) {
  if (!value) return "No message timestamp";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "No message timestamp";
  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function durationText(minutes) {
  if (minutes === null || minutes === undefined || !Number.isFinite(Number(minutes))) return "Not enough data";
  const value = Math.max(0, Math.round(Number(minutes)));
  if (value < 60) return `${value} min`;
  const hours = Math.floor(value / 60);
  const remaining = value % 60;
  return remaining ? `${hours} hr ${remaining} min` : `${hours} hr`;
}

function initials(name = "") {
  return String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "U";
}

function StatCard({ icon: Icon, title, value, detail, tint = "violet" }) {
  const tints = {
    violet: "bg-violet-50 text-violet-600",
    indigo: "bg-indigo-50 text-indigo-600",
    blue: "bg-blue-50 text-blue-600",
  };
  return (
    <motion.div
      whileHover={{ y: -2 }}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${tints[tint] || tints.violet}`}>
        <Icon size={20} />
      </div>
      <p className="text-sm text-slate-500">{title}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{detail}</p>
    </motion.div>
  );
}

export default function AdminAIChat() {
  const [chats, setChats] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1 });
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selectedChat, setSelectedChat] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchChats = useCallback(async ({ currentUser, refresh = false } = {}) => {
    try {
      setError("");
      if (refresh) setRefreshing(true);
      else setLoading(true);

      const user = currentUser || auth.currentUser;
      if (!user) throw new Error("Admin login session nahi mili. Logout karke dobara login karein.");

      const token = await user.getIdToken();
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        search,
      });
      const response = await fetch(`${API_BASE_URL}/api/admin/chats?${params.toString()}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const authMessage = response.status === 403
          ? "Admin access denied. Backend .env mein ADMIN_EMAILS ko apne admin login email se match karein."
          : response.status === 401
            ? "Login token invalid/expired hai. Logout karke dobara login karein."
            : result.message || `AI Chat data load nahi hua (HTTP ${response.status}).`;
        throw new Error(authMessage);
      }

      const rows = Array.isArray(result.chats) ? result.chats : [];
      setChats(rows);
      setStats({ ...EMPTY_STATS, ...(result.stats || {}) });
      setPagination({
        page: Number(result.pagination?.page || page),
        limit: Number(result.pagination?.limit || PAGE_SIZE),
        total: Number(result.pagination?.total ?? rows.length),
        pages: Math.max(1, Number(result.pagination?.pages || 1)),
      });
    } catch (loadError) {
      console.error("Admin AI Chat load failed:", loadError);
      setError(loadError.message || "MongoDB se AI Chat data load nahi ho paya.");
      setChats([]);
      setStats(EMPTY_STATS);
      setPagination({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1 });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, search]);

  useEffect(() => {
    let alive = true;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!alive) return;
      if (!currentUser) {
        setError("Admin login session nahi mili. Please sign in again.");
        setChats([]);
        setLoading(false);
        return;
      }
      fetchChats({ currentUser });
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [fetchChats]);

  const openConversation = async (chat) => {
    setSelectedChat({ ...chat, messages: [] });
    setDetailLoading(true);
    setDetailError("");
    try {
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error("Admin session nahi mili. Dobara login karein.");
      const token = await currentUser.getIdToken();
      const response = await fetch(`${API_BASE_URL}/api/admin/chats/${encodeURIComponent(chat.id)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || `Conversation detail load nahi hui (HTTP ${response.status}).`);
      setSelectedChat(result.chat || { ...chat, messages: [] });
    } catch (detailLoadError) {
      console.error("Admin AI Chat detail failed:", detailLoadError);
      setDetailError(detailLoadError.message || "Conversation detail load nahi hui.");
    } finally {
      setDetailLoading(false);
    }
  };

  const firstRow = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const lastRow = Math.min(pagination.page * pagination.limit, pagination.total);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 text-violet-600">
            <Bot size={25} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-violet-600">AI StudyMate Admin Portal</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">AI Chat</h1>
            <p className="mt-1 text-sm text-slate-500">Actual saved student conversations and learning activity from MongoDB.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchChats({ currentUser: auth.currentUser, refresh: true })}
          disabled={refreshing || loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          {refreshing ? "Refreshing..." : "Refresh data"}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle size={19} className="mt-0.5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">AI Chat data load nahi hua</p>
            <p className="mt-1 break-words">{error}</p>
            <p className="mt-2 text-xs">API: {API_BASE_URL}/api/admin/chats. Backend route, admin permission aur Network response check karein.</p>
            <button type="button" onClick={() => fetchChats({ currentUser: auth.currentUser, refresh: true })} className="mt-3 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-rose-100">Retry</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <StatCard icon={MessageSquare} title="Total Sessions" value={loading ? "…" : numberText(stats.totalSessions)} detail="All saved conversations in MongoDB" tint="violet" />
        <StatCard icon={Users} title="Active Students" value={loading ? "…" : numberText(stats.activeStudents)} detail={`Students with chat activity in last ${stats.activeWindowDays || 30} days`} tint="indigo" />
        <StatCard icon={Clock3} title="Avg. Session Span" value={loading ? "…" : durationText(stats.avgSessionSpanMinutes)} detail={`${numberText(stats.sessionsWithDuration)} sessions had at least two message timestamps`} tint="blue" />
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-900">Student Conversations</h2>
            <p className="mt-1 text-xs text-slate-500">{numberText(stats.totalMessages)} saved messages across all sessions</p>
          </div>
          <div className="relative w-full sm:max-w-md">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search student, email or conversation title..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none transition focus:border-violet-400 focus:bg-white focus:ring-4 focus:ring-violet-100"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="flex items-center justify-center gap-2 px-5 py-16 text-sm text-slate-500"><RefreshCw size={17} className="animate-spin" /> Loading real conversations...</div>
          ) : chats.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <MessagesSquare size={30} className="mx-auto text-slate-300" />
              <p className="mt-3 font-semibold text-slate-700">No saved conversations found</p>
              <p className="mt-1 text-sm text-slate-500">Try another search or verify that the MongoDB chats collection contains records.</p>
            </div>
          ) : chats.map((chat, index) => (
            <motion.div key={chat.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.025, 0.2) }} className="flex flex-col gap-3 px-4 py-4 hover:bg-slate-50/70 sm:flex-row sm:items-center sm:px-5">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-sm font-bold text-violet-600">{initials(chat.studentName)}</div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900">{chat.studentName || "Unknown student"}</p>
                  <p className="truncate text-xs text-slate-500">{chat.studentEmail || `Firebase UID: ${chat.userId || "not linked"}`}</p>
                  <p className="mt-1 truncate text-sm text-violet-700">{chat.title || "Untitled conversation"}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pl-14 text-xs sm:pl-0">
                <div className="min-w-[82px]"><p className="font-semibold text-slate-800">{numberText(chat.totalMessages)} messages</p><p className="mt-1 text-slate-400">{numberText(chat.userMessages)} user · {numberText(chat.assistantMessages)} AI</p></div>
                <div className="min-w-[90px]"><p className="font-medium text-slate-700">{durationText(chat.sessionSpanMinutes)}</p><p className="mt-1 text-slate-400">Message span</p></div>
                <div className="min-w-[100px]"><p className="font-medium text-slate-700">{relativeTime(chat.updatedAt)}</p><p className="mt-1 text-slate-400">Last activity</p></div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${chat.status === "Recent" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{chat.status === "Recent" ? "Recent" : "Older"}</span>
                <button type="button" onClick={() => openConversation(chat)} title="View conversation" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-600 hover:border-violet-200 hover:text-violet-700"><Eye size={15} /> View</button>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">{loading ? "Loading..." : `Showing ${numberText(firstRow)}–${numberText(lastRow)} of ${numberText(pagination.total)} sessions`}</p>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} /> Previous</button>
            <span className="px-2 text-xs text-slate-500">Page {pagination.page} of {pagination.pages}</span>
            <button type="button" disabled={page >= pagination.pages || loading} onClick={() => setPage((value) => Math.min(pagination.pages, value + 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight size={16} /></button>
          </div>
        </div>
      </section>

      <AnimatePresence>
        {selectedChat && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedChat(null); }}>
            <motion.div initial={{ opacity: 0, y: 12, scale: 0.99 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" role="dialog" aria-modal="true" aria-label="AI Chat conversation details">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 p-5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-violet-600"><MessageSquare size={18} /><span className="text-xs font-semibold uppercase tracking-wide">Conversation details</span></div>
                  <h3 className="mt-2 truncate text-lg font-bold text-slate-900">{selectedChat.title || "Untitled conversation"}</h3>
                  <p className="mt-1 text-sm text-slate-500"><UserRound size={14} className="mr-1 inline" />{selectedChat.student?.name || selectedChat.studentName || "Unknown student"}{(selectedChat.student?.email || selectedChat.studentEmail) ? ` · ${selectedChat.student?.email || selectedChat.studentEmail}` : ""}</p>
                  <p className="mt-1 text-xs text-slate-400"><CalendarClock size={13} className="mr-1 inline" />Created {dateText(selectedChat.createdAt)}</p>
                </div>
                <button type="button" onClick={() => setSelectedChat(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Close details"><X size={19} /></button>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4 sm:p-5">
                {detailLoading ? <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><RefreshCw size={17} className="animate-spin" /> Loading messages...</div>
                  : detailError ? <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{detailError}</div>
                    : !selectedChat.messages?.length ? <div className="py-12 text-center text-sm text-slate-500">No messages are saved in this conversation.</div>
                      : selectedChat.messages.map((message, index) => {
                        const isUser = message.role === "user";
                        return <div key={`${message.createdAt || index}-${index}`} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                          <div className={`max-w-[88%] rounded-2xl px-4 py-3 shadow-sm ${isUser ? "bg-violet-600 text-white" : "border border-slate-200 bg-white text-slate-800"}`}>
                            <p className={`mb-1 text-[11px] font-bold uppercase tracking-wide ${isUser ? "text-violet-100" : "text-violet-600"}`}>{isUser ? "Student" : message.role === "assistant" ? "AI Assistant" : message.role}</p>
                            <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                            {message.createdAt && <p className={`mt-2 text-[10px] ${isUser ? "text-violet-100" : "text-slate-400"}`}>{dateText(message.createdAt)}</p>}
                          </div>
                        </div>;
                      })}
              </div>
              <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-5 py-3 text-xs text-slate-500"><span>{numberText(selectedChat.totalMessages ?? selectedChat.messages?.length)} saved messages</span><span>Admin-only view · last 200 messages maximum</span></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
