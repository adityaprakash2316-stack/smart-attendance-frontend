import { useState, useRef, useEffect } from "react";
import { MessageSquare, X, Send, Loader2, Bot, User } from "lucide-react";
import { getApiBase } from "@/lib/api";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface Props {
  context: string;
  role: "student" | "admin";
  userName: string;
}

export default function AIChatWidget({ context, role, userName }: Props) {
  const [open, setOpen]         = useState(false);
  const [input, setInput]       = useState("");
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: role === "student"
        ? `Hi ${userName}! I'm your attendance assistant. Ask me anything — your attendance %, which subjects need attention, or when sessions are scheduled.`
        : `Hi ${userName}! I'm the admin assistant. Ask me about at-risk students, batch summaries, today's sessions, or fraud flags.`,
    },
  ]);
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMsg: Message = { role: "user", content: input.trim() };
    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const systemPrompt = `You are an intelligent attendance management assistant for a Smart Attendance System.
The user is a ${role} named ${userName}.

Here is their current data (use this to answer questions accurately):
${context}

Rules:
- Answer only based on the data provided above.
- Be concise, friendly, and helpful.
- If asked about something not in the data, say you don't have that information.
- Format numbers clearly (e.g. "75.5%" not "0.755").
- For admin: highlight at-risk students, fraud flags, and session summaries.
- For student: focus on their personal attendance, risk status, and encouragement.`;

      const token = localStorage.getItem("token");

      const groqMessages = [
        { role: "system", content: systemPrompt },
        ...[...messages, userMsg].map(m => ({ role: m.role, content: m.content })),
      ];

      const response = await fetch(`${getApiBase()}/api/ai/chat`, {
        method: "POST",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({
          model:      "llama-3.3-70b-versatile",   // Best model from your backend
          max_tokens: 1000,
          messages:   groqMessages,
        }),
      });

      if (!response.ok) {
        throw new Error(`Server responded with status: ${response.status}`);
      }

      const data = await response.json();
      
      // Groq response format: { choices: [{ message: { content: "..." } }] }
      const reply = data.choices?.[0]?.message?.content 
                 || "Sorry, I couldn't get a response.";

      setMessages(prev => [...prev, { role: "assistant", content: reply }]);
    } catch (error) {
      console.error("Chat error:", error);
      setMessages(prev => [...prev, {
        role: "assistant",
        content: "Sorry, I'm having trouble connecting. Please try again.",
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setOpen(v => !v)}
        className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-teal-600 hover:bg-teal-700 text-white rounded-full shadow-xl flex items-center justify-center transition-all hover:scale-105"
      >
        {open ? <X size={22} /> : <MessageSquare size={22} />}
      </button>

      {/* Chat panel */}
      {open && (
        <div className="fixed bottom-24 right-6 z-50 w-[360px] max-h-[520px] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 flex flex-col overflow-hidden">

          {/* Header */}
          <div className="bg-teal-600 px-4 py-3 flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <Bot size={18} className="text-white" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm">AI Assistant</p>
              <p className="text-teal-100 text-xs">Powered by Groq</p>
            </div>
            <button onClick={() => setOpen(false)} className="ml-auto text-white/70 hover:text-white">
              <X size={18} />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                  m.role === "assistant" ? "bg-teal-100 text-teal-600" : "bg-purple-100 text-purple-600"
                }`}>
                  {m.role === "assistant" ? <Bot size={14} /> : <User size={14} />}
                </div>
                <div className={`max-w-[75%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                  m.role === "assistant"
                    ? "bg-gray-100 dark:bg-gray-800 text-gray-800 dark:text-gray-200"
                    : "bg-teal-600 text-white"
                }`}>
                  {m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex gap-2">
                <div className="w-7 h-7 rounded-full bg-teal-100 flex items-center justify-center">
                  <Bot size={14} className="text-teal-600" />
                </div>
                <div className="bg-gray-100 dark:bg-gray-800 rounded-2xl px-3 py-2">
                  <Loader2 size={14} className="animate-spin text-teal-500" />
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="p-3 border-t dark:border-gray-700 flex gap-2">
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => e.key === "Enter" && sendMessage()}
              placeholder="Ask anything..."
              className="flex-1 text-sm border rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-teal-500 dark:bg-gray-800 dark:border-gray-700"
            />
            <button
              onClick={sendMessage}
              disabled={!input.trim() || loading}
              className="w-9 h-9 bg-teal-600 hover:bg-teal-700 disabled:bg-gray-200 text-white rounded-xl flex items-center justify-center transition-all"
            >
              <Send size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}