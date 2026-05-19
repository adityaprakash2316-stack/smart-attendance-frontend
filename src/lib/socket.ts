import { Client } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { getApiBase } from "./api";

const WS_URL = `${getApiBase()}/ws`;

console.log("[WS] Connecting to:", WS_URL); // ← debug line

const stompClient = new Client({
  webSocketFactory: () => new SockJS(WS_URL),
  reconnectDelay: 5000,

  onConnect: () => {
    console.log("[WS] Connected");
  },

  onDisconnect: () => {
    console.warn("[WS] Disconnected");
  },

  onStompError: (frame) => {
    console.error("[WS] STOMP Error:", frame);
  },

  onWebSocketError: (event) => {
    console.error("[WS] WebSocket Error:", event);
  },
});

export const connectSocket = () => {
  if (!stompClient.active) stompClient.activate();
  return stompClient;
};

export const disconnectSocket = () => {
  if (stompClient.active) stompClient.deactivate();
};

export default stompClient;