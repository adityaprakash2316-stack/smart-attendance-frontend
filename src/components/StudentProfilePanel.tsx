/**
 * StudentProfilePanel.tsx
 *
 * Drop-in profile + password panel for the student dashboard.
 * Mirrors TeacherProfilePanel but adapted for student data shape.
 *
 * Usage — add a "Profile" tab to StudentDashboard:
 *
 *   type ActiveTab = "dashboard" | "messages" | "qr" | "profile";
 *
 *   { v: "profile", icon: <User size={14} />, label: "Profile" }
 *
 *   {activeTab === "profile" && <StudentProfilePanel onPasswordChanged={() => setPasswordChanged(true)} />}
 */

import { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  User, Phone, Camera, FileText,
  KeyRound, Eye, EyeOff, CheckCircle2, Loader2,
  Save, AlertTriangle, Sparkles,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ProfileData {
  nickname: string;
  phone:    string;
  bio:      string;
  photoUrl: string;
}

interface PasswordData {
  current: string;
  next:    string;
  confirm: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const STORAGE_KEY = "student_profile_extra";

function loadLocal(): Partial<ProfileData> {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); }
  catch { return {}; }
}

function saveLocal(data: Partial<ProfileData>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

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

// ── Sub-components ────────────────────────────────────────────────────────────

function SectionHeading({ icon, title, subtitle }: {
  icon: React.ReactNode; title: string; subtitle: string;
}) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600 flex-shrink-0">
        {icon}
      </div>
      <div>
        <p className="text-sm font-bold text-slate-800">{title}</p>
        <p className="text-xs text-slate-400">{subtitle}</p>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{label}</label>
      {children}
    </div>
  );
}

const inputCls =
  "w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm text-slate-800 " +
  "focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent " +
  "bg-slate-50 hover:bg-white transition-colors placeholder:text-slate-300";

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  /** Called after a successful password change so the parent can clear any warning banners */
  onPasswordChanged?: () => void;
}

// ── Main Component ────────────────────────────────────────────────────────────

export default function StudentProfilePanel({ onPasswordChanged }: Props) {
  const stored = JSON.parse(localStorage.getItem("student") || "{}");
  const extra  = loadLocal();

  const [profile, setProfile] = useState<ProfileData>({
    nickname: extra.nickname ?? stored.name     ?? "",
    phone:    extra.phone    ?? stored.phone    ?? "",
    bio:      extra.bio      ?? "",
    photoUrl: extra.photoUrl ?? "",
  });

  const [passwords, setPasswords]         = useState<PasswordData>({ current: "", next: "", confirm: "" });
  const [showPw, setShowPw]               = useState({ current: false, next: false, confirm: false });
  const [savingProfile,  setSavingProfile]  = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [profileSaved,   setProfileSaved]   = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);

  const strength   = passwordStrength(passwords.next);
  const pwMatch    = passwords.next.length > 0 && passwords.confirm.length > 0 && passwords.next === passwords.confirm;
  const pwMismatch = passwords.confirm.length > 0 && passwords.next !== passwords.confirm;

  // ── Photo ─────────────────────────────────────────────────────────────────

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error("Photo must be under 2 MB"); return; }
    const reader = new FileReader();
    reader.onload = () => setProfile(p => ({ ...p, photoUrl: reader.result as string }));
    reader.readAsDataURL(file);
  };

  // ── Save profile ──────────────────────────────────────────────────────────

  const handleSaveProfile = async () => {
    setSavingProfile(true);
    try {
      saveLocal(profile);
      const updated = { ...stored, name: profile.nickname || stored.name };
      localStorage.setItem("student", JSON.stringify(updated));
      setProfileSaved(true);
      setTimeout(() => setProfileSaved(false), 3000);
      toast.success("Profile saved!");
    } catch (err: any) {
      toast.error(err.message || "Failed to save profile");
    } finally {
      setSavingProfile(false);
    }
  };

  // ── Change password ───────────────────────────────────────────────────────

  const handleChangePassword = async () => {
    if (!passwords.current)        { toast.error("Enter your current password"); return; }
    if (passwords.next.length < 8) { toast.error("New password must be at least 8 characters"); return; }
    if (!pwMatch)                  { toast.error("New passwords don't match"); return; }

    setSavingPassword(true);
    try {
      await apiFetch(`/students/${stored.id}/change-password`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          currentPassword: passwords.current,
          newPassword:     passwords.next,
        }),
      });

      // Update both localStorage keys
      localStorage.setItem("passwordChanged", "true");
      localStorage.setItem("student", JSON.stringify({ ...stored, passwordChanged: true }));

      setPasswords({ current: "", next: "", confirm: "" });
      toast.success("Password changed successfully!");

      // Notify parent so it can hide the warning banner immediately
      onPasswordChanged?.();
    } catch (err: any) {
      toast.error(err.message || "Failed to change password. Check your current password.");
    } finally {
      setSavingPassword(false);
    }
  };

  // ── Avatar initials ───────────────────────────────────────────────────────

  const initials = (profile.nickname || stored.name || "S")
    .split(" ").map((w: string) => w[0]).join("").toUpperCase().slice(0, 2);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-2xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-2xl bg-teal-600 flex items-center justify-center">
          <User size={20} className="text-white" />
        </div>
        <div>
          <h2 className="text-lg font-black text-slate-900 tracking-tight">Profile Settings</h2>
          <p className="text-xs text-slate-400">Manage your personal information and account security</p>
        </div>
      </div>

      {/* Read-only student info */}
      <div className="bg-teal-50 border border-teal-200 rounded-2xl px-5 py-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Student code", value: stored.studentCode  || "—" },
          { label: "Batch",        value: stored.batch        || "—" },
          { label: "Semester",     value: stored.semester     || "—" },
          { label: "Department",   value: stored.department   || "—" },
        ].map(item => (
          <div key={item.label}>
            <p className="text-[10px] font-semibold text-teal-600 uppercase tracking-wider mb-0.5">{item.label}</p>
            <p className="text-sm font-bold text-teal-900">{item.value}</p>
          </div>
        ))}
      </div>

      {/* Profile card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
      >
        <SectionHeading
          icon={<User size={16} />}
          title="Personal information"
          subtitle="Update your display name and contact details"
        />

        {/* Photo */}
        <div className="flex items-center gap-5">
          <div className="relative group cursor-pointer" onClick={() => fileRef.current?.click()}>
            {profile.photoUrl ? (
              <img
                src={profile.photoUrl}
                alt="Profile"
                className="w-20 h-20 rounded-2xl object-cover border-2 border-slate-200 shadow-sm"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-teal-500 to-teal-700 flex items-center justify-center shadow-sm">
                <span className="text-xl font-black text-white">{initials}</span>
              </div>
            )}
            <div className="absolute inset-0 rounded-2xl bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Camera size={18} className="text-white" />
            </div>
          </div>
          <div>
            <button
              onClick={() => fileRef.current?.click()}
              className="text-sm font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-2"
            >
              Upload photo
            </button>
            <p className="text-xs text-slate-400 mt-0.5">JPG or PNG, max 2 MB</p>
            {profile.photoUrl && (
              <button
                onClick={() => setProfile(p => ({ ...p, photoUrl: "" }))}
                className="text-xs text-red-500 hover:text-red-700 mt-1"
              >
                Remove photo
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhoto} />
        </div>

        {/* Fields */}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nickname / Display name">
            <div className="relative">
              <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={profile.nickname}
                onChange={e => setProfile(p => ({ ...p, nickname: e.target.value }))}
                placeholder="How you want to be called"
                className={`${inputCls} pl-9`}
              />
            </div>
          </Field>
          <Field label="Phone number">
            <div className="relative">
              <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={profile.phone}
                onChange={e => setProfile(p => ({ ...p, phone: e.target.value }))}
                placeholder="+91 98765 43210"
                className={`${inputCls} pl-9`}
              />
            </div>
          </Field>
        </div>

        <Field label="Bio / About">
          <div className="relative">
            <FileText size={14} className="absolute left-3 top-3.5 text-slate-400" />
            <textarea
              value={profile.bio}
              onChange={e => setProfile(p => ({ ...p, bio: e.target.value }))}
              placeholder="A short intro about yourself..."
              rows={3}
              maxLength={200}
              className={`${inputCls} pl-9 resize-none`}
            />
            <span className="absolute bottom-2.5 right-3 text-[10px] text-slate-300">
              {profile.bio.length}/200
            </span>
          </div>
        </Field>

        {/* Save button */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
          <AnimatePresence>
            {profileSaved && (
              <motion.span
                initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600"
              >
                <CheckCircle2 size={13} /> Saved successfully
              </motion.span>
            )}
          </AnimatePresence>
          <button
            onClick={handleSaveProfile}
            disabled={savingProfile}
            className="ml-auto flex items-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-bold px-5 py-2.5 rounded-xl transition-all shadow-sm active:scale-95"
          >
            {savingProfile
              ? <><Loader2 size={14} className="animate-spin" /> Saving…</>
              : <><Save size={14} /> Save profile</>}
          </button>
        </div>
      </motion.div>

      {/* Password card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5"
      >
        <SectionHeading
          icon={<KeyRound size={16} />}
          title="Change password"
          subtitle="Use a strong password you don't use elsewhere"
        />

        <Field label="Current password">
          <div className="relative">
            <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw.current ? "text" : "password"}
              value={passwords.current}
              onChange={e => setPasswords(p => ({ ...p, current: e.target.value }))}
              placeholder="Enter current password"
              className={`${inputCls} pl-9 pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPw(s => ({ ...s, current: !s.current }))}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label={showPw.current ? "Hide password" : "Show password"}
            >
              {showPw.current ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        </Field>

        <Field label="New password">
          <div className="relative">
            <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw.next ? "text" : "password"}
              value={passwords.next}
              onChange={e => setPasswords(p => ({ ...p, next: e.target.value }))}
              placeholder="Min 8 characters"
              className={`${inputCls} pl-9 pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPw(s => ({ ...s, next: !s.next }))}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label={showPw.next ? "Hide password" : "Show password"}
            >
              {showPw.next ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          {passwords.next.length > 0 && (
            <div className="mt-2 space-y-1">
              <div className="flex gap-1">
                {[0, 1, 2, 3].map(i => (
                  <div key={i} className="flex-1 h-1 rounded-full transition-all duration-300"
                    style={{ background: i < strength ? STRENGTH_COLOR[strength] : "#e2e8f0" }} />
                ))}
              </div>
              <p className="text-[11px] font-semibold" style={{ color: STRENGTH_COLOR[strength] }}>
                {STRENGTH_LABEL[strength]}
              </p>
            </div>
          )}
        </Field>

        <Field label="Confirm new password">
          <div className="relative">
            <KeyRound size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type={showPw.confirm ? "text" : "password"}
              value={passwords.confirm}
              onChange={e => setPasswords(p => ({ ...p, confirm: e.target.value }))}
              placeholder="Repeat new password"
              className={`${inputCls} pl-9 pr-10 ${
                pwMismatch ? "border-red-300 focus:ring-red-400"
                : pwMatch   ? "border-emerald-300 focus:ring-emerald-400"
                : ""
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPw(s => ({ ...s, confirm: !s.confirm }))}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              aria-label={showPw.confirm ? "Hide password" : "Show password"}
            >
              {showPw.confirm ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <AnimatePresence>
            {pwMismatch && (
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-1 text-[11px] text-red-500 font-semibold">
                <AlertTriangle size={11} /> Passwords don't match
              </motion.p>
            )}
            {pwMatch && (
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-1 text-[11px] text-emerald-600 font-semibold">
                <CheckCircle2 size={11} /> Passwords match
              </motion.p>
            )}
          </AnimatePresence>
        </Field>

        <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-3 space-y-1">
          <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles size={11} aria-hidden="true" /> Password tips
          </p>
          {[
            "At least 8 characters",
            "Mix uppercase & lowercase letters",
            "Include numbers and symbols",
          ].map(tip => (
            <p key={tip} className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-slate-300 inline-block flex-shrink-0" />
              {tip}
            </p>
          ))}
        </div>

        <div className="pt-2 border-t border-slate-100">
          <button
            onClick={handleChangePassword}
            disabled={savingPassword || !passwords.current || !pwMatch || strength < 2}
            className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold py-3 rounded-xl transition-all shadow-sm active:scale-[0.98]"
          >
            {savingPassword
              ? <><Loader2 size={14} className="animate-spin" /> Changing password…</>
              : <><KeyRound size={14} /> Change password</>}
          </button>
        </div>
      </motion.div>

    </div>
  );
}