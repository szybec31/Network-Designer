// Kontekst otwartego projektu: rola użytkownika, obecność innych osób, zdarzenia na żywo.
//
// <ProjectLiveProvider> jest elementem trasy /project/:id – dołącza do projektu przez WebSocket,
// śledzi, kto jest w projekcie i w którym module, oraz reaguje na odebranie dostępu
// albo usunięcie projektu.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../api/client";
import { notify } from "../ui/notify";
import { live } from "./connection";
import { acquireDocument, releaseDocument } from "./documents";

const ProjectLiveContext = createContext(null);

export const useProjectLive = () => useContext(ProjectLiveContext);

export const useLiveStatus = () => useSyncExternalStore(live.subscribeStatus, live.getStatus);

/** Wywołuje handler dla zdarzeń serwera (np. "buildings.changed", "friends.changed"). */
export function useLiveEvent(names, handler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  const key = [].concat(names).join("|");

  useEffect(() => {
    const wanted = key.split("|");
    return live.on("event", (message) => {
      if (wanted.includes(message.event)) handlerRef.current(message);
    });
  }, [key]);
}

/**
 * Moduł projektu edytowany na żywo.
 * Zwraca { data, setData, loaded, synced, canEdit, lastChange };
 * setData przyjmuje nową wartość albo funkcję (jak setState) – zmiana trafia do innych osób.
 */
export function useLiveDocument(module) {
  const context = useProjectLive();
  const projectId = context?.projectId;
  const [doc, setDoc] = useState(null);

  useEffect(() => {
    if (!projectId) return undefined;
    const document = acquireDocument(projectId, module);
    setDoc(document);
    return () => releaseDocument(document);
  }, [projectId, module]);

  const subscribe = useCallback((listener) => (doc ? doc.subscribeView(listener) : () => {}), [doc]);
  const snapshot = useSyncExternalStore(subscribe, () => doc?.getSnapshot() ?? null);
  const canEdit = Boolean(context?.canEdit);

  const setData = useCallback(
    (next) => {
      if (doc && canEdit) doc.update(next);
    },
    [doc, canEdit]
  );

  return {
    data: snapshot?.data,
    loaded: Boolean(snapshot?.loaded),
    synced: Boolean(snapshot?.synced),
    error: snapshot?.error,
    lastChange: snapshot?.lastChange,
    setData,
    canEdit,
  };
}

// Nazwa modułu z adresu: /project/5/vlan -> "vlan", /project/5 -> "menu"
const moduleFromPath = (pathname) => pathname.split("/")[3] || "menu";

export function ProjectLiveProvider() {
  const { t } = useTranslation();
  const { id } = useParams();
  const projectId = Number(id);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const status = useLiveStatus();
  const [project, setProject] = useState(null);
  const [role, setRole] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [connections, setConnections] = useState({});
  const moduleRef = useRef(moduleFromPath(pathname));
  moduleRef.current = moduleFromPath(pathname);

  // dane projektu (tytuł, rola) – działa także bez WebSocketu
  useEffect(() => {
    setProject(null);
    setRole(null);
    setLoadFailed(false);
    api.get(`/api/projects/${projectId}/`)
      .then((data) => {
        setProject(data);
        setRole(data.role);
      })
      .catch(() => setLoadFailed(true)); // komunikat błędu (403/404) pokazuje otwarta strona
  }, [projectId]);

  useEffect(() => {
    live.joinProject(projectId);
    return () => {
      live.leaveProject(projectId);
      setConnections({});
    };
  }, [projectId]);

  useEffect(() => {
    live.send({ type: "location", module: moduleFromPath(pathname) });
  }, [pathname]);

  const leaveProject = useCallback(
    (message) => {
      notify.warning(message);
      navigate("/dashboard");
    },
    [navigate]
  );

  useEffect(
    () =>
      live.on("*", (message) => {
        switch (message.type) {
          case "joined":
            if (message.project !== projectId) return;
            setRole(message.role);
            setConnections({});
            live.send({ type: "location", module: moduleRef.current });
            return;
          case "presence":
            setConnections((current) => {
              const next = { ...current };
              if (message.action === "leave") delete next[message.conn];
              else next[message.conn] = { user: message.user, module: message.module };
              return next;
            });
            return;
          case "disconnected":
            setConnections({});
            return;
          case "event":
            if (message.project !== projectId) return;
            if (message.event === "project.updated") {
              const { type, event, project: _id, ...fields } = message;
              setProject((current) => (current ? { ...current, ...fields } : current));
            } else if (message.event === "project.deleted") {
              leaveProject(t("live:project_deleted"));
            } else if (message.event === "access.changed") {
              if (message.role === null) {
                leaveProject(t("live:access_revoked"));
              } else {
                setRole(message.role);
                setProject((current) => (current ? { ...current, role: message.role } : current));
                notify.info(t("live:role_changed", { role: t(`live:role_${message.role}`) }));
              }
            }
            return;
          default:
        }
      }),
    [projectId, leaveProject, t]
  );

  // inne osoby w projekcie (jedna pozycja na użytkownika, nawet gdy ma kilka kart)
  const others = useMemo(() => {
    const byUser = new Map();
    Object.values(connections).forEach(({ user, module }) => {
      if (user.id === live.user?.id) return;
      const entry = byUser.get(user.id) ?? { ...user, modules: new Set() };
      if (module) entry.modules.add(module);
      byUser.set(user.id, entry);
    });
    return [...byUser.values()].map((entry) => ({ ...entry, modules: [...entry.modules] }));
  }, [connections]);

  const value = useMemo(
    () => ({
      projectId,
      project,
      setProject,
      role,
      isOwner: role === "owner",
      canEdit: role === "owner" || role === "editor",
      others,
      status,
      loadFailed,
    }),
    [projectId, project, role, others, status, loadFailed]
  );

  return (
    <ProjectLiveContext.Provider value={value}>
      <Outlet />
    </ProjectLiveContext.Provider>
  );
}

/** Strony zarządzające projektem (AI, członkowie, tytuł, przewodnik) – tylko dla właściciela. */
export function OwnerOnly() {
  const context = useProjectLive();
  if (context?.loadFailed) return <Outlet />; // strona sama pokaże błąd dostępu
  if (!context?.role) return null;
  if (context.role !== "owner") return <Navigate to={`/project/${context.projectId}`} replace />;
  return <Outlet />;
}
