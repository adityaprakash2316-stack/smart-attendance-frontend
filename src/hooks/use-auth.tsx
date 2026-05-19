import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface Profile {
  id: number;
  name: string;
  email: string;
  role: string;
  batch?: string;
  semester?: string;
  studentCode?: string;
  teacherCode?: string;
  department?: string;
}

interface AuthContextType {
  profile: Profile | null;
  role: string | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  logout: () => void;
  setProfile: (p: Profile) => void;
  login: (token: string, role: string, profile: Profile) => void;
}

const AuthContext = createContext<AuthContextType>({
  profile: null, role: null, token: null,
  isAuthenticated: false,
  isAdmin: false, isTeacher: false, isStudent: false,
  logout: () => {}, setProfile: () => {}, login: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [role,    setRole]         = useState<string | null>(null);
  const [token,   setToken]        = useState<string | null>(null);

  // Restore session on page refresh
  useEffect(() => {
    const storedToken = localStorage.getItem("token");
    const storedRole  = localStorage.getItem("role"); // "admin" | "teacher" | "student"
    if (!storedToken || !storedRole) return;

    setToken(storedToken);
    setRole(storedRole);

    const key = storedRole === "student" ? "student" : "teacher";
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        setProfileState({
          id:          parsed.id,
          name:        parsed.name,
          email:       parsed.email,
          role:        parsed.role || storedRole.toUpperCase(),
          batch:       parsed.batch,
          semester:    parsed.semester,
          studentCode: parsed.studentCode,
          teacherCode: parsed.teacherCode,
          department:  parsed.department,
        });
      } catch { /* invalid JSON, ignore */ }
    }
  }, []);

  // Called immediately after API login — syncs context without waiting for refresh
  const login = (newToken: string, userRole: string, profileData: Profile) => {
    setToken(newToken);
    setRole(userRole);          // already normalised: "admin" | "teacher" | "student"
    setProfileState(profileData);
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("student");
    localStorage.removeItem("teacher");
    setToken(null);
    setRole(null);
    setProfileState(null);
    window.location.href = "/login";
  };

  const setProfile = (p: Profile) => setProfileState(p);

  // Derive boolean helpers — check both the stored role string AND profile.role
  // so either source alone is enough to confirm admin access
  const isAdmin   = role === "admin"   || profile?.role === "ADMIN";
  const isTeacher = role === "teacher" && profile?.role !== "ADMIN";
  const isStudent = role === "student";

  return (
    <AuthContext.Provider value={{
      profile, role, token,
      isAuthenticated: !!token,
      isAdmin, isTeacher, isStudent,
      logout, setProfile, login,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}