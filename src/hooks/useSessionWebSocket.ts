import { useEffect, useRef, useState, useCallback } from "react";
import { Client, IMessage } from "@stomp/stompjs";
import { getApiBase } from "@/lib/api";

export type SessionEventType = "SESSION_STARTED" | "SESSION_ENDED" | "ATTENDANCE_UPDATED";

export interface SessionNotification {
  type: SessionEventType;
  sessionId: number;
  subject: string;
  classroom?: string;
  batch: string;
  teacherName?: string;
  startTime?: string;
  message?: string;
}

interface UseSessionWebSocketReturn {
  notification: SessionNotification | null;
  connected: boolean;
  clearNotification: () => void;
  error: string | null;
}

const WS_URL = import.meta.env.VITE_WS_URL ?? `${getApiBase()}/ws`;

export function useSessionWebSocket(batch: string | null | undefined): UseSessionWebSocketReturn {
  const clientRef   = useRef<Client | null>(null);
  const [notification, setNotification] = useState<SessionNotification | null>(null);
  const [connected,    setConnected]    = useState(false);
  const [error,        setError]        = useState<string | null>(null);

  const clearNotification = useCallback(() => setNotification(null), []);

  useEffect(() => {
    if (!batch) {
      setNotification(null);
      return;
    }

    const normalizedBatch = batch.toUpperCase().trim().replace(/\s+/g, "");

    if (clientRef.current) {
      clientRef.current.deactivate();
      clientRef.current = null;
    }

    const client = new Client({
      brokerURL: WS_URL.replace(/^http/, "ws") + "/websocket",
      reconnectDelay:    3000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000,

      onConnect: () => {
        setConnected(true);
        setError(null);
        console.log(`✅ WebSocket connected — subscribing to batch: [${normalizedBatch}]`);

        client.subscribe(
          `/topic/sessions/${normalizedBatch}`,
          (message: IMessage) => {
            try {
              const payload: SessionNotification = JSON.parse(message.body);
              console.log("📨 WebSocket message received:", payload);
              setNotification(payload);
            } catch (err) {
              console.error("Failed to parse WebSocket session message:", err);
            }
          }
        );

        client.subscribe(
          `/topic/notifications`,
          (message: IMessage) => {
            try {
              const payload = JSON.parse(message.body);
              console.log("📢 General notification received:", payload);
            } catch (err) {
              console.error("Failed to parse general notification:", err);
            }
          }
        );
      },

      onDisconnect: () => {
        setConnected(false);
        console.log("❌ WebSocket disconnected");
      },

      onStompError: (frame) => {
        console.error("STOMP Error:", frame.headers?.message);
        setError(frame.headers?.message || "WebSocket STOMP error");
        setConnected(false);
      },

      onWebSocketError: (event) => {
        console.error("WebSocket Error:", event);
        setError("Connection to server lost — retrying…");
        setConnected(false);
      },
    });

    clientRef.current = client;
    client.activate();

    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    return () => {
      if (clientRef.current) {
        clientRef.current.deactivate();
        clientRef.current = null;
      }
      setConnected(false);
    };
  }, [batch]);

  return { notification, connected, clearNotification, error };
}


