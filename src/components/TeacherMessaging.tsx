// src/components/TeacherMessaging.tsx
import { useState, useEffect, useCallback } from "react";
import { MessageSquare, Send, Trash2, Users, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { sendMessage, getMessages, deleteMessage, getAllStudents } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

interface Message {
  id:            string;
  fromName:      string;
  fromRole:      string;
  toStudentId?:  number;
  toStudentName?: string;
  broadcast:     boolean;
  text:          string;
  timestamp:     string;
  read:          boolean;
}

interface Student { id: number; name: string; batch: string; }

export default function TeacherMessaging() {
  const { profile } = useAuth();
  const storedTeacher = JSON.parse(localStorage.getItem("teacher") || "{}");
  const teacherName = profile?.name ?? storedTeacher?.name ?? "Teacher";

  const [messages,   setMessages]   = useState<Message[]>([]);
  const [students,   setStudents]   = useState<Student[]>([]);
  const [text,       setText]       = useState("");
  const [mode,       setMode]       = useState<"broadcast" | "individual">("broadcast");
  const [targetId,   setTargetId]   = useState<string>("");
  const [sending,    setSending]    = useState(false);

  const fetchMessages = useCallback(async () => {
    try {
      const data = await getMessages();
      setMessages(Array.isArray(data) ? data : []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    fetchMessages();
    getAllStudents().then(d => setStudents(Array.isArray(d) ? d : [])).catch(() => {});
    const id = setInterval(fetchMessages, 10_000);
    return () => clearInterval(id);
  }, [fetchMessages]);

  const handleSend = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      const target = students.find(s => String(s.id) === targetId);
      await sendMessage({
        fromName:     teacherName,
        fromRole:     "TEACHER",
        broadcast:    mode === "broadcast",
        toStudentId:  mode === "individual" && target ? target.id   : null,
        toStudentName: mode === "individual" && target ? target.name : null,
        text:         text.trim(),
      });
      setText("");
      fetchMessages();
      toast.success(mode === "broadcast" ? "Broadcast sent to all students" : `Message sent to ${target?.name}`);
    } catch { toast.error("Failed to send message"); }
    finally { setSending(false); }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMessage(id);
      setMessages(prev => prev.filter(m => m.id !== id));
      toast.success("Message deleted");
    } catch { toast.error("Failed to delete"); }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <MessageSquare size={18} /> Send Message
      </h2>

      {/* Mode toggle */}
      <div className="flex gap-2">
        <button onClick={() => setMode("broadcast")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border transition-all ${
            mode === "broadcast" ? "bg-teal-600 text-white border-teal-600" : "bg-white text-gray-600 border-gray-200"
          }`}>
          <Users size={14} /> Broadcast
        </button>
        <button onClick={() => setMode("individual")}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border transition-all ${
            mode === "individual" ? "bg-teal-600 text-white border-teal-600" : "bg-white text-gray-600 border-gray-200"
          }`}>
          <User size={14} /> Individual
        </button>
      </div>

      {mode === "individual" && (
        <select value={targetId} onChange={e => setTargetId(e.target.value)}
          className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500">
          <option value="">Select student...</option>
          {students.map(s => (
            <option key={s.id} value={String(s.id)}>{s.name} — {s.batch}</option>
          ))}
        </select>
      )}

      <div className="flex gap-2">
        <textarea value={text} onChange={e => setText(e.target.value)}
          placeholder={mode === "broadcast" ? "Message to all students..." : "Message to selected student..."}
          rows={3}
          className="flex-1 border rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-teal-500" />
        <Button onClick={handleSend} disabled={sending || !text.trim() || (mode === "individual" && !targetId)}
          className="bg-teal-600 hover:bg-teal-700 text-white self-end gap-1.5">
          <Send size={14} /> Send
        </Button>
      </div>

      {/* Sent messages */}
      <h3 className="font-medium text-sm text-gray-600 pt-2 border-t">Sent Messages</h3>
      {messages.length === 0 ? (
        <p className="text-center text-gray-400 text-sm py-4">No messages sent yet.</p>
      ) : (
        <div className="space-y-2 max-h-64 overflow-y-auto">
          {messages.map(m => (
            <div key={m.id} className="flex items-start justify-between border rounded-lg p-3 bg-gray-50">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <Badge className={`text-[10px] ${m.broadcast ? "bg-teal-100 text-teal-700" : "bg-blue-100 text-blue-700"}`}>
                    {m.broadcast ? "📢 Broadcast" : `👤 ${m.toStudentName || "Student"}`}
                  </Badge>
                  <span className="text-[10px] text-gray-400">
                    {m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                  </span>
                </div>
                <p className="text-sm text-gray-700 truncate">{m.text}</p>
              </div>
              <button onClick={() => handleDelete(m.id)} className="ml-2 text-gray-300 hover:text-red-400 transition-colors">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}