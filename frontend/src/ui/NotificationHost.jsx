import { useEffect, useRef, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { dismiss, getSnapshot, showPendingFlash, subscribe } from "./notify";
import "./NotificationHost.css";

const ICONS = { success: "✓", info: "i", warning: "!", error: "✕" };

// Okno potwierdzenia: Enter = potwierdź, Escape / kliknięcie tła = anuluj.
const ConfirmDialog = ({ dialog }) => {
  const { t } = useTranslation();
  const confirmRef = useRef(null);

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") dialog.resolve(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dialog]);

  return (
    <div className="modal-backdrop" onClick={() => dialog.resolve(false)}>
      <div
        className="modal confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`confirm-icon ${dialog.danger ? "danger" : ""}`} aria-hidden="true">
          {dialog.danger ? "!" : "?"}
        </div>
        <h3 id="confirm-title">{dialog.title || t("common:confirm_title")}</h3>
        {dialog.message && <p className="muted">{dialog.message}</p>}
        <div className="actions">
          <button type="button" className="btn-ghost" onClick={() => dialog.resolve(false)}>
            {t("common:cancel")}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={dialog.danger ? "btn-danger solid" : "btn-primary"}
            onClick={() => dialog.resolve(true)}
          >
            {dialog.confirmLabel || t("common:confirm")}
          </button>
        </div>
      </div>
    </div>
  );
};

// Wyświetla powiadomienia i okno potwierdzenia z modułu ./notify (renderowany raz w App).
const NotificationHost = () => {
  const { toasts, confirm } = useSyncExternalStore(subscribe, getSnapshot);

  useEffect(showPendingFlash, []);

  return (
    <>
      <div className="toast-stack" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast ${toast.type}`} role={toast.type === "error" ? "alert" : "status"}>
            <span className="toast-icon" aria-hidden="true">{ICONS[toast.type]}</span>
            <p className="toast-message">{toast.message}</p>
            <button type="button" className="toast-close" aria-label="Close" onClick={() => dismiss(toast.id)}>
              ✕
            </button>
          </div>
        ))}
      </div>

      {confirm && <ConfirmDialog dialog={confirm} />}
    </>
  );
};

export default NotificationHost;
