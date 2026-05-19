import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

interface StatsCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: { value: number; positive: boolean };
  variant?: "default" | "primary" | "accent" | "success";
}

const variantStyles = {
  default: "bg-card shadow-soft",
  primary: "gradient-primary text-primary-foreground",
  accent: "gradient-accent text-accent-foreground",
  success: "bg-success text-success-foreground",
};

const StatsCard = ({ title, value, subtitle, icon: Icon, trend, variant = "default" }: StatsCardProps) => {
  const isColored = variant !== "default";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={`rounded-xl p-5 ${variantStyles[variant]}`}
    >
      <div className="flex items-start justify-between mb-3">
        <div className={`p-2 rounded-lg ${isColored ? "bg-primary-foreground/15" : "bg-muted"}`}>
          <Icon className="w-5 h-5" />
        </div>
        {trend && (
          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
            trend.positive
              ? isColored ? "bg-primary-foreground/20" : "bg-success/10 text-success"
              : isColored ? "bg-primary-foreground/20" : "bg-destructive/10 text-destructive"
          }`}>
            {trend.positive ? "+" : ""}{trend.value}%
          </span>
        )}
      </div>
      <p className={`text-2xl font-bold font-display ${isColored ? "" : ""}`}>{value}</p>
      <p className={`text-sm mt-0.5 ${isColored ? "opacity-80" : "text-muted-foreground"}`}>{title}</p>
      {subtitle && <p className={`text-xs mt-1 ${isColored ? "opacity-60" : "text-muted-foreground"}`}>{subtitle}</p>}
    </motion.div>
  );
};

export default StatsCard;
