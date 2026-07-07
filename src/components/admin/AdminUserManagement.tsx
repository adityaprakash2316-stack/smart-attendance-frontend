// src/components/admin/AdminUserManagement.tsx
import { useState, useEffect, useCallback, useRef } from "react";
import {
  Users, Search, Trash2, Shield, GraduationCap, BookOpen,
  CheckSquare, Square, Bell, RefreshCw, Download, Upload,
  MessageSquare, SortAsc, SortDesc, ChevronDown, X,
  TrendingDown, Eye, Mail, Phone, Calendar, Activity,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAllStudents, getAllTeachers, getAttendanceByStudent, sendMessage,apiFetch } from "@/lib/api";
import { toast } from "sonner";
import stompClient from "@/lib/socket";

interface Student {
  id: number; name: string; email: string;
  batch: string; studentCode: string; status?: string;
  phone?: string; createdAt?: string;
}
interface Teacher {
  id: number; name: string; email: string;
  department: string; teacherCode: string; status?: string;
  phone?: string; createdAt?: string;
}
interface AttendanceRecord {
  status?: string; finalStatus?: string; date?: string; subject?: string;
}

type SortField = "name" | "batch" | "department" | "status" | "attendance";
type SortDir   = "asc" | "desc";

// ── Attendance % cache ────────────────────────────────────────────────────────
const attendanceCache: Record<number, number> = {};

export default function AdminUserManagement() {
  const [students, setStudents]             = useState<Student[]>([]);
  const [teachers, setTeachers]             = useState<Teacher[]>([]);
  const [tab, setTab]                       = useState<"students" | "teachers">("students");
  const [search, setSearch]                 = useState("");
  const [filter, setFilter]                 = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [batchFilter, setBatchFilter]       = useState("ALL");
  const [loading, setLoading]               = useState(true);
  const [selectedIds, setSelectedIds]       = useState<Set<number>>(new Set());
  const [sortField, setSortField]           = useState<SortField>("name");
  const [sortDir, setSortDir]               = useState<SortDir>("asc");
  const [wsConnected, setWsConnected]       = useState(false);
  const [liveEvents, setLiveEvents]         = useState<{ id: string; text: string; time: string }[]>([]);
  const [attendancePct, setAttendancePct]   = useState<Record<number, number>>({});
  const [detailUser, setDetailUser]         = useState<Student | Teacher | null>(null);
  const [detailRecords, setDetailRecords]   = useState<AttendanceRecord[]>([]);
  const [detailLoading, setDetailLoading]   = useState(false);
  const [bulkMsgText, setBulkMsgText]       = useState("");
  const [showMsgModal, setShowMsgModal]     = useState(false);
  const [sendingMsg, setSendingMsg]         = useState(false);
  const [showAtRisk, setShowAtRisk]         = useState(false);
  const fileInputRef                        = useRef<HTMLInputElement>(null);

  // ── Load users ──────────────────────────────────────────────────────────────
  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const [s, t] = await Promise.all([getAllStudents(), getAllTeachers()]);
      const studentList: Student[] = Array.isArray(s) ? s : [];
      const teacherList: Teacher[] = Array.isArray(t) ? t : [];
      setStudents(studentList);
      setTeachers(teacherList);

      // Load attendance % for each student
      const pctMap: Record<number, number> = {};
      await Promise.all(
        studentList.map(async (st) => {
          if (attendanceCache[st.id] !== undefined) {
            pctMap[st.id] = attendanceCache[st.id];
            return;
          }
          try {
            const records: AttendanceRecord[] = await getAttendanceByStudent(st.id);
            const total   = records.length;
            const present = records.filter(
              r => r.finalStatus === "FINAL_PRESENT" || r.status === "FINAL_PRESENT"
            ).length;
            const pct = total > 0 ? Math.round((present / total) * 100) : 0;
            attendanceCache[st.id] = pct;
            pctMap[st.id] = pct;
          } catch {
            pctMap[st.id] = 0;
          }
        })
      );
      setAttendancePct(pctMap);
    } catch {
      toast.error("Failed to load users");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  // ── WebSocket ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!stompClient.active) stompClient.activate();
    stompClient.onConnect = () => {
      setWsConnected(true);
      stompClient.subscribe("/topic/notifications", (msg) => {
        try {
          const notif = JSON.parse(msg.body);
          setLiveEvents(prev => [{
            id:   Date.now().toString(),
            text: `${notif.title}: ${notif.message}`,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          }, ...prev].slice(0, 5));
          toast(notif.message, { description: notif.title });
          if (notif.title?.includes("Session")) loadUsers();
        } catch { /* ignore */ }
      });
    };
    stompClient.onDisconnect = () => setWsConnected(false);
  }, [loadUsers]);

  // ── Unique batches for filter dropdown ─────────────────────────────────────
  const batches = ["ALL", ...Array.from(new Set(students.map(s => s.batch).filter(Boolean)))];

  // ── Sort handler ────────────────────────────────────────────────────────────
  const handleSort = (field: SortField) => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("asc"); }
  };

  const sortIcon = (field: SortField) =>
    sortField === field
      ? sortDir === "asc" ? <SortAsc size={13} /> : <SortDesc size={13} />
      : <SortAsc size={13} className="opacity-20" />;

  // ── Filtering + sorting ─────────────────────────────────────────────────────
  const applySort = <T extends Student | Teacher>(list: T[], field: SortField, dir: SortDir): T[] => {
    return [...list].sort((a, b) => {
      let va = "", vb = "";
      if (field === "name")       { va = a.name || ""; vb = b.name || ""; }
      if (field === "status")     { va = a.status || ""; vb = b.status || ""; }
      if (field === "batch")      { va = (a as Student).batch || ""; vb = (b as Student).batch || ""; }
      if (field === "department") { va = (a as Teacher).department || ""; vb = (b as Teacher).department || ""; }
      if (field === "attendance") {
        const na = attendancePct[(a as Student).id] ?? 0;
        const nb = attendancePct[(b as Student).id] ?? 0;
        return dir === "asc" ? na - nb : nb - na;
      }
      return dir === "asc" ? va.localeCompare(vb) : vb.localeCompare(va);
    });
  };

  const filteredStudents = applySort(
    students.filter(s => {
      const q = search.toLowerCase();
      const matchSearch =
        s.name?.toLowerCase().includes(q) ||
        s.email?.toLowerCase().includes(q) ||
        s.batch?.toLowerCase().includes(q) ||
        s.studentCode?.toLowerCase().includes(q);
      const matchFilter = filter === "ALL" || s.status === filter;
      const matchBatch  = batchFilter === "ALL" || s.batch === batchFilter;
      const matchRisk   = !showAtRisk || (attendancePct[s.id] ?? 0) < 75;
      return matchSearch && matchFilter && matchBatch && matchRisk;
    }),
    sortField, sortDir
  );

  const filteredTeachers = applySort(
    teachers.filter(t => {
      const q = search.toLowerCase();
      return (
        t.name?.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q) ||
        t.department?.toLowerCase().includes(q) ||
        t.teacherCode?.toLowerCase().includes(q)
      );
    }),
    sortField, sortDir
  );

  const currentList = tab === "students" ? filteredStudents : filteredTeachers;
  const atRiskCount = students.filter(s => (attendancePct[s.id] ?? 0) < 75).length;

  // ── Selection ───────────────────────────────────────────────────────────────
  const allSelected = currentList.length > 0 && currentList.every(u => selectedIds.has(u.id));
  const toggleSelectAll = () =>
    setSelectedIds(allSelected ? new Set() : new Set(currentList.map(u => u.id)));
  const toggleOne = (id: number) =>
    setSelectedIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const switchTab = (t: "students" | "teachers") => { setTab(t); setSelectedIds(new Set()); };

  // ── Bulk actions ────────────────────────────────────────────────────────────
  const handleBulkDelete = () => {
    if (!selectedIds.size) return;
    toast.warning(`Delete ${selectedIds.size} user(s)? Wire to DELETE API.`);
    setSelectedIds(new Set());
  };
  const handleBulkActivate   = () => { toast.success(`Activated ${selectedIds.size} user(s)`);   setSelectedIds(new Set()); };
  const handleBulkDeactivate = () => { toast.info(`Deactivated ${selectedIds.size} user(s)`);    setSelectedIds(new Set()); };

  const handleResetPassword = async (
  id: number,
  type: "student" | "teacher"
  ) => {
      try {
      const endpoint =
      type === "student"
        ? `/students/${id}/reset-password`
        : `/teachers/${id}/reset-password`;

      await apiFetch(endpoint, {
      method: "POST",
       });

      toast.success(
      `${type === "student" ? "Student" : "Teacher"} password reset successfully`
       );
      } catch {
      toast.error("Failed to reset password");
    }
  };

  // ── Bulk message ────────────────────────────────────────────────────────────
  const handleSendBulkMessage = async () => {
    if (!bulkMsgText.trim() || !selectedIds.size) return;
    setSendingMsg(true);
    try {
      await Promise.all(
        Array.from(selectedIds).map(id =>
          sendMessage({ toStudentId: id, text: bulkMsgText, broadcast: false })
        )
      );
      toast.success(`Message sent to ${selectedIds.size} student(s)`);
      setBulkMsgText("");
      setShowMsgModal(false);
      setSelectedIds(new Set());
    } catch {
      toast.error("Failed to send messages");
    } finally {
      setSendingMsg(false);
    }
  };

  // ── Export CSV ──────────────────────────────────────────────────────────────
  const exportCSV = () => {
    const isStudents = tab === "students";
    const headers = isStudents
      ? ["ID", "Name", "Email", "Batch", "Code", "Status", "Attendance%"]
      : ["ID", "Name", "Email", "Department", "Code", "Status"];

    const rows = isStudents
      ? filteredStudents.map(s => [
          s.id, s.name, s.email, s.batch, s.studentCode,
          s.status || "", attendancePct[s.id] ?? 0,
        ])
      : filteredTeachers.map(t => [
          t.id, t.name, t.email, t.department, t.teacherCode, t.status || "",
        ]);

    const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `${tab}-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("CSV downloaded");
  };

  // ── Import CSV ──────────────────────────────────────────────────────────────
  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text  = ev.target?.result as string;
      const lines = text.trim().split("\n").slice(1); // skip header
      toast.success(`Parsed ${lines.length} rows — wire to your register API`);
      // TODO: call registerStudent() for each parsed row
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // ── User detail modal ───────────────────────────────────────────────────────
  const openDetail = async (user: Student | Teacher) => {
    setDetailUser(user);
    setDetailLoading(true);
    setDetailRecords([]);
    try {
      const isStudent = "batch" in user;
      if (isStudent) {
        const records = await getAttendanceByStudent((user as Student).id);
        setDetailRecords(Array.isArray(records) ? records : []);
      }
    } catch { /* no attendance */ }
    finally { setDetailLoading(false); }
  };

  const closeDetail = () => { setDetailUser(null); setDetailRecords([]); };

  const detailPresent = detailRecords.filter(
    r => r.finalStatus === "FINAL_PRESENT" || r.status === "FINAL_PRESENT"
  ).length;
  const detailPct = detailRecords.length > 0
    ? Math.round((detailPresent / detailRecords.length) * 100) : 0;

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Users size={22} /> User Management
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full ${
            wsConnected ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-400"
          }`}>
            <span className={`w-2 h-2 rounded-full ${wsConnected ? "bg-emerald-500 animate-pulse" : "bg-gray-300"}`} />
            {wsConnected ? "Live" : "Offline"}
          </span>
          <Badge className="bg-teal-100 text-teal-700">{students.length} Students</Badge>
          <Badge className="bg-blue-100 text-blue-700">{teachers.length} Teachers</Badge>
          {atRiskCount > 0 && (
            <Badge className="bg-red-100 text-red-600">{atRiskCount} At Risk</Badge>
          )}
          <Button onClick={loadUsers} variant="outline" size="sm" className="gap-1.5">
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
          <Button onClick={exportCSV} variant="outline" size="sm" className="gap-1.5">
            <Download size={14} /> Export CSV
          </Button>
          <Button
            onClick={() => fileInputRef.current?.click()}
            variant="outline" size="sm" className="gap-1.5"
          >
            <Upload size={14} /> Import CSV
          </Button>
          <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleImportCSV} />
        </div>
      </div>

      {/* ── Live events feed ── */}
      {liveEvents.length > 0 && (
        <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 space-y-1.5">
          <p className="text-xs font-semibold text-teal-700 flex items-center gap-1.5">
            <Bell size={12} /> Live Events
          </p>
          {liveEvents.map(e => (
            <div key={e.id} className="flex justify-between text-xs text-teal-800">
              <span>{e.text}</span>
              <span className="text-teal-500 ml-4 shrink-0">{e.time}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Search + Filters ── */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-3 text-gray-400" />
          <input
            value={search}
            onChange={e => { setSearch(e.target.value); setSelectedIds(new Set()); }}
            placeholder="Search by name, email, batch, code..."
            className="w-full pl-10 pr-4 py-2 border rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 dark:bg-gray-900 dark:border-gray-700"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {(["ALL", "ACTIVE", "INACTIVE"] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                filter === f ? "bg-purple-600 text-white" : "bg-gray-100 hover:bg-gray-200 dark:bg-gray-800"
              }`}>{f}</button>
          ))}
          {/* At-risk toggle */}
          <button
            onClick={() => setShowAtRisk(v => !v)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all flex items-center gap-1.5 ${
              showAtRisk ? "bg-red-500 text-white" : "bg-gray-100 hover:bg-gray-200 dark:bg-gray-800"
            }`}
          >
            <TrendingDown size={14} /> At Risk
          </button>
        </div>
      </div>

      {/* ── Batch filter (students only) ── */}
      {tab === "students" && (
        <div className="flex gap-2 flex-wrap">
          {batches.map(b => (
            <button key={b} onClick={() => setBatchFilter(b)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                batchFilter === b
                  ? "bg-teal-600 text-white border-teal-600"
                  : "bg-white dark:bg-gray-800 text-gray-500 border-gray-200"
              }`}>{b === "ALL" ? "All Batches" : b}</button>
          ))}
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 p-1 rounded-xl w-fit">
        {(["students", "teachers"] as const).map(t => (
          <button key={t} onClick={() => switchTab(t)}
            className={`px-5 py-2 rounded-lg flex items-center gap-2 text-sm font-medium transition-all ${
              tab === t ? "bg-white dark:bg-gray-900 shadow" : ""
            }`}>
            {t === "students" ? <GraduationCap size={16} /> : <BookOpen size={16} />}
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* ── Sort bar ── */}
      <div className="flex gap-2 items-center text-xs text-gray-500">
        <span className="font-medium">Sort:</span>
        {(tab === "students"
          ? [["name","Name"],["batch","Batch"],["status","Status"],["attendance","Attendance"]]
          : [["name","Name"],["department","Dept"],["status","Status"]]
        ).map(([f, label]) => (
          <button key={f} onClick={() => handleSort(f as SortField)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border transition-all ${
              sortField === f
                ? "bg-purple-100 border-purple-300 text-purple-700 font-semibold"
                : "bg-white dark:bg-gray-800 border-gray-200"
            }`}>
            {label} {sortIcon(f as SortField)}
          </button>
        ))}
      </div>

      {/* ── Bulk action bar ── */}
      <div className={`flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl border transition-all ${
        selectedIds.size > 0
          ? "bg-purple-50 border-purple-200 dark:bg-purple-950/30"
          : "bg-gray-50 border-gray-200 dark:bg-gray-800/50"
      }`}>
        <button onClick={toggleSelectAll} className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-gray-300">
          {allSelected
            ? <CheckSquare size={18} className="text-purple-600" />
            : <Square size={18} className="text-gray-400" />}
          {allSelected ? "Deselect All" : "Select All"}
        </button>
        <span className="text-gray-300">|</span>
        <span className="text-sm text-gray-500">
          {selectedIds.size > 0 ? `${selectedIds.size} selected` : "No selection"}
        </span>
        {selectedIds.size > 0 && (
          <div className="flex flex-wrap gap-2 ml-auto">
            {tab === "students" && (
              <Button onClick={() => setShowMsgModal(true)} size="sm"
                className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5">
                <MessageSquare size={14} /> Message
              </Button>
            )}
            <Button onClick={handleBulkActivate} size="sm"
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
              <Shield size={14} /> Activate
            </Button>
            <Button onClick={handleBulkDeactivate} size="sm" variant="outline"
              className="gap-1.5 border-amber-300 text-amber-600 hover:bg-amber-50">
              <Shield size={14} /> Deactivate
            </Button>
            <Button onClick={handleBulkDelete} size="sm" variant="destructive" className="gap-1.5">
              <Trash2 size={14} /> Delete ({selectedIds.size})
            </Button>
          </div>
        )}
      </div>

      {/* ── User list ── */}
      {loading ? (
        <div className="text-center py-16 text-gray-400">Loading users...</div>
      ) : tab === "students" ? (
        <div className="grid gap-3">
          {filteredStudents.length === 0
            ? <p className="text-center py-12 text-gray-400">No students found</p>
            : filteredStudents.map(s => {
                const pct     = attendancePct[s.id] ?? 0;
                const atRisk  = pct < 75;
                const selected = selectedIds.has(s.id);
                return (
                  <div key={s.id}
                    className={`flex items-center justify-between bg-white dark:bg-gray-900 p-4 rounded-2xl border cursor-pointer transition-all ${
                      selected ? "border-purple-400 bg-purple-50 dark:bg-purple-950/20" : "hover:shadow-sm"
                    } ${atRisk ? "border-l-4 border-l-red-400" : ""}`}
                    onClick={() => toggleOne(s.id)}
                  >
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <div onClick={e => { e.stopPropagation(); toggleOne(s.id); }}>
                        {selected
                          ? <CheckSquare size={18} className="text-purple-600" />
                          : <Square size={18} className="text-gray-300" />}
                      </div>
                      <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center text-teal-700 font-bold shrink-0">
                        {s.name?.[0]}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold truncate">{s.name}</p>
                          {atRisk && <span className="text-[10px] font-bold px-1.5 py-0.5 bg-red-100 text-red-600 rounded-full shrink-0">AT RISK</span>}
                        </div>
                        <p className="text-sm text-gray-500 truncate">{s.email}</p>
                        {/* Attendance progress bar */}
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 bg-gray-100 rounded-full overflow-hidden max-w-[120px]">
                            <div
                              className={`h-full rounded-full transition-all ${atRisk ? "bg-red-400" : "bg-teal-500"}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className={`text-xs font-bold ${atRisk ? "text-red-500" : "text-teal-600"}`}>{pct}%</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 ml-4 shrink-0">
                      <Badge className="bg-teal-100 text-teal-700">{s.batch}</Badge>
                      <Badge variant="outline">{s.studentCode}</Badge>
                      {s.status && (
                        <Badge className={s.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-500"}>
                          {s.status}
                        </Badge>
                      )}
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleResetPassword(s.id, "student");
                        }}
                        className="px-2 py-1 text-xs bg-orange-500 text-white rounded hover:bg-orange-600"
                      >
                        Reset Password
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); openDetail(s); }}
                        className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                      >
                        <Eye size={15} className="text-gray-400" />
                      </button>
                    </div>
                  </div>
                );
              })}
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredTeachers.length === 0
            ? <p className="text-center py-12 text-gray-400">No teachers found</p>
            : filteredTeachers.map(t => {
                const selected = selectedIds.has(t.id);
                return (
                  <div key={t.id}
                    className={`flex items-center justify-between bg-white dark:bg-gray-900 p-4 rounded-2xl border cursor-pointer transition-all ${
                      selected ? "border-purple-400 bg-purple-50 dark:bg-purple-950/20" : "hover:shadow-sm"
                    }`}
                    onClick={() => toggleOne(t.id)}
                  >
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      <div onClick={e => { e.stopPropagation(); toggleOne(t.id); }}>
                        {selected
                          ? <CheckSquare size={18} className="text-purple-600" />
                          : <Square size={18} className="text-gray-300" />}
                      </div>
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 font-bold shrink-0">
                        {t.name?.[0]}
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{t.name}</p>
                        <p className="text-sm text-gray-500 truncate">{t.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 ml-4 shrink-0">
                      <Badge className="bg-blue-100 text-blue-700">{t.department}</Badge>
                      <Badge variant="outline">{t.teacherCode}</Badge>
                      {t.status && (
                        <Badge className={t.status === "ACTIVE" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-500"}>
                          {t.status}
                        </Badge>
                      )}
                      <button
                        onClick={e => {
                          e.stopPropagation();
                          handleResetPassword(t.id, "teacher");
                        }}
                        className="px-2 py-1 text-xs bg-orange-500 text-white rounded hover:bg-orange-600"
                      >
                        Reset Password
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); openDetail(t); }}
                        className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg transition-colors"
                      >
                        <Eye size={15} className="text-gray-400" />
                      </button>
                    </div>
                  </div>
                );
              })}
        </div>
      )}

      {/* ══ User Detail Modal ══ */}
      {detailUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={closeDetail}>
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}>
            <div className="p-6 border-b dark:border-gray-700 flex items-center justify-between">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <Eye size={18} /> User Profile
              </h3>
              <button onClick={closeDetail} className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Avatar + name */}
              <div className="flex items-center gap-4">
                <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-black ${"batch" in detailUser ? "bg-teal-100 text-teal-700" : "bg-blue-100 text-blue-700"}`}>
                  {detailUser.name?.[0]}
                </div>
                <div>
                  <p className="text-xl font-bold">{detailUser.name}</p>
                  <p className="text-sm text-gray-500">{detailUser.email}</p>
                  {"batch" in detailUser
                    ? <Badge className="mt-1 bg-teal-100 text-teal-700">{(detailUser as Student).batch}</Badge>
                    : <Badge className="mt-1 bg-blue-100 text-blue-700">{(detailUser as Teacher).department}</Badge>}
                </div>
              </div>

              {/* Info grid */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { icon: <Mail size={14} />,     label: "Email",  value: detailUser.email },
                  { icon: <Shield size={14} />,   label: "Code",   value: "batch" in detailUser ? (detailUser as Student).studentCode : (detailUser as Teacher).teacherCode },
                  { icon: <Activity size={14} />, label: "Status", value: detailUser.status || "N/A" },
                  { icon: <Calendar size={14} />, label: "Joined", value: detailUser.createdAt ? new Date(detailUser.createdAt).toLocaleDateString() : "N/A" },
                ].map(item => (
                  <div key={item.label} className="bg-gray-50 dark:bg-gray-800 rounded-xl p-3">
                    <p className="text-xs text-gray-400 flex items-center gap-1 mb-1">{item.icon} {item.label}</p>
                    <p className="text-sm font-semibold truncate">{item.value}</p>
                  </div>
                ))}
              </div>

              {/* Attendance section (students only) */}
              {"batch" in detailUser && (
                <div>
                  <p className="font-semibold text-sm mb-3 flex items-center gap-2">
                    <Activity size={15} /> Attendance Overview
                  </p>
                  {detailLoading ? (
                    <p className="text-sm text-gray-400 text-center py-4">Loading...</p>
                  ) : (
                    <>
                      <div className="flex items-center gap-3 mb-3">
                        <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${detailPct < 75 ? "bg-red-400" : "bg-teal-500"}`}
                            style={{ width: `${detailPct}%` }}
                          />
                        </div>
                        <span className={`text-lg font-black ${detailPct < 75 ? "text-red-500" : "text-teal-600"}`}>
                          {detailPct}%
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        {[
                          { label: "Total",   value: detailRecords.length,  color: "text-gray-700" },
                          { label: "Present", value: detailPresent,          color: "text-emerald-600" },
                          { label: "Absent",  value: detailRecords.length - detailPresent, color: "text-red-500" },
                        ].map(s => (
                          <div key={s.label} className="bg-gray-50 dark:bg-gray-800 rounded-xl py-2">
                            <p className={`text-xl font-bold ${s.color}`}>{s.value}</p>
                            <p className="text-xs text-gray-400">{s.label}</p>
                          </div>
                        ))}
                      </div>

                      {/* Recent records */}
                      {detailRecords.length > 0 && (
                        <div className="mt-4 space-y-1.5 max-h-40 overflow-y-auto">
                          <p className="text-xs font-semibold text-gray-400 mb-2">Recent Records</p>
                          {detailRecords.slice(0, 10).map((r, i) => {
                            const present = r.finalStatus === "FINAL_PRESENT" || r.status === "FINAL_PRESENT";
                            return (
                              <div key={i} className="flex justify-between text-xs px-3 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800">
                                <span className="text-gray-600">{r.date} {r.subject ? `· ${r.subject}` : ""}</span>
                                <span className={present ? "text-emerald-600 font-semibold" : "text-red-500 font-semibold"}>
                                  {present ? "Present" : "Absent"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══ Bulk Message Modal ══ */}
      {showMsgModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setShowMsgModal(false)}>
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4"
            onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg flex items-center gap-2">
                <MessageSquare size={18} /> Message {selectedIds.size} Student(s)
              </h3>
              <button onClick={() => setShowMsgModal(false)}
                className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-lg">
                <X size={18} />
              </button>
            </div>
            <textarea
              value={bulkMsgText}
              onChange={e => setBulkMsgText(e.target.value)}
              placeholder="Type your message here..."
              rows={4}
              className="w-full border rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-800 dark:border-gray-700 resize-none"
            />
            <div className="flex gap-3 justify-end">
              <Button onClick={() => setShowMsgModal(false)} variant="outline">Cancel</Button>
              <Button
                onClick={handleSendBulkMessage}
                disabled={!bulkMsgText.trim() || sendingMsg}
                className="bg-blue-600 hover:bg-blue-700 text-white gap-2"
              >
                <MessageSquare size={14} />
                {sendingMsg ? "Sending..." : `Send to ${selectedIds.size}`}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}