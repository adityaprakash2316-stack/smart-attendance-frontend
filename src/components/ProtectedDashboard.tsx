import { useState, useEffect } from "react";
import ForcePasswordChange from "@/components/ForcePasswordChange";

interface Props {
  role:     "student" | "teacher" | "admin";
  children: React.ReactNode;
}

/**
 * Reads the passwordChanged flag ONLY from the user object written at login time.
 *
 * ✅ Why not use localStorage.getItem("passwordChanged") as primary?
 *    That standalone key is set to "true" after the first change, but is NEVER
 *    cleared when the admin resets a password. So if an admin resets and the
 *    student logs in again, the stale "true" value would skip the force-change
 *    screen even though the DB now has passwordChanged = false.
 *
 *    The user object (localStorage "student" / "teacher") is always rewritten
 *    fresh from the server response at every login, so it is the only reliable
 *    source of truth.
 */
function readFlag(role: "student" | "teacher" | "admin"): boolean {
  // Admins never need to force-change
  if (role === "admin") return true;

  // Read from the user object written fresh at login — this always reflects
  // the actual DB value of passwordChanged
  const key  = role === "teacher" ? "teacher" : "student";
  const user = JSON.parse(localStorage.getItem(key) || "{}");
  return user?.passwordChanged === true;
}

export default function ProtectedDashboard({ role, children }: Props) {
  const [passed, setPassed] = useState(() => readFlag(role));

  // Keep in sync if another tab changes storage (e.g. admin resets password)
  useEffect(() => {
    const sync = () => setPassed(readFlag(role));
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [role]);

  if (!passed) {
    return <ForcePasswordChange onComplete={() => setPassed(true)} />;
  }

  return <>{children}</>;
}