import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { motion } from "framer-motion";

export default function Index() {
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem("token");
    const role = localStorage.getItem("role");

    setTimeout(() => {
      if (!token) {
        navigate("/login");
        return;
      }

      if (role === "student") navigate("/student");
      else if (role === "teacher") navigate("/teacher");
      else if (role === "admin") navigate("/admin");
      else navigate("/login");
    }, 2000);
  }, [navigate]);

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-cover bg-center relative"
      style={{
        backgroundImage:
          "url('https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=2071&auto=format&fit=crop')",
      }}
    >
      {/* Dark Overlay */}
      <div className="absolute inset-0 bg-black/60"></div>

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="relative z-10 text-center"
      >
        {/* Logo */}
        <div className="w-28 h-28 mx-auto rounded-full bg-white shadow-2xl flex items-center justify-center mb-6">
          <img
            src="https://cdn-icons-png.flaticon.com/512/3135/3135715.png"
            alt="Smart Attendance"
            className="w-16 h-16 object-contain"
          />
        </div>

        {/* Title */}
        <h1 className="text-4xl font-bold text-white mb-2 drop-shadow-lg">
          Smart Attendance
        </h1>

        <p className="text-gray-200 text-sm mb-6">
          Secure • Smart • Anti-Proxy Attendance System
        </p>

        {/* Loader */}
        <div className="flex items-center justify-center gap-2 text-white">
          <Loader2 size={20} className="animate-spin" />
          <span className="text-sm font-medium">
            Loading Dashboard...
          </span>
        </div>
      </motion.div>
    </div>
  );
}