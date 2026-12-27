import { io } from "socket.io-client";
import { getToken } from "./api";

let socket = null;
let lastToken = null;

export function getSocket() {
  const token = getToken() || "";
  if (socket && lastToken === token) return socket;

  if (socket) {
    try {
      socket.disconnect();
    } catch {}
    socket = null;
  }

  lastToken = token;
  socket = io(window.location.origin, {
    auth: { token },
    transports: ["websocket", "polling"],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1200,
    reconnectionDelayMax: 8000
  });

  return socket;
}

export function refreshSocketAuth() {
  return getSocket();
}

export function disconnectSocket() {
  if (socket) {
    try {
      socket.disconnect();
    } catch {}
    socket = null;
    lastToken = null;
  }
}
