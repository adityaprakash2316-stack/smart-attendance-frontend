// src/components/ProtectedRoute.tsx
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";

interface Props {
  children: React.ReactNode;
  allowedRoles?: string[];
}

export default function ProtectedRoute({ children, allowedRoles }: Props) {
  const { isAuthenticated, isAdmin, isTeacher, isStudent, role } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Role-based access control
  if (allowedRoles && role) {
    const userRole = role.toLowerCase();

    if (!allowedRoles.includes(userRole)) {
      // Redirect to correct dashboard based on actual role
      if (isAdmin) return <Navigate to="/admin" replace />;
      if (isTeacher) return <Navigate to="/teacher" replace />;
      if (isStudent) return <Navigate to="/student" replace />;
      
      return <Navigate to="/login" replace />;
    }
  }

  return <>{children}</>;
}