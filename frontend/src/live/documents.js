// Synchronizacja jednego modułu projektu (dokumentu JSON) między kartami przeglądarek.
//
// Stan dokumentu:
//   confirmed – ostatni stan potwierdzony przez serwer (z numerem wersji),
//   pending   – wysłane, jeszcze niepotwierdzone paczki moich operacji,
//   outbox    – moje operacje czekające na wysłanie (wysyłane co FLUSH_MS).
// Widok = confirmed + pending + outbox. Gdy przychodzą cudze operacje, stosujemy je do
// `confirmed` i ponownie nakładamy własne niepotwierdzone zmiany – wszyscy dochodzą do
// stanu serwera, a własne zmiany widać od razu.
//
// Bez połączenia WebSocket (np. serwer bez obsługi ASGI) dokument jest wczytywany przez REST,
// a zmiany zapisywane są PUT-em całego modułu (ostatni zapis wygrywa).
import i18n from "../i18n";
import { api } from "../api/client";
import { notify } from "../ui/notify";
import { CLIENT_ID, live } from "./connection";
import { applyOps, clone, diff } from "./ops";

const FLUSH_MS = 80;
const RESYNC_MS = 1500;
const REST_SAVE_MS = 600;

// moduł -> [adres REST względem /api/projects/:id/, wartość domyślna]
const MODULES = {
  cost: ["cost-estimate", () => []],
  workgroups: ["workgroups", () => []],
  vlan: ["vlans", () => []],
  ipv4: ["ipv4", () => []],
  devices: ["devices", () => []],
  topology: ["topology", () => ({})],
  currency: ["currency", () => ({})],
  mindmap: ["mindmap", () => ({})],
  traffic: ["traffic", () => ({})],
};

// dokumenty pięter: "physical:<floor_id>" -> /api/projects/:id/floors/<floor_id>/physical/
const FLOOR_MODULES = { physical: ["physical", () => ({})] };

/** Adres REST i wartość domyślna dokumentu albo null dla nieznanego modułu. */
export function moduleSpec(module) {
  if (MODULES[module]) return MODULES[module];
  const [kind, floorId] = String(module).split(":");
  const spec = FLOOR_MODULES[kind];
  return spec && /^\d+$/.test(floorId ?? "") ? [`floors/${floorId}/${spec[0]}`, spec[1]] : null;
}

const pathKey = (path) => JSON.stringify(path);

const related = (a, b) => {
  const n = Math.min(a.length, b.length);
  return pathKey(a.slice(0, n)) === pathKey(b.slice(0, n));
};

export class LiveDocument {
  constructor(projectId, module) {
    const spec = moduleSpec(module);
    if (!spec) throw new Error(`Nieznany moduł: ${module}`);
    this.projectId = projectId;
    this.module = module;
    this.url = `/api/projects/${projectId}/${spec[0]}/`;
    this.confirmed = spec[1]();
    this.view = this.confirmed;
    this.version = -1;
    this.loaded = false; // dane wczytane (z serwera WS albo REST)
    this.synced = false; // stan zsynchronizowany przez WebSocket
    this.pending = [];
    this.outbox = [];
    this.buffer = new Map();
    this.batch = 0;
    this.lastChange = null; // { by, remote } – kto ostatnio zmienił dokument
    this.listeners = new Set();
    this.snapshot = this.makeSnapshot();
    this.unsubscribers = [];
  }

  // --- cykl życia ---

  attach() {
    this.unsubscribers = [
      live.on("joined", (msg) => msg.project === this.projectId && this.subscribe()),
      live.on("snapshot", (msg) => this.isMine(msg) && this.onSnapshot(msg)),
      live.on("ops", (msg) => this.isMine(msg) && this.onOps(msg)),
      live.on("rejected", (msg) => msg.module === this.module && this.onRejected(msg)),
      live.on("disconnected", () => this.onDisconnected()),
      live.subscribeStatus(() => this.loadIfOffline()),
    ];
    if (!this.subscribe()) this.loadIfOffline();
  }

  // Bez połączenia z serwerem WebSocket wczytujemy dane przez REST.
  loadIfOffline() {
    if (!this.loaded && !this.loading && (live.status === "offline" || live.status === "idle")) this.loadRest();
  }

  detach() {
    this.flush();
    clearTimeout(this.flushTimer);
    clearTimeout(this.resyncTimer);
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    if (this.restTimer) {
      clearTimeout(this.restTimer);
      this.saveRest();
    }
  }

  isMine(msg) {
    return msg.module === this.module;
  }

  subscribe() {
    if (live.projectId !== this.projectId) return false;
    return live.send({ type: "subscribe", module: this.module });
  }

  // --- tryb bez WebSocketu ---

  loadRest() {
    this.loading = true;
    api.get(this.url)
      .then((data) => {
        this.loading = false;
        if (this.synced) return;
        this.confirmed = data;
        this.loaded = true;
        this.recompute();
      })
      .catch((err) => {
        this.loading = false;
        this.error = err;
        this.notify();
      });
  }

  saveRest() {
    this.restTimer = null;
    api.put(this.url, this.view).catch((err) => notify.error(i18n.t(`errors:${err.code}`, { defaultValue: err.detail })));
  }

  // --- wiadomości z serwera ---

  onSnapshot(msg) {
    this.confirmed = msg.data;
    this.version = msg.version;
    this.loaded = true;
    this.synced = true;
    this.everSynced = true;
    clearTimeout(this.resyncTimer);
    // zmiany zrobione w trybie REST zostały już zapisane PUT-em
    this.drainBuffer();
    this.recompute();
    this.scheduleFlush();
  }

  onOps(msg) {
    if (!this.synced) {
      this.buffer.set(msg.version, msg);
      return;
    }
    if (msg.version <= this.version) {
      this.acknowledge(msg);
      this.recompute();
      return;
    }
    if (msg.version > this.version + 1) {
      // brakuje wcześniejszej wersji – czekamy chwilę, potem prosimy o pełny stan
      this.buffer.set(msg.version, msg);
      clearTimeout(this.resyncTimer);
      this.resyncTimer = setTimeout(() => this.subscribe(), RESYNC_MS);
      return;
    }
    this.applyRemote(msg);
    this.drainBuffer();
    this.recompute();
  }

  applyRemote(msg) {
    this.confirmed = applyOps(this.confirmed, msg.ops);
    this.version = msg.version;
    this.acknowledge(msg);
    const remote = msg.client_id !== CLIENT_ID;
    this.lastChange = { by: msg.by, remote, at: Date.now() };
  }

  drainBuffer() {
    const versions = [...this.buffer.keys()].sort((a, b) => a - b);
    for (const version of versions) {
      const msg = this.buffer.get(version);
      this.buffer.delete(version);
      if (version <= this.version) this.acknowledge(msg);
      else if (version === this.version + 1) this.applyRemote(msg);
      else {
        this.buffer.set(version, msg);
        break;
      }
    }
    if (this.buffer.size === 0) clearTimeout(this.resyncTimer);
  }

  acknowledge(msg) {
    if (msg.client_id === CLIENT_ID) this.pending = this.pending.filter((batch) => batch.batch !== msg.batch);
  }

  onRejected(msg) {
    this.pending = this.pending.filter((batch) => batch.batch !== msg.batch);
    this.recompute();
    notify.error(i18n.t(`errors:${msg.code}`, { defaultValue: msg.detail }));
  }

  onDisconnected() {
    // niepotwierdzone paczki wyślemy ponownie po ponownym połączeniu
    this.outbox = [...this.pending.flatMap((batch) => batch.ops), ...this.outbox];
    this.pending = [];
    this.synced = false;
    this.buffer.clear();
    this.notify();
  }

  // --- zmiany lokalne ---

  update(next) {
    if (!this.loaded) return;
    const value = clone(typeof next === "function" ? next(clone(this.view)) : next);
    const ops = diff(this.view, value);
    if (ops.length === 0) return;

    this.view = value;
    this.lastChange = { by: live.user, remote: false, at: Date.now() };

    // po pierwszej synchronizacji przez WebSocket zmiany czekają w kolejce także w trakcie ponownego łączenia
    if (this.synced || this.everSynced || live.ready) {
      ops.forEach((op) => this.queue(op));
      this.scheduleFlush();
    } else {
      this.confirmed = value;
      clearTimeout(this.restTimer);
      this.restTimer = setTimeout(() => this.saveRest(), REST_SAVE_MS);
    }
    this.notify();
  }

  // Kolejne ustawienia tej samej wartości (np. pozycji przy przeciąganiu) zastępują poprzednie.
  queue(op) {
    if (op.op === "set") {
      for (let i = this.outbox.length - 1; i >= 0; i -= 1) {
        const earlier = this.outbox[i];
        if (!related(earlier.path, op.path)) continue;
        if (earlier.op === "set" && pathKey(earlier.path) === pathKey(op.path)) this.outbox.splice(i, 1);
        break;
      }
    }
    this.outbox.push(op);
  }

  scheduleFlush() {
    if (this.flushTimer || this.outbox.length === 0) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, FLUSH_MS);
  }

  flush() {
    if (this.outbox.length === 0 || !this.synced) return;
    const batch = { batch: (this.batch += 1), ops: this.outbox };
    if (!live.send({ type: "ops", module: this.module, ops: batch.ops, client_id: CLIENT_ID, batch: batch.batch })) {
      return;
    }
    this.pending.push(batch);
    this.outbox = [];
  }

  // --- widok ---

  recompute() {
    const local = [...this.pending.flatMap((batch) => batch.ops), ...this.outbox];
    try {
      this.view = local.length ? applyOps(this.confirmed, local) : this.confirmed;
    } catch {
      this.view = this.confirmed;
    }
    this.notify();
  }

  makeSnapshot() {
    return {
      data: this.view,
      loaded: this.loaded,
      synced: this.synced,
      error: this.error,
      lastChange: this.lastChange,
    };
  }

  notify() {
    this.snapshot = this.makeSnapshot();
    this.listeners.forEach((listener) => listener());
  }

  subscribeView = (listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;
}

// Wspólne dokumenty dla komponentów korzystających z tego samego modułu (licznik odwołań).
const registry = new Map();

export function acquireDocument(projectId, module) {
  const key = `${projectId}:${module}`;
  let entry = registry.get(key);
  if (!entry) {
    entry = { doc: new LiveDocument(projectId, module), refs: 0 };
    registry.set(key, entry);
    entry.doc.attach();
  }
  entry.refs += 1;
  return entry.doc;
}

export function releaseDocument(doc) {
  const key = `${doc.projectId}:${doc.module}`;
  const entry = registry.get(key);
  if (!entry) return;
  entry.refs -= 1;
  if (entry.refs <= 0) {
    registry.delete(key);
    entry.doc.detach();
  }
}
