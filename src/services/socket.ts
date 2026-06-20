"use client";

type Callback = (payload: { title: string; description: string; [key: string]: unknown }) => void;

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080/ws";

class DeviceGuardSocket {
  private ws: WebSocket | null = null;
  private listeners = new Map<string, Set<Callback>>();
  private reconnectTimer: number | null = null;

  constructor() {
    this.connect();
  }

  on(event: string, callback: Callback) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)?.add(callback);
  }

  off(event: string, callback?: Callback) {
    if (!callback) {
      this.listeners.delete(event);
      return;
    }
    this.listeners.get(event)?.delete(callback);
  }

  private connect() {
    if (typeof window === "undefined" || this.ws?.readyState === WebSocket.OPEN) return;
    this.ws = new WebSocket(WS_URL);
    this.ws.onmessage = (message) => {
      try {
        const data = JSON.parse(message.data) as { event: string; payload: Record<string, unknown> };
        this.emit(data.event, data.payload);
        this.emit("deviceguard:alert", {
          title: String(data.payload.title ?? data.event),
          description: String(data.payload.description ?? "Realtime backend event received"),
          ...data.payload
        });
      } catch {
        // Ignore malformed websocket messages.
      }
    };
    this.ws.onclose = () => {
      if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => this.connect(), 2500);
    };
  }

  private emit(event: string, payload: Record<string, unknown>) {
    this.listeners.get(event)?.forEach((callback) => callback({
      title: String(payload.title ?? event),
      description: String(payload.description ?? "Realtime backend event received"),
      ...payload
    }));
  }
}

let socket: DeviceGuardSocket | null = null;

export function getSocket() {
  if (!socket && typeof window !== "undefined") {
    socket = new DeviceGuardSocket();
  }
  return socket;
}
