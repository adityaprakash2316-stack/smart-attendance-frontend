// src/components/TeacherQrGenerator.tsx
import { useState } from "react";
import { QrCode, RefreshCw, Copy, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { generateQr } from "@/lib/api";
import { toast } from "sonner";

interface Props {
  sessionId: number | null;
}

export default function TeacherQrGenerator({ sessionId }: Props) {
  const [token,      setToken]      = useState<string | null>(null);
  const [expiresAt,  setExpiresAt]  = useState<string | null>(null);
  const [loading,    setLoading]    = useState(false);
  const [copied,     setCopied]     = useState(false);

  const generate = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const res = await generateQr(sessionId);
      setToken(res.token);
      setExpiresAt(res.expiresAt);
      toast.success("QR token generated — valid for 10 minutes");
    } catch {
      toast.error("Failed to generate QR");
    } finally {
      setLoading(false);
    }
  };

  const copyToken = async () => {
    if (!token) return;
    await navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Token copied to clipboard");
  };

  const isExpired = expiresAt ? new Date(expiresAt) < new Date() : false;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm flex items-center gap-2">
          <QrCode size={16} className="text-teal-600" />
          QR Code Attendance
        </h3>
        <Button
          size="sm"
          onClick={generate}
          disabled={loading || !sessionId}
          className="bg-teal-600 hover:bg-teal-700 text-white gap-1.5"
        >
          {loading ? <RefreshCw size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          {token ? "Refresh" : "Generate"}
        </Button>
      </div>

      {!sessionId && (
        <p className="text-xs text-gray-400 text-center py-4">
          Start a session first to generate a QR code.
        </p>
      )}

      {token && !isExpired && (
        <div className="space-y-3">
          {/* Large QR display placeholder */}
          <div className="bg-white border-2 border-teal-200 rounded-xl p-6 text-center">
            <div className="w-32 h-32 mx-auto bg-gray-100 rounded-lg flex items-center justify-center mb-3">
              <QrCode size={64} className="text-teal-600" />
            </div>
            <p className="text-xs text-gray-500 mb-2">Show this to students</p>
            <code className="text-xs font-mono bg-gray-50 border rounded px-2 py-1 break-all">
              {token}
            </code>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Badge className="bg-green-100 text-green-700 text-xs">● Active</Badge>
              {expiresAt && (
                <span className="text-xs text-gray-400">
                  Expires: {new Date(expiresAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              )}
            </div>
            <Button variant="outline" size="sm" onClick={copyToken} className="gap-1.5 text-xs">
              {copied ? <CheckCircle2 size={13} className="text-green-600" /> : <Copy size={13} />}
              {copied ? "Copied!" : "Copy Token"}
            </Button>
          </div>
        </div>
      )}

      {token && isExpired && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-600 text-center">
          QR code expired. Click "Refresh" to generate a new one.
        </div>
      )}
    </div>
  );
}