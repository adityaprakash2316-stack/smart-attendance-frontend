// src/components/ValidationStatusPanel.tsx
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface Check {
  label:  string;
  passed: boolean;
}

interface Props {
  checks: Check[];
}

export default function ValidationStatusPanel({ checks }: Props) {
  const passed = checks.filter(c => c.passed).length;

  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm font-medium">
        <span className="flex items-center gap-1">
          <AlertTriangle size={14} className="text-yellow-500" />
          {passed < checks.length ? "Partial Pass" : "All Checks Passed"}
        </span>
        <span className="text-gray-500 text-xs">{passed}/{checks.length} passed</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {checks.map((c) => (
          <Badge key={c.label} variant="outline"
            className={`text-xs ${c.passed ? "border-green-400 text-green-700" : "border-red-400 text-red-500"}`}>
            {c.label} {c.passed ? "✅" : "❌"}
          </Badge>
        ))}
      </div>
    </div>
  );
}