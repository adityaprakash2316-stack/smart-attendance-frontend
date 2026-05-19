// src/components/NotificationBell.tsx
import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import stompClient from "@/lib/socket";
import { toast } from "sonner";

interface Notification {
  id: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  timestamp: Date;
}

export default function NotificationBell() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    if (!stompClient.active) stompClient.activate();

    stompClient.onConnect = () => {
      stompClient.subscribe("/topic/notifications", (message) => {
        try {
          const notif = JSON.parse(message.body);
          const newNotif: Notification = {
            id: Date.now().toString(),
            title: notif.title || "System Alert",
            message: notif.message,
            type: notif.type || "info",
            timestamp: new Date(),
          };
          setNotifications(prev => [newNotif, ...prev].slice(0, 10));
          toast(notif.message, { description: notif.title });
        } catch {
          console.error("[WS] Failed to parse notification");
        }
      });
    };

    return () => {
      // keep client alive for other components
    };
  }, []);

  const clearAll = () => setNotifications([]);

  return (
    <div className="relative">
      <button
        onClick={() => setShowDropdown(!showDropdown)}
        className="relative p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl transition-colors"
      >
        <Bell size={20} />
        {notifications.length > 0 && (
          <Badge className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] px-1.5 py-0 min-w-[18px] h-[18px] flex items-center justify-center">
            {notifications.length}
          </Badge>
        )}
      </button>

      {showDropdown && (
        <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-gray-900 border dark:border-gray-700 rounded-2xl shadow-xl z-50 max-h-[420px] overflow-hidden">
          <div className="p-4 border-b dark:border-gray-700 flex justify-between items-center">
            <h3 className="font-semibold">Notifications</h3>
            <button
              onClick={clearAll}
              className="text-xs text-gray-500 hover:text-red-500"
            >
              Clear All
            </button>
          </div>

          <div className="max-h-[340px] overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-center py-8 text-gray-400">No new notifications</p>
            ) : (
              notifications.map(notif => (
                <div
                  key={notif.id}
                  className="p-4 border-b dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <p className="font-medium text-sm">{notif.title}</p>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{notif.message}</p>
                  <p className="text-xs text-gray-400 mt-2">
                    {notif.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}