// src/components/NavLink.tsx
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

interface Props {
  to:       string;
  children: React.ReactNode;
  className?: string;
}

export default function NavLink({ to, children, className }: Props) {
  const { pathname } = useLocation();
  const isActive = pathname === to || pathname.startsWith(to + "/");

  return (
    <Link to={to} className={cn(
      "flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all",
      isActive
        ? "bg-teal-600 text-white"
        : "text-gray-600 hover:bg-gray-100 hover:text-gray-900",
      className
    )}>
      {children}
    </Link>
  );
}