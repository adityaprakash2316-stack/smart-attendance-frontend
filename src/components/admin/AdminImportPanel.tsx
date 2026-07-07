// src/components/admin/AdminImportPanel.tsx
import { useState, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Upload, FileText, Users, CheckCircle, XCircle, AlertTriangle,
  Download, RefreshCw, ChevronDown, ChevronUp, Eye, UserPlus, BookOpen
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";

// ── Types ─────────────────────────────────────────────────────────────────────

type ImportMode   = "student" | "teacher";
type ImportStatus = "idle" | "parsing" | "preview" | "importing" | "done";

interface ParsedStudent {
  name:        string;
  email:       string;
  batch:       string;
  studentCode: string;   // roll number — also becomes default password
  semester?:   string;
  department?: string;
  _status?: "ok" | "error" | "duplicate";
  _error?:  string;
}

interface ParsedTeacher {
  name:        string;
  email:       string;
  teacherCode: string;
  department?: string;
  subject?:    string;
  _status?: "ok" | "error" | "duplicate";
  _error?:  string;
}

type ParsedRow = ParsedStudent | ParsedTeacher;

interface ImportResult {
  created:    number;
  skipped:    number;
  failed:     number;
  details:    { name: string; email: string; status: string; reason?: string }[];
}

// ── CSV parser ────────────────────────────────────────────────────────────────

function parseCSV(text: string): string[][] {
  const lines = text.trim().split(/\r?\n/);
  return lines.map(line => {
    const cols: string[] = [];
    let cur = "", inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { inQ = !inQ; continue; }
      if (ch === "," && !inQ) { cols.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    cols.push(cur.trim());
    return cols;
  });
}

function normalise(s: string) { return s.toLowerCase().replace(/[\s_\-]/g, ""); }

function mapStudentRow(headers: string[], row: string[]): ParsedStudent | null {
  const h = headers.map(normalise);
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const i = h.findIndex(x => x.includes(normalise(k)));
      if (i !== -1 && row[i]) return row[i].trim();
    }
    return "";
  };

  const name  = get("name", "fullname", "studentname");
  const email = get("email", "mail");
  const batch = get("batch", "class", "section", "div");
  const code  = get("roll", "rollno", "studentcode", "code", "id", "studentid");

  if (!name || !email) return null;

  return {
    name,
    email,
    batch:       batch || "Unknown",
    studentCode: code  || email.split("@")[0],
    semester:    get("semester", "sem"),
    department:  get("department", "dept", "branch"),
  };
}

function mapTeacherRow(headers: string[], row: string[]): ParsedTeacher | null {
  const h = headers.map(normalise);
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const i = h.findIndex(x => x.includes(normalise(k)));
      if (i !== -1 && row[i]) return row[i].trim();
    }
    return "";
  };

  const name  = get("name", "fullname", "teachername");
  const email = get("email", "mail");
  const code  = get("teacherid", "teachercode", "code", "id", "employeeid");

  if (!name || !email) return null;

  return {
    name,
    email,
    teacherCode: code || email.split("@")[0].toUpperCase(),
    department:  get("department", "dept", "branch"),
    subject:     get("subject", "course"),
  };
}

// ── Main component ────────────────────────────────────────────────────────────

export default function AdminImportPanel() {
  const [mode,        setMode]        = useState<ImportMode>("student");
  const [status,      setStatus]      = useState<ImportStatus>("idle");
  const [rows,        setRows]        = useState<ParsedRow[]>([]);
  const [result,      setResult]      = useState<ImportResult | null>(null);
  const [dragOver,    setDragOver]    = useState(false);
  const [showAll,     setShowAll]     = useState(false);
  const [fileName,    setFileName]    = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // ── File processing ─────────────────────────────────────────────────────────

  const processFile = useCallback(async (file: File) => {
    setFileName(file.name);
    setStatus("parsing");
    setRows([]);
    setResult(null);

    try {
      const ext = file.name.split(".").pop()?.toLowerCase();

      if (ext === "csv") {
        const text = await file.text();
        const grid = parseCSV(text);
        if (grid.length < 2) throw new Error("CSV has no data rows");
        const [headers, ...dataRows] = grid;
        const parsed = dataRows
          .map(r => mode === "student" ? mapStudentRow(headers, r) : mapTeacherRow(headers, r))
          .filter(Boolean) as ParsedRow[];
        if (!parsed.length) throw new Error("No valid rows found — check column headers");
        setRows(parsed.map(r => ({ ...r, _status: "ok" })));
        setStatus("preview");

      } else if (ext === "txt") {
        // tab-separated or comma-separated plain text
        const text = await file.text();
        const sep  = text.includes("\t") ? "\t" : ",";
        const lines = text.trim().split(/\r?\n/);
        const headers = lines[0].split(sep);
        const parsed = lines.slice(1)
          .map(l => {
            const row = l.split(sep);
            return mode === "student" ? mapStudentRow(headers, row) : mapTeacherRow(headers, row);
          })
          .filter(Boolean) as ParsedRow[];
        setRows(parsed.map(r => ({ ...r, _status: "ok" })));
        setStatus("preview");

      } else if (ext === "pdf" || ext === "docx" || ext === "doc") {
        // Send to backend for text extraction
        const formData = new FormData();
        formData.append("file", file);
        formData.append("mode", mode);
        const token = localStorage.getItem("token");
        const res = await fetch(
          `${(await import("@/lib/api")).getApiBase()}/admin/import/parse`,
          {
            method: "POST",
            headers: {
              "ngrok-skip-browser-warning": "true",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: formData,
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || `Server error ${res.status}`);
        }
        const data = await res.json();
        const parsed: ParsedRow[] = (data.rows || []).map((r: ParsedRow) => ({ ...r, _status: "ok" }));
        if (!parsed.length) throw new Error("No rows extracted from file");
        setRows(parsed);
        setStatus("preview");

      } else {
        throw new Error("Unsupported file type. Use CSV, TXT, PDF, DOC, or DOCX.");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to parse file");
      setStatus("idle");
    }
  }, [mode]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  };

  // ── Import ──────────────────────────────────────────────────────────────────

  const runImport = async () => {
    setStatus("importing");
    const endpoint = mode === "student" ? "/admin/import/students" : "/admin/import/teachers";

    try {
      const result: ImportResult = await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify(rows.filter(r => r._status === "ok")),
      });
      setResult(result);
      setStatus("done");
      toast.success(`Import done — ${result.created} created, ${result.skipped} skipped`);
    } catch (e: any) {
      toast.error(e.message || "Import failed");
      setStatus("preview");
    }
  };

  const reset = () => {
    setStatus("idle");
    setRows([]);
    setResult(null);
    setFileName("");
    setShowAll(false);
  };

  // ── Template download ───────────────────────────────────────────────────────

  const downloadTemplate = () => {
    const studentCols = "name,email,batch,studentCode,semester,department";
    const teacherCols = "name,email,teacherCode,department,subject";
    const content = mode === "student" ? studentCols : teacherCols;
    const blob = new Blob([content + "\n"], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url;
    a.download = `${mode}-import-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── Render helpers ──────────────────────────────────────────────────────────

  const validRows   = rows.filter(r => r._status !== "error");
  const invalidRows = rows.filter(r => r._status === "error");
  const displayRows = showAll ? validRows : validRows.slice(0, 8);

  const isStudent = (r: ParsedRow): r is ParsedStudent => mode === "student";

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            <Upload size={22} className="text-purple-600" /> Bulk Import Users
          </h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Import students or teachers from CSV, PDF, or Word files
          </p>
        </div>
        <button onClick={downloadTemplate}
          className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 border rounded-lg hover:bg-gray-50 transition-all text-gray-600">
          <Download size={13} /> Download Template
        </button>
      </div>

      {/* Mode toggle */}
      <div className="flex gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-xl w-fit">
        {(["student", "teacher"] as ImportMode[]).map(m => (
          <button key={m} onClick={() => { setMode(m); reset(); }}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              mode === m
                ? "bg-white dark:bg-gray-700 shadow text-purple-700 dark:text-purple-400"
                : "text-gray-500 hover:text-gray-700"
            }`}>
            {m === "student" ? <Users size={15} /> : <BookOpen size={15} />}
            {m.charAt(0).toUpperCase() + m.slice(1)}s
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">

        {/* ── IDLE: Drop zone ── */}
        {status === "idle" && (
          <motion.div key="drop"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>

            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all ${
                dragOver
                  ? "border-purple-400 bg-purple-50 dark:bg-purple-900/20"
                  : "border-gray-200 dark:border-gray-700 hover:border-purple-300 hover:bg-gray-50 dark:hover:bg-gray-800/50"
              }`}>
              <input ref={fileRef} type="file"
                accept=".csv,.txt,.pdf,.doc,.docx"
                onChange={onFileChange} className="hidden" />

              <div className="flex flex-col items-center gap-4">
                <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all ${
                  dragOver ? "bg-purple-100 dark:bg-purple-800" : "bg-gray-100 dark:bg-gray-800"
                }`}>
                  <Upload size={28} className={dragOver ? "text-purple-600" : "text-gray-400"} />
                </div>
                <div>
                  <p className="font-semibold text-gray-700 dark:text-gray-300">
                    Drop your file here or click to browse
                  </p>
                  <p className="text-sm text-gray-400 mt-1">
                    Supports CSV, TXT, PDF, DOC, DOCX
                  </p>
                </div>
              </div>
            </div>

            {/* Format guide */}
            <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 dark:border-blue-800">
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-400 mb-2">
                Required columns for {mode} import:
              </p>
              {mode === "student" ? (
                <div className="grid grid-cols-2 gap-1 text-xs text-blue-600 dark:text-blue-300">
                  <span>• <b>name</b> — full name</span>
                  <span>• <b>email</b> — login email</span>
                  <span>• <b>batch</b> — e.g. 6A3</span>
                  <span>• <b>studentCode / rollNo</b> — roll number</span>
                  <span>• semester <i>(optional)</i></span>
                  <span>• department <i>(optional)</i></span>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1 text-xs text-blue-600 dark:text-blue-300">
                  <span>• <b>name</b> — full name</span>
                  <span>• <b>email</b> — login email</span>
                  <span>• <b>teacherCode</b> — e.g. T101</span>
                  <span>• department <i>(optional)</i></span>
                  <span>• subject <i>(optional)</i></span>
                </div>
              )}
              <p className="text-xs text-blue-500 dark:text-blue-400 mt-2">
                🔑 Default password = roll number (student) or teacher code (teacher)
              </p>
            </div>
          </motion.div>
        )}

        {/* ── PARSING ── */}
        {status === "parsing" && (
          <motion.div key="parsing"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center py-20 gap-4">
            <div className="w-12 h-12 rounded-full border-4 border-purple-200 border-t-purple-600 animate-spin" />
            <p className="text-gray-500 text-sm">Parsing <b>{fileName}</b>…</p>
          </motion.div>
        )}

        {/* ── PREVIEW ── */}
        {(status === "preview" || status === "importing") && (
          <motion.div key="preview"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="space-y-4">

            {/* Summary bar */}
            <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-800 rounded-xl border">
              <div className="flex items-center gap-3">
                <FileText size={18} className="text-gray-400" />
                <div>
                  <p className="text-sm font-semibold">{fileName}</p>
                  <p className="text-xs text-gray-400">
                    {validRows.length} valid · {invalidRows.length} invalid
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={reset}
                  className="text-xs px-3 py-1.5 border rounded-lg hover:bg-gray-100 transition-all">
                  Change File
                </button>
                <button onClick={runImport} disabled={status === "importing" || !validRows.length}
                  className="flex items-center gap-1.5 text-xs font-semibold px-4 py-1.5 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
                  {status === "importing"
                    ? <><RefreshCw size={13} className="animate-spin" /> Importing…</>
                    : <><UserPlus size={13} /> Import {validRows.length} {mode}s</>
                  }
                </button>
              </div>
            </div>

            {/* Invalid rows warning */}
            {invalidRows.length > 0 && (
              <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{invalidRows.length} row(s) will be skipped — missing required fields (name or email)</span>
              </div>
            )}

            {/* Preview table */}
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-800 text-xs text-gray-500 uppercase tracking-wider">
                    <th className="px-4 py-3 text-left">#</th>
                    <th className="px-4 py-3 text-left">Name</th>
                    <th className="px-4 py-3 text-left">Email</th>
                    {mode === "student"
                      ? <><th className="px-4 py-3 text-left">Batch</th>
                          <th className="px-4 py-3 text-left">Roll / Code</th></>
                      : <><th className="px-4 py-3 text-left">Teacher Code</th>
                          <th className="px-4 py-3 text-left">Subject</th></>
                    }
                    <th className="px-4 py-3 text-left">Password</th>
                    <th className="px-4 py-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {displayRows.map((r, i) => (
                    <tr key={i} className="border-t dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                      <td className="px-4 py-2.5 text-gray-400 text-xs">{i + 1}</td>
                      <td className="px-4 py-2.5 font-medium">{r.name}</td>
                      <td className="px-4 py-2.5 text-gray-500">{r.email}</td>
                      {mode === "student" ? (
                        <>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                              {(r as ParsedStudent).batch}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono text-xs">{(r as ParsedStudent).studentCode}</td>
                        </>
                      ) : (
                        <>
                          <td className="px-4 py-2.5 font-mono text-xs">{(r as ParsedTeacher).teacherCode}</td>
                          <td className="px-4 py-2.5 text-gray-500 text-xs">{(r as ParsedTeacher).subject || "—"}</td>
                        </>
                      )}
                      <td className="px-4 py-2.5">
                        <span className="font-mono text-xs bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">
                          {mode === "student"
                            ? (r as ParsedStudent).studentCode
                            : (r as ParsedTeacher).teacherCode}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="flex items-center gap-1 text-xs text-emerald-600">
                          <CheckCircle size={12} /> Ready
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {validRows.length > 8 && (
                <button onClick={() => setShowAll(p => !p)}
                  className="w-full py-2.5 text-xs text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 flex items-center justify-center gap-1 border-t transition-all">
                  {showAll
                    ? <><ChevronUp size={13} /> Show less</>
                    : <><ChevronDown size={13} /> Show {validRows.length - 8} more rows</>}
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* ── DONE ── */}
        {status === "done" && result && (
          <motion.div key="done"
            initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
            className="space-y-4">

            {/* Result summary */}
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: "Created",  value: result.created, color: "emerald", icon: <CheckCircle size={20} /> },
                { label: "Skipped",  value: result.skipped, color: "amber",   icon: <AlertTriangle size={20} /> },
                { label: "Failed",   value: result.failed,  color: "red",     icon: <XCircle size={20} /> },
              ].map(s => (
                <div key={s.label}
                  className={`bg-${s.color}-50 dark:bg-${s.color}-900/20 border border-${s.color}-200 dark:border-${s.color}-800 rounded-xl p-4 text-center`}>
                  <div className={`flex justify-center mb-1 text-${s.color}-600`}>{s.icon}</div>
                  <p className={`text-3xl font-black text-${s.color}-700 dark:text-${s.color}-400`}>{s.value}</p>
                  <p className="text-xs text-gray-500 mt-1">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Per-row details */}
            {result.details?.length > 0 && (
              <div className="overflow-x-auto rounded-xl border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 dark:bg-gray-800 text-xs text-gray-500 uppercase">
                      <th className="px-4 py-3 text-left">Name</th>
                      <th className="px-4 py-3 text-left">Email</th>
                      <th className="px-4 py-3 text-left">Result</th>
                      <th className="px-4 py-3 text-left">Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.details.map((d, i) => (
                      <tr key={i} className="border-t dark:border-gray-700">
                        <td className="px-4 py-2.5 font-medium">{d.name}</td>
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{d.email}</td>
                        <td className="px-4 py-2.5">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            d.status === "created"   ? "bg-emerald-100 text-emerald-700" :
                            d.status === "skipped"   ? "bg-amber-100 text-amber-700" :
                                                       "bg-red-100 text-red-700"
                          }`}>{d.status}</span>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-gray-400">{d.reason || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex items-center gap-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl border border-blue-100 text-xs text-blue-700">
              🔑 Default password for all created accounts = their roll number / teacher code.
              Students and teachers can change it after first login.
            </div>

            <button onClick={reset}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-xl text-sm font-medium hover:bg-purple-700 transition-all">
              <Upload size={15} /> Import Another File
            </button>
          </motion.div>
        )}

      </AnimatePresence>
    </div>
  );
}