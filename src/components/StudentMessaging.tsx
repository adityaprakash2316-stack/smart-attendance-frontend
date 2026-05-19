// src/components/StudentMessaging.tsx
import { useState, useEffect, useCallback } from "react";
import { MessageSquare, Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getMessagesForStudent, markMessageRead } from "@/lib/api";
import { useAuth } from "@/hooks/use-auth";

interface Message {
  id:          string;
  fromName:    string;
  fromRole:    string;
  broadcast:   boolean;
  text:        string;
  timestamp:   string;
  read:        boolean;
}

export default function StudentMessaging() {
  const { profile } = useAuth();
  const storedStudent = JSON.parse(localStorage.getItem("student") || "{}");
  const studentId = profile?.id ?? storedStudent?.id;

  const [messages,    setMessages]    = useState<Message[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchMessages = useCallback(async () => {
    if (!studentId) return;
    try {
      const data = await getMessagesForStudent(Number(studentId));
      const msgs: Message[] = Array.isArray(data) ? data : [];
      setMessages(msgs);
      setUnreadCount(msgs.filter(m => !m.read).length);
    } catch { /* ignore */ }
  }, [studentId]);

  useEffect(() => {
    fetchMessages();
    const id = setInterval(fetchMessages, 15_000);
    return () => clearInterval(id);
  }, [fetchMessages]);

  const handleMarkRead = async (id: string) => {
    try {
      await markMessageRead(id);
      setMessages(prev => prev.map(m => m.id === id ? { ...m, read: true } : m));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch { /* ignore */ }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <MessageSquare size={18} /> Messages from Teacher
        </h2>
        {unreadCount > 0 && (
          <Badge className="bg-red-100 text-red-600 text-xs">{unreadCount} unread</Badge>
        )}
      </div>

      <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2 text-xs text-yellow-700 flex items-center gap-2">
        <Bell size={13} /> You can only receive messages. Contact your teacher directly to reply.
      </div>

      {messages.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <MessageSquare size={32} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No messages from your teacher yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((m) => (
            <div key={m.id}
              onClick={() => !m.read && handleMarkRead(m.id)}
              className={`border rounded-lg p-4 cursor-pointer transition-all ${
                m.read ? "bg-gray-50 border-gray-200" : "bg-teal-50 border-teal-300 shadow-sm"
              }`}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-teal-600 text-white text-xs font-bold flex items-center justify-center">
                    {m.fromName?.charAt(0) || "T"}
                  </div>
                  <div>
                    <p className="text-sm font-medium">{m.fromName}</p>
                    <p className="text-xs text-gray-400">Teacher</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={`text-xs ${m.broadcast ? "bg-teal-100 text-teal-700" : "bg-blue-100 text-blue-700"}`}>
                    {m.broadcast ? "📢 Class" : "👤 You"}
                  </Badge>
                  {!m.read && <span className="w-2 h-2 rounded-full bg-red-500" />}
                  <span className="text-xs text-gray-400">
                    {m.timestamp ? new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                  </span>
                </div>
              </div>
              <p className="text-sm text-gray-700 pl-10">{m.text}</p>
              {!m.read && <p className="text-xs text-teal-500 pl-10 mt-1">Click to mark as read</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}