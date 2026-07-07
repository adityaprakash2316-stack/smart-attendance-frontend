// src/pages/LoginPage.tsx
// ── UPDATED: passwordChanged flag written correctly for all roles ─────────────

import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Eye, EyeOff, Loader2, GraduationCap, BookOpen, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loginStudent, loginTeacher, loginAdmin } from "@/lib/api";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";

type Role = "student" | "teacher" | "admin";

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [role,     setRole]     = useState<Role>("student");
  const [email,    setEmail]    = useState("");
  const [password, setPassword] = useState("");
  const [showPwd,  setShowPwd]  = useState(false);
  const [loading,  setLoading]  = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email || !password) {
      toast.error("Please fill all fields");
      return;
    }

    setLoading(true);

    try {
      let res: any;

      if (role === "student") {
        res = await loginStudent({ email, password });

        // ── Persist passwordChanged BEFORE navigate so ProtectedDashboard
        //    reads the correct value on the very first render ──────────────
        localStorage.setItem(
          "passwordChanged",
          String(res?.passwordChanged === true)
        );

        const profile = JSON.parse(localStorage.getItem("student") || "{}");
        login(localStorage.getItem("token") || "", "student", profile);
        toast.success("Welcome Student!");
        navigate("/student");

      } else if (role === "admin") {
        res = await loginAdmin({ email, password });

        if (res?.role !== "ADMIN" && res?.role?.toUpperCase() !== "ADMIN") {
          toast.error("This account does not have Admin privileges");
          return;
        }

        // Admins skip the password-change gate entirely — no flag needed,
        // but set it to "true" so ProtectedDashboard never blocks them.
        localStorage.setItem("passwordChanged", "true");

        const profile = JSON.parse(localStorage.getItem("teacher") || "{}");
        login(localStorage.getItem("token") || "", "admin", profile);
        toast.success("Welcome Admin!");
        navigate("/admin");

      } else {
        // Teacher
        res = await loginTeacher({ email, password });

        // ── Same pattern as student ───────────────────────────────────────
        localStorage.setItem(
          "passwordChanged",
          String(res?.passwordChanged === true)
        );

        const profile = JSON.parse(localStorage.getItem("teacher") || "{}");
        login(localStorage.getItem("token") || "", "teacher", profile);
        toast.success("Welcome Teacher!");
        navigate("/teacher");
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Invalid email or password");
    } finally {
      setLoading(false);
    }
  };

  const roleConfig = {
    student: { label: "Student", icon: <GraduationCap size={16} />, color: "bg-teal-600"   },
    teacher: { label: "Teacher", icon: <BookOpen size={16} />,      color: "bg-blue-600"   },
    admin:   { label: "Admin",   icon: <Lock size={16} />,          color: "bg-purple-600" },
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4 bg-cover bg-center relative"
      style={{
        backgroundImage:
          "url('https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=2071&auto=format&fit=crop')",
      }}
    >
      <div className="absolute inset-0 bg-black/50" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md relative z-10"
      >
        {/* Logo & Title */}
        <div className="text-center mb-8">
          <div className="w-24 h-24 mx-auto mb-4 rounded-full bg-white shadow-2xl flex items-center justify-center">
            <img
              src="https://cdn-icons-png.flaticon.com/512/3135/3135715.png"
              alt="Smart Attendance"
              className="w-16 h-16 object-contain"
            />
          </div>
          <h1 className="text-4xl font-bold text-white drop-shadow-lg">Smart Attendance</h1>
          <p className="text-gray-200 text-sm mt-2">Anti-proxy attendance system</p>
        </div>

        {/* Login Card */}
        <div className="backdrop-blur-xl bg-white/15 border border-white/20 rounded-3xl shadow-2xl p-6 space-y-5">
          {/* Role Selector */}
          <div className="flex gap-2 bg-white/10 p-1 rounded-xl">
            {(["student", "teacher", "admin"] as Role[]).map((r) => (
              <button
                key={r}
                onClick={() => setRole(r)}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-all capitalize ${
                  role === r
                    ? `${roleConfig[r].color} text-white shadow-lg`
                    : "text-white/70 hover:text-white"
                }`}
              >
                {roleConfig[r].icon} {roleConfig[r].label}
              </button>
            ))}
          </div>

          {/* Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-white mb-1">
                Email / Student Code
              </label>
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com or STU123"
                className="w-full bg-white/10 border border-white/20 text-white placeholder:text-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-white mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPwd ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-white/10 border border-white/20 text-white placeholder:text-gray-300 rounded-xl px-4 py-3 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-teal-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(!showPwd)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-white/70"
                >
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className={`w-full ${roleConfig[role].color} hover:opacity-90 text-white py-3 rounded-xl text-sm font-semibold shadow-lg`}
            >
              {loading ? (
                <><Loader2 size={16} className="animate-spin mr-2" /> Signing in...</>
              ) : (
                `Sign in as ${roleConfig[role].label}`
              )}
            </Button>
          </form>

          <div className="text-center text-sm text-gray-200">
            Don't have an account?{" "}
            <Link to="/register" className="text-teal-300 font-medium hover:underline">
              Register
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}