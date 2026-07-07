// src/App.tsx
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "@/hooks/use-auth";
import ProtectedRoute from "@/components/ProtectedRoute";
import ProtectedDashboard from "@/components/ProtectedDashboard";

import Index from "@/pages/Index";
import LoginPage from "@/pages/LoginPage";
import RegisterPage from "@/pages/RegisterPage";
import StudentDashboard from "@/pages/StudentDashboard";
import TeacherDashboard from "@/pages/TeacherDashboard";
import AdminDashboard from "@/pages/AdminDashboard";
import AnalyticsDashboard from "@/pages/AnalyticsDashboard";
import TimetablePage from "@/pages/TimetablePage";
import NotFound from "@/pages/NotFound";

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" richColors closeButton />

        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Index />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Student Routes */}
          <Route path="/student" element={
            <ProtectedRoute allowedRoles={["student"]}>
              <ProtectedDashboard role="student">
                <StudentDashboard />
              </ProtectedDashboard>
            </ProtectedRoute>
          } />

          {/* Teacher Routes */}
          <Route path="/teacher" element={
            <ProtectedRoute allowedRoles={["teacher"]}>
              <ProtectedDashboard role="teacher">
                <TeacherDashboard />
              </ProtectedDashboard>
            </ProtectedRoute>
          } />

          <Route path="/teacher/analytics" element={
            <ProtectedRoute allowedRoles={["teacher"]}>
              <ProtectedDashboard role="teacher">
                <AnalyticsDashboard />
              </ProtectedDashboard>
            </ProtectedRoute>
          } />

          <Route path="/teacher/timetable" element={
            <ProtectedRoute allowedRoles={["teacher"]}>
              <ProtectedDashboard role="teacher">
                <TimetablePage />
              </ProtectedDashboard>
            </ProtectedRoute>
          } />

          {/* Admin Routes - STRICT: Only Admin */}
          <Route path="/admin" element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <ProtectedDashboard role="admin">
                <AdminDashboard />
              </ProtectedDashboard>
            </ProtectedRoute>
          } />

          {/* Redirects */}
          <Route path="/dashboard" element={<Navigate to="/" replace />} />

          {/* 404 */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}