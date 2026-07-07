// src/components/VerificationDashboard.tsx
import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck, ShieldX, Clock, Users,
  CheckCircle2, XCircle, AlertTriangle,
  Loader2, X,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";
import {
  useVerificationSocket,
  VerificationUpdatePayload,
  VerificationClosedPayload,
} from "@/hooks/useVerificationSocket";

interface StudentResult {
  studentId:   number;
  studentName: string;
  status:      "VERIFIED" | "FAILED" | "TIMED_OUT" | "PENDING";
}

interface Summary {
  verified: number;
  failed:   number;
  timedOut: number;
}

interface Props {
  verificationSessionId: number;
  teacherId:             number;
  attendanceSessionId:   number;
  batch:                 string;
  subject:               string;
  timeoutSeconds:        number;
  expiresAt:             string;
  totalStudents:         number;
  onClose: () => void;
}

export default function VerificationDashboard({
  verificationSessionId,
  teacherId,
  attendanceSessionId,
  batch,
  subject,
  timeoutSeconds,
  expiresAt,
  totalStudents,
  onClose,
}: Props) {
  const [results,   setResults]   = useState<Map<number, StudentResult>>(new Map());
  const [summary,   setSummary]   = useState<Summary | null>(null);
  const [isClosed,  setIsClosed]  = useState(false);
  const [closing,   setClosing]   = useState(false);
  const [timeLeft,  setTimeLeft]  = useState(timeoutSeconds);

  // ── Countdown ─────────────────────────────────────────────────────────────
  // Drive from a simple interval; exact close is handled by backend scheduler
  useState(() => {
    const end = new Date(expiresAt).getTime();
    const tick = setInterval(() => {
      const rem = Math.max(0, Math.round((end - Date.now()) / 1000));
      setTimeLeft(rem);
      if (rem === 0) clearInterval(tick);
    }, 1000);
    return () => clearInterval(tick);
  });

  // ── WebSocket ─────────────────────────────────────────────────────────────

  const handleMessage = useCallback((payload: any) => {
    if (payload.type === "VERIFICATION_UPDATE") {
      const p = payload as VerificationUpdatePayload;
      setResults(prev => {
        const next = new Map(prev);
        next.set(p.studentId, {
          studentId:   p.studentId,
          studentName: p.studentName,
          status:      p.status,
        });
        return next;
      });
    }

    if (payload.type === "VERIFICATION_CLOSED") {
      const p = payload as VerificationClosedPayload;
      setIsClosed(true);
      if (p.summary) setSummary(p.summary);
    }
  }, []);

  useVerificationSocket({
    role:      "teacher",
    id:        teacherId,
    onMessage: handleMessage,
  });

  // ── Manual close ──────────────────────────────────────────────────────────

  const handleClose = async () => {
    setClosing(true);
    try {
      await apiFetch(`/verification/${verificationSessionId}/close`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ teacherId }),
      });
      toast.success("Verification session closed.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to close session.");
    } finally {
      setClosing(false);
    }
  };

  // ── Derived counts ────────────────────────────────────────────────────────

  const resultList  = Array.from(results.values());
  const verified    = resultList.filter(r => r.status === "VERIFIED").length;
  const failed      = resultList.filter(r => r.status === "FAILED").length;
  const responded   = resultList.length;
  const pending     = Math.max(0, totalStudents - responded);

  const timerColor =
    timeLeft > 30 ? "text-emerald-600" :
    timeLeft > 10 ? "text-amber-500"   :
                    "text-red-500";

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 16 }}
        animate={{ opacity: 1, scale: 1,    y: 0  }}
        exit={{    opacity: 0, scale: 0.95, y: 16 }}
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="bg-slate-900 px-6 py-4 flex items-center justify-between flex-shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck size={16} className="text-white" />
              <span className="text-white font-bold text-sm">Live Presence Verification</span>
            </div>
            <p className="text-slate-400 text-xs mt-0.5">
              {batch} · {subject}
            </p>
          </div>
          <div className="flex items-center gap-3">
            {!isClosed && (
              <div className={`font-mono font-bold text-sm flex items-center gap-1 ${timerColor}`}>
                <Clock size={13} />
                {String(Math.floor(timeLeft / 60)).padStart(2, "0")}:
                {String(timeLeft % 60).padStart(2, "0")}
              </div>
            )}
            {isClosed && (
              <span className="text-xs bg-slate-700 text-slate-300 px-2 py-1 rounded-lg">
                Closed
              </span>
            )}
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white transition-colors"
              aria-label="Dismiss panel"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* ── Summary cards ──────────────────────────────────────────────── */}
        <div className="grid grid-cols-3 gap-3 p-4 flex-shrink-0 border-b border-slate-100">
          <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-emerald-700">
              {isClosed ? (summary?.verified ?? verified) : verified}
            </p>
            <p className="text-[11px] text-emerald-600 font-semibold mt-0.5 flex items-center justify-center gap-1">
              <CheckCircle2 size={10} /> Verified
            </p>
          </div>
          <div className="bg-red-50 border border-red-100 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-red-600">
              {isClosed ? (summary?.failed ?? failed) : failed}
            </p>
            <p className="text-[11px] text-red-500 font-semibold mt-0.5 flex items-center justify-center gap-1">
              <XCircle size={10} /> Failed
            </p>
          </div>
          <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-center">
            <p className="text-2xl font-bold text-amber-600">
              {isClosed ? (summary?.timedOut ?? pending) : pending}
            </p>
            <p className="text-[11px] text-amber-600 font-semibold mt-0.5 flex items-center justify-center gap-1">
              <Clock size={10} /> {isClosed ? "Timed Out" : "Pending"}
            </p>
          </div>
        </div>

        {/* ── Progress bar ────────────────────────────────────────────────── */}
        {!isClosed && (
          <div className="px-4 pt-2 flex-shrink-0">
            <div className="flex justify-between text-[11px] text-slate-500 mb-1">
              <span>{responded} of {totalStudents} responded</span>
              <span>{verified}/{totalStudents} verified</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-emerald-500 rounded-full"
                animate={{ width: `${totalStudents > 0 ? (verified / totalStudents) * 100 : 0}%` }}
                transition={{ duration: 0.4 }}
              />
            </div>
          </div>
        )}

        {/* ── Student list ─────────────────────────────────────────────────── */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
            <Users size={10} className="inline mr-1" />
            Student Results
          </p>

          <AnimatePresence initial={false}>
            {resultList
              .sort((a, b) => {
                const order = { VERIFIED: 0, FAILED: 1, TIMED_OUT: 2, PENDING: 3 };
                return order[a.status] - order[b.status];
              })
              .map(r => (
                <motion.div
                  key={r.studentId}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0   }}
                  exit={{    opacity: 0, x:  10  }}
                  className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-xl px-4 py-2.5"
                >
                  <span className="text-sm font-medium text-slate-700">{r.studentName}</span>
                  <StatusBadge status={r.status} />
                </motion.div>
              ))}
          </AnimatePresence>

          {resultList.length === 0 && (
            <div className="text-center py-10 text-slate-400 text-sm">
              <ShieldCheck size={28} className="mx-auto mb-2 opacity-30" />
              Waiting for students to respond…
            </div>
          )}
        </div>

        {/* ── Footer ─────────────────────────────────────────────────────── */}
        {!isClosed && (
          <div className="p-4 border-t border-slate-100 flex-shrink-0">
            <button
              onClick={handleClose}
              disabled={closing}
              className="w-full flex items-center justify-center gap-2 border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 text-sm font-semibold py-2.5 rounded-xl transition-all"
            >
              {closing
                ? <><Loader2 size={14} className="animate-spin" /> Closing…</>
                : <><ShieldX size={14} /> End Verification Early</>}
            </button>
          </div>
        )}

        {isClosed && (
          <div className="p-4 border-t border-slate-100 flex-shrink-0">
            <div className="bg-slate-50 rounded-xl px-4 py-3 text-center">
              <p className="text-sm font-bold text-slate-700">Verification Complete</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {summary?.verified ?? verified} of {totalStudents} students verified
              </p>
            </div>
            <button
              onClick={onClose}
              className="w-full mt-3 bg-slate-900 hover:bg-slate-700 text-white text-sm font-bold py-2.5 rounded-xl transition-all"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Timer progress bar at bottom */}
        {!isClosed && (
          <div className="h-1 bg-slate-100 flex-shrink-0">
            <motion.div
              className={`h-full transition-colors duration-1000 ${
                timeLeft > 30 ? "bg-emerald-500" :
                timeLeft > 10 ? "bg-amber-400"   :
                                "bg-red-500"
              }`}
              style={{ width: `${(timeLeft / timeoutSeconds) * 100}%` }}
              transition={{ duration: 1, ease: "linear" }}
            />
          </div>
        )}
      </motion.div>
    </div>
  );
}

// ── Status badge helper ────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: StudentResult["status"] }) {
  switch (status) {
    case "VERIFIED":
      return (
        <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
          <CheckCircle2 size={10} /> Verified
        </span>
      );
    case "FAILED":
      return (
        <span className="flex items-center gap-1 text-[11px] font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-full">
          <XCircle size={10} /> Failed
        </span>
      );
    case "TIMED_OUT":
      return (
        <span className="flex items-center gap-1 text-[11px] font-bold text-amber-600 bg-amber-100 px-2 py-0.5 rounded-full">
          <Clock size={10} /> Timed Out
        </span>
      );
    default:
      return (
        <span className="flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
          <AlertTriangle size={10} /> Pending
        </span>
      );
  }
}