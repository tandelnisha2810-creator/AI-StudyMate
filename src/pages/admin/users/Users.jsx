import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { motion } from "framer-motion";
import {
  Search, Filter, MoreHorizontal, Users as UsersIcon, UserCheck,
  UserX, Eye, RefreshCw, X, ShieldCheck, Mail, CalendarDays,
  Clock3, AlertCircle, ChevronLeft, ChevronRight, CheckCircle2,
} from "lucide-react";
import { auth } from "../../../config/firebase";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");
const PAGE_SIZE = 10;
const EMPTY_STATS = { totalUsers: 0, activeUsers: 0, inactiveUsers: 0, adminUsers: 0 };

function displayDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function relativeDate(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never";
  const diffDays = Math.floor((Date.now() - date.getTime()) / 86400000);
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 30) return `${diffDays} days ago`;
  return displayDate(value);
}

function normalizeUser(raw) {
  const role = String(raw.role || "student").toLowerCase() === "admin" ? "Admin" : "Student";
  return {
    ...raw,
    id: String(raw._id || raw.firebaseUID || raw.email || ""),
    name: String(raw.name || "Unnamed User"),
    email: String(raw.email || "No email"),
    role,
    provider: String(raw.provider || "Unknown").replace(/^./, (character) => character.toUpperCase()),
    status: raw.isActive === true ? "Active" : "Inactive",
    joined: displayDate(raw.createdAt),
    lastLogin: relativeDate(raw.lastLogin),
  };
}

function StatCard({ icon: Icon, title, value, description, tint = "indigo" }) {
  const tintClasses = {
    indigo: "bg-indigo-50 text-indigo-600",
    emerald: "bg-emerald-50 text-emerald-600",
    rose: "bg-rose-50 text-rose-600",
    violet: "bg-violet-50 text-violet-600",
  };
  return (
    <motion.div whileHover={{ y: -2 }} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className={`mb-4 flex h-10 w-10 items-center justify-center rounded-xl ${tintClasses[tint] || tintClasses.indigo}`}>
        <Icon size={20} />
      </div>
      <p className="text-sm text-slate-500">{title}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{Number(value || 0).toLocaleString("en-IN")}</p>
      <p className="mt-1 text-xs text-slate-400">{description}</p>
    </motion.div>
  );
}

export default function Users() {
  const [users, setUsers] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [pagination, setPagination] = useState({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rowBusyId, setRowBusyId] = useState("");
  const [error, setError] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("All Roles");
  const [statusFilter, setStatusFilter] = useState("All Status");
  const [page, setPage] = useState(1);
  const [activeMenuId, setActiveMenuId] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchUsers = useCallback(async ({ currentUser, refresh = false } = {}) => {
    try {
      setError("");
      if (refresh) setRefreshing(true);
      else setLoading(true);

      const user = currentUser || auth.currentUser;
      if (!user) throw new Error("Admin session nahi mili. Please logout karke dobara login karein.");

      const token = await user.getIdToken();
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        search,
        role: roleFilter,
        status: statusFilter,
      });

      const response = await fetch(`${API_BASE_URL}/api/admin/users?${params.toString()}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.message || `Users load nahi hue (HTTP ${response.status}).`);
      }

      const data = Array.isArray(result.users) ? result.users : [];
      setUsers(data.map(normalizeUser));
      setStats({ ...EMPTY_STATS, ...(result.stats || {}) });
      setPagination({
        page: Number(result.pagination?.page || page),
        limit: Number(result.pagination?.limit || PAGE_SIZE),
        total: Number(result.pagination?.total ?? data.length),
        pages: Math.max(1, Number(result.pagination?.pages || 1)),
      });
    } catch (loadError) {
      console.error("Admin Users fetch failed:", loadError);
      setError(loadError.message || "MongoDB se users load nahi ho paye.");
      setUsers([]);
      setStats(EMPTY_STATS);
      setPagination({ page: 1, limit: PAGE_SIZE, total: 0, pages: 1 });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page, search, roleFilter, statusFilter]);

  useEffect(() => {
    let alive = true;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!alive) return;
      if (!currentUser) {
        setError("Admin login session nahi mili. Please sign in again.");
        setLoading(false);
        setUsers([]);
        return;
      }
      fetchUsers({ currentUser });
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [fetchUsers]);

  const firstRow = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const lastRow = Math.min(pagination.page * pagination.limit, pagination.total);

  const resetFilters = () => {
    setSearchInput("");
    setSearch("");
    setRoleFilter("All Roles");
    setStatusFilter("All Status");
    setPage(1);
  };

  const changeUserStatus = async (user) => {
    try {
      setRowBusyId(user.id);
      setError("");
      const currentUser = auth.currentUser;
      if (!currentUser) throw new Error("Admin session nahi mili. Dobara login karein.");
      const token = await currentUser.getIdToken();
      const response = await fetch(`${API_BASE_URL}/api/admin/users/${encodeURIComponent(user.id)}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ isActive: user.status !== "Active" }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || `Status update failed (HTTP ${response.status}).`);
      setToast(result.message || "User status updated.");
      setActiveMenuId("");
      await fetchUsers({ currentUser, refresh: true });
      setTimeout(() => setToast(""), 3500);
    } catch (actionError) {
      setError(actionError.message || "User status update nahi hua.");
    } finally {
      setRowBusyId("");
    }
  };

  const roleTone = (user) => user.role === "Admin" ? "bg-violet-100 text-violet-700" : "bg-indigo-100 text-indigo-700";
  const statusTone = (user) => user.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700";

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600"><UsersIcon size={25} /></div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Users</h1>
            <p className="mt-1 text-sm text-slate-500">Real registered users from the AI StudyMate database.</p>
          </div>
        </div>
        <button onClick={() => fetchUsers({ currentUser: auth.currentUser, refresh: true })} disabled={refreshing || loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60">
          <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} /> {refreshing ? "Refreshing..." : "Refresh Users"}
        </button>
      </div>

      {error && <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        <AlertCircle size={19} className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1"><p className="font-semibold">Users data load/update nahi hua</p><p className="mt-1 break-words">{error}</p>
          <p className="mt-2 text-xs">API: {API_BASE_URL}/api/admin/users — backend terminal aur browser Network tab mein response check karein.</p>
          <button onClick={() => fetchUsers({ currentUser: auth.currentUser })} className="mt-3 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold hover:bg-rose-100">Try again</button>
        </div>
      </div>}

      {toast && <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"><CheckCircle2 size={18} />{toast}</div>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={UsersIcon} title="Total Users" value={stats.totalUsers} description="All registered MongoDB user records" tint="indigo" />
        <StatCard icon={UserCheck} title="Active Users" value={stats.activeUsers} description="Accounts marked active" tint="emerald" />
        <StatCard icon={UserX} title="Inactive Users" value={stats.inactiveUsers} description="Disabled or inactive records" tint="rose" />
        <StatCard icon={ShieldCheck} title="Admins" value={stats.adminUsers} description="Accounts with admin role" tint="violet" />
      </div>

      <section className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="relative w-full xl:max-w-md">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search name, email or provider..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={resetFilters} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 hover:bg-slate-50"><Filter size={16} /> Reset</button>
            <select value={roleFilter} onChange={(event) => { setRoleFilter(event.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 outline-none focus:border-indigo-400">
              <option>All Roles</option><option>Student</option><option>Admin</option>
            </select>
            <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 outline-none focus:border-indigo-400">
              <option>All Status</option><option>Active</option><option>Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px]">
            <thead><tr className="border-b border-slate-200 bg-slate-50/80">
              {["User", "Role", "Provider", "Status", "Joined", "Last Login", "Action"].map((heading) => <th key={heading} className={`px-5 py-4 text-xs font-semibold uppercase tracking-wider text-slate-500 ${heading === "Action" ? "text-right" : "text-left"}`}>{heading}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? <tr><td colSpan={7} className="px-5 py-16 text-center text-sm text-slate-500"><span className="inline-flex items-center gap-2"><RefreshCw size={17} className="animate-spin" /> Loading users from MongoDB...</span></td></tr>
                : users.length === 0 ? <tr><td colSpan={7} className="px-5 py-16 text-center"><Search size={25} className="mx-auto text-slate-300" /><p className="mt-3 font-semibold text-slate-700">No users found</p><p className="mt-1 text-sm text-slate-500">Change search or filters, or check whether the users collection contains records.</p></td></tr>
                  : users.map((user, index) => <motion.tr key={user.id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.025, 0.2) }} className="hover:bg-slate-50/80">
                    <td className="px-5 py-4"><div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-bold text-white">{user.name.split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "U"}</div>
                      <div className="min-w-0"><p className="font-semibold text-slate-800">{user.name}</p><p className="max-w-[260px] truncate text-xs text-slate-500">{user.email}</p></div>
                    </div></td>
                    <td className="px-5 py-4"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${roleTone(user)}`}>{user.role}</span></td>
                    <td className="px-5 py-4 text-sm text-slate-600">{user.provider}</td>
                    <td className="px-5 py-4"><span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${statusTone(user)}`}><span className={`h-1.5 w-1.5 rounded-full ${user.status === "Active" ? "bg-emerald-500" : "bg-rose-500"}`} />{user.status}</span></td>
                    <td className="px-5 py-4 text-sm text-slate-600">{user.joined}</td>
                    <td className="px-5 py-4 text-sm text-slate-600">{user.lastLogin}</td>
                    <td className="px-5 py-4"><div className="relative flex justify-end gap-1">
                      <button onClick={() => setSelectedUser(user)} title="View user" className="rounded-lg p-2 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600"><Eye size={17} /></button>
                      <button onClick={() => setActiveMenuId(activeMenuId === user.id ? "" : user.id)} title="More actions" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><MoreHorizontal size={18} /></button>
                      {activeMenuId === user.id && <div className="absolute right-0 top-10 z-20 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                        <button disabled={rowBusyId === user.id} onClick={() => changeUserStatus(user)} className="w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                          {rowBusyId === user.id ? "Updating..." : user.status === "Active" ? "Deactivate user" : "Activate user"}
                        </button>
                        <button onClick={() => { setSelectedUser(user); setActiveMenuId(""); }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">View details</button>
                      </div>}
                    </div></td>
                  </motion.tr>)}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-500">Showing <span className="font-semibold text-slate-800">{firstRow}–{lastRow}</span> of <span className="font-semibold text-slate-800">{pagination.total.toLocaleString("en-IN")}</span> matching users</p>
          <div className="flex items-center gap-2">
            <button disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16} /> Previous</button>
            <span className="px-2 text-sm text-slate-600">Page {pagination.page} of {pagination.pages}</span>
            <button disabled={page >= pagination.pages || loading} onClick={() => setPage((value) => Math.min(pagination.pages, value + 1))} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40">Next <ChevronRight size={16} /></button>
          </div>
        </div>
      </section>

      {selectedUser && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onClick={() => setSelectedUser(null)}>
        <div role="dialog" aria-modal="true" aria-labelledby="user-detail-title" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
          <div className="flex items-start justify-between gap-3"><div><h2 id="user-detail-title" className="text-lg font-bold text-slate-900">User details</h2><p className="mt-1 text-sm text-slate-500">Live record from MongoDB</p></div><button onClick={() => setSelectedUser(null)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={18} /></button></div>
          <div className="mt-5 flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-700"><UsersIcon size={22} /></div><div><p className="font-semibold text-slate-900">{selectedUser.name}</p><p className="text-sm text-slate-500">{selectedUser.email}</p></div></div>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Role</p><p className="mt-1 font-semibold text-slate-800">{selectedUser.role}</p></div>
            <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">Status</p><p className="mt-1 font-semibold text-slate-800">{selectedUser.status}</p></div>
            <div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-2 text-xs text-slate-500"><Mail size={13} /> Provider</p><p className="mt-1 font-semibold text-slate-800">{selectedUser.provider}</p></div>
            <div className="rounded-xl bg-slate-50 p-3"><p className="flex items-center gap-2 text-xs text-slate-500"><CalendarDays size={13} /> Joined</p><p className="mt-1 font-semibold text-slate-800">{selectedUser.joined}</p></div>
            <div className="rounded-xl bg-slate-50 p-3 sm:col-span-2"><p className="flex items-center gap-2 text-xs text-slate-500"><Clock3 size={13} /> Last login</p><p className="mt-1 font-semibold text-slate-800">{selectedUser.lastLogin}</p></div>
          </div>
          <button onClick={() => setSelectedUser(null)} className="mt-5 w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700">Close</button>
        </div>
      </div>}
    </div>
  );
}
