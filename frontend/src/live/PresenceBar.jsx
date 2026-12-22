import { useTranslation } from "react-i18next";
import { useProjectLive } from "./ProjectLive";
import "./live.css";

// Nazwa modułu z adresu -> klucz tłumaczenia (live.json)
const moduleLabel = (t, module) => t(`live:module_${module.replace(/-/g, "_")}`, { defaultValue: module });

/**
 * Pasek współpracy w nagłówku strony projektu: stan połączenia, rola (tylko odczyt)
 * i awatary osób, które mają ten projekt otwarty (podpowiedź: w którym module są).
 */
const PresenceBar = () => {
  const { t } = useTranslation();
  const context = useProjectLive();
  if (!context) return null;

  const { others, status, role } = context;
  const statusText = t(`live:status_${status === "open" ? "open" : status === "connecting" ? "connecting" : "offline"}`);

  return (
    <div className="presence-bar">
      {role === "viewer" && <span className="badge">{t("live:read_only")}</span>}

      {others.length > 0 && (
        <ul className="presence-avatars" aria-label={t("live:here_now")}>
          {others.slice(0, 5).map((user) => (
            <li
              key={user.id}
              className="presence-avatar"
              title={`${user.username} – ${user.modules.map((m) => moduleLabel(t, m)).join(", ") || t("live:module_menu")}`}
            >
              {user.username.charAt(0).toUpperCase()}
            </li>
          ))}
          {others.length > 5 && <li className="presence-avatar more">+{others.length - 5}</li>}
        </ul>
      )}

      <span className={`live-status ${status}`} title={statusText}>
        <span className="live-dot" aria-hidden="true" />
        <span className="live-status-text">{statusText}</span>
      </span>
    </div>
  );
};

export default PresenceBar;
