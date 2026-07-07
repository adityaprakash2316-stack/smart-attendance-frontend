/**
 * ForcePasswordChange.tsx  —  v5
 *
 * Key fixes in this version:
 * - Added `done` state: set to true immediately on API success, never reset.
 *   This permanently locks the button and prevents any further submissions,
 *   even if the user clicks rapidly before onComplete() fires.
 * - `canSubmit` now also checks `!done` so the button stays disabled after success.
 * - Replaced useEffect guard with synchronous `alreadyChanged` check at render time.
 *   useEffect fires AFTER render so the form was briefly visible/submittable.
 *   Now if passwordChanged is already true we return null immediately (no flash).
 * - Removed stale standalone "passwordChanged" localStorage key.
 *   ProtectedDashboard reads only from the user object which is rewritten fresh
 *   at every login, so it always reflects the real DB value after an admin reset.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  KeyRound, Eye, EyeOff, ShieldCheck,
  CheckCircle2, AlertTriangle, Loader2, Sparkles,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";

function passwordStrength(pw: string): number {
  let score = 0;
  if (pw.length >= 8)           score++;
  if (/[A-Z]/.test(pw))         score++;
  if (/[0-9]/.test(pw))         score++;
  if (/[^A-Za-z0-9]/.test(pw))  score++;
  return score;
}

const STRENGTH_LABEL = ["Too short", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLOR = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#10b981"];

interface Props {
  onComplete?: () => void;
}

export default function ForcePasswordChange({ onComplete }: Props) {
  const [newPw,    setNewPw]    = useState("");
  const [confirm,  setConfirm]  = useState("");
  const [showNew,  setShowNew]  = useState(false);
  const [showConf, setShowConf] = useState(false);
  const [saving,   setSaving]   = useState(false);
  // ✅ `done` latches to true on first success and never resets.
  // This permanently locks the button even before onComplete() unmounts the form.
  const [done,     setDone]     = useState(false);

  // Role detection — use "role" key as single source of truth
  const role      = localStorage.getItem("role"); // "teacher" | "student"
  const isTeacher = role === "teacher";
  const stored    = JSON.parse(
    localStorage.getItem(isTeacher ? "teacher" : "student") || "{}"
  );

  const userId   = stored.id;
  const userName = stored.name ?? "";
  const endpoint = isTeacher
    ? `/teachers/${userId}/change-password`
    : `/students/${userId}/change-password`;

  // ✅ Synchronous guard — if already changed, render nothing immediately.
  // useEffect-based guard fires AFTER render, leaving a window where the form
  // is briefly visible and submittable. Returning null here closes that window.
  if (stored.passwordChanged === true) {
    onComplete?.();
    return null;
  }

  const strength   = passwordStrength(newPw);
  const pwMatch    = newPw.length > 0 && confirm.length > 0 && newPw === confirm;
  const pwMismatch = confirm.length > 0 && newPw !== confirm;
  // ✅ `done` added to canSubmit — button stays locked permanently after success
  const canSubmit  = pwMatch && strength >= 2 && !saving && !done;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      await apiFetch(endpoint, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // No currentPassword — backend Case A: forced change, no BCrypt verify
          newPassword: newPw,
        }),
      });

      // ✅ Latch done immediately — any further clicks are blocked before
      // React even processes the next render cycle
      setDone(true);

      // Update the user object in localStorage — ProtectedDashboard reads from here
      if (isTeacher) {
        localStorage.setItem("teacher", JSON.stringify({ ...stored, passwordChanged: true }));
      } else {
        localStorage.setItem("student", JSON.stringify({ ...stored, passwordChanged: true }));
      }

      toast.success("Password set! Welcome to your dashboard.");
      onComplete?.();
    } catch (err: any) {
      toast.error(err?.message || "Failed to set password. Please try again.");
      // Only reset saving on error — never on success
      setSaving(false);
    }
    // ✅ No finally block — saving stays true on success so button stays locked
    // until onComplete() unmounts this component
  };

  const inputCls =
    "w-full border border-slate-200 rounded-xl px-4 py-3 text-sm " +
    "focus:outline-none focus:ring-2 focus:ring-slate-800 focus:border-transparent " +
    "bg-slate-50 hover:bg-white transition-colors placeholder:text-slate-300 pr-11";

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0,  scale: 1     }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="w-full max-w-md"
      >
        {/* Warning banner */}
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-6 py-5 mb-4 flex gap-4">
          <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
            <KeyRound size={20} className="text-amber-600" />
          </div>
          <div>
            <p className="font-bold text-amber-900 text-sm">Action required</p>
            <p className="text-amber-800 text-sm mt-0.5">
              {userName
                ? `Hi ${userName.split(" ")[0]}, your`
                : "Your"}{" "}
              account is using a temporary password. Create a private password to continue.
            </p>
          </div>
        </div>

        {/* Form card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-7 space-y-5">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-slate-900 flex items-center justify-center flex-shrink-0">
              <ShieldCheck size={18} className="text-white" />
            </div>
            <div>
              <h1 className="font-bold text-slate-900 text-base">Set your password</h1>
              <p className="text-xs text-slate-400">This replaces your temporary login password</p>
            </div>
          </div>

          {/* New password */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              New password
            </label>
            <div className="relative">
              <input
                type={showNew ? "text" : "password"}
                value={newPw}
                onChange={e => setNewPw(e.target.value)}
                placeholder="Minimum 8 characters"
                className={inputCls}
                onKeyDown={e => e.key === "Enter" && document.getElementById("conf")?.focus()}
              />
              <button
                type="button"
                onClick={() => setShowNew(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                aria-label={showNew ? "Hide password" : "Show password"}
              >
                {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {newPw.length > 0 && (
              <div className="mt-2 space-y-1">
                <div className="flex gap-1">
                  {[0, 1, 2, 3].map(i => (
                    <div key={i} className="flex-1 h-1.5 rounded-full transition-all duration-300"
                      style={{ background: i < strength ? STRENGTH_COLOR[strength] : "#e2e8f0" }} />
                  ))}
                </div>
                <p className="text-[11px] font-semibold" style={{ color: STRENGTH_COLOR[strength] }}>
                  {STRENGTH_LABEL[strength]}
                </p>
              </div>
            )}
          </div>

          {/* Confirm */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Confirm password
            </label>
            <div className="relative">
              <input
                id="conf"
                type={showConf ? "text" : "password"}
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                placeholder="Repeat your new password"
                className={`${inputCls} ${
                  pwMismatch ? "border-red-300 focus:ring-red-400"
                  : pwMatch   ? "border-emerald-300 focus:ring-emerald-400"
                  : ""
                }`}
                onKeyDown={e => e.key === "Enter" && handleSubmit()}
              />
              <button
                type="button"
                onClick={() => setShowConf(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                aria-label={showConf ? "Hide password" : "Show password"}
              >
                {showConf ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <AnimatePresence>
              {pwMismatch && (
                <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-1.5 text-[11px] text-red-500 font-semibold">
                  <AlertTriangle size={11} /> Passwords don't match
                </motion.p>
              )}
              {pwMatch && (
                <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                  className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-semibold">
                  <CheckCircle2 size={11} /> Passwords match
                </motion.p>
              )}
            </AnimatePresence>
          </div>

          {/* Tips */}
          <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 space-y-1.5">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles size={11} aria-hidden="true" /> Password tips
            </p>
            {[
              "At least 8 characters",
              "Mix uppercase and lowercase",
              "Include numbers and symbols",
            ].map(tip => (
              <p key={tip} className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <span className="w-1 h-1 rounded-full bg-slate-300 inline-block flex-shrink-0" />
                {tip}
              </p>
            ))}
          </div>

          {/* Submit */}
          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold py-3 rounded-xl transition-all shadow-sm active:scale-[0.98]"
          >
            {saving
              ? <><Loader2 size={15} className="animate-spin" /> Setting password…</>
              : <><ShieldCheck size={15} /> Set password &amp; continue</>}
          </button>
        </div>
      </motion.div>
    </div>
  );
}