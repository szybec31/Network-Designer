// Jedno połączenie WebSocket (ws/live/) na kartę przeglądarki, otwarte, gdy użytkownik jest zalogowany.
//
// - uwierzytelnia się tokenem JWT w pierwszej wiadomości (odświeżonym, gdy wygasa),
// - po zerwaniu łączy się ponownie (z rosnącym odstępem) i znów dołącza do otwartego projektu,
// - rozsyła wiadomości serwera do słuchaczy: live.on("ops", fn), live.on("*", fn).
//
// Protokół – patrz api/live/consumers.py.
import { API_URL, getFreshAccessToken } from "../api/client";
import { newKey } from "./ops";

const RECONNECT_DELAYS_MS = [1000, 2000, 5000, 10000];
const PING_INTERVAL_MS = 25_000;

// identyfikator tej karty – serwer odsyła go przy operacjach, żeby rozpoznać własne zmiany
export const CLIENT_ID = newKey();

function socketUrl() {
  const base = (API_URL || window.location.origin).replace(/\/$/, "");
  return `${base.replace(/^http/, "ws")}/ws/live/`;
}

class LiveConnection {
  ws = null;
  ready = false;
  active = false;
  status = "idle"; // idle | connecting | open | offline
  user = null;
  projectId = null;
  attempt = 0;
  listeners = new Map();
  statusListeners = new Set();
  reconnectTimer = null;
  pingTimer = null;

  start() {
    if (this.active) return;
    this.active = true;
    this.open();
  }

  stop() {
    this.active = false;
    clearTimeout(this.reconnectTimer);
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    this.ready = false;
    this.projectId = null;
    ws?.close();
    this.setStatus("idle");
  }

  open() {
    this.setStatus("connecting");
    let ws;
    try {
      ws = new WebSocket(socketUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = async () => {
      const token = await getFreshAccessToken();
      if (this.ws !== ws) return;
      if (!token) {
        this.stop();
        return;
      }
      ws.send(JSON.stringify({ type: "auth", token }));
    };
    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      try {
        this.handle(JSON.parse(event.data));
      } catch (err) {
        console.error("Błąd obsługi wiadomości WebSocket", err);
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.ready = false;
      clearInterval(this.pingTimer);
      if (!this.active) return;
      this.setStatus("offline");
      this.emit({ type: "disconnected" });
      this.scheduleReconnect();
    };
  }

  scheduleReconnect() {
    if (!this.active) return;
    const delay = RECONNECT_DELAYS_MS[Math.min(this.attempt, RECONNECT_DELAYS_MS.length - 1)];
    this.attempt += 1;
    if (this.status !== "offline") this.setStatus("offline");
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }

  handle(message) {
    if (message.type === "ready") {
      this.attempt = 0;
      this.ready = true;
      this.user = message.user;
      if (this.projectId !== null) this.send({ type: "join", project: this.projectId });
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => this.send({ type: "ping" }), PING_INTERVAL_MS);
      this.setStatus("open");
    }
    this.emit(message);
  }

  emit(message) {
    [message.type, "*"].forEach((type) => {
      this.listeners.get(type)?.forEach((listener) => listener(message));
    });
  }

  /** Nasłuch wiadomości danego typu ("*" = wszystkie); zwraca funkcję wyrejestrowania. */
  on(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
    return () => this.listeners.get(type).delete(listener);
  }

  /** Wysyła wiadomość, jeśli połączenie jest gotowe; zwraca, czy się udało. */
  send(message) {
    if (!this.ready || this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(message));
    return true;
  }

  joinProject(projectId) {
    this.projectId = projectId;
    this.send({ type: "join", project: projectId });
  }

  leaveProject(projectId) {
    if (this.projectId !== projectId) return;
    this.projectId = null;
    this.send({ type: "leave" });
  }

  setStatus(status) {
    this.status = status;
    this.statusListeners.forEach((listener) => listener());
  }

  // do useSyncExternalStore
  subscribeStatus = (listener) => {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  };

  getStatus = () => this.status;
}

export const live = new LiveConnection();
