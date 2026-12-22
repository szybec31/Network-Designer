import { useTranslation } from "react-i18next";
import { useProjectLive } from "./ProjectLive";

/**
 * Krótka informacja pod modułem: jak zapisują się zmiany (na żywo / bez połączenia / tylko odczyt)
 * i kto ostatnio zmienił dane.
 */
const LiveNote = ({ lastChange, canEdit }) => {
  const { t } = useTranslation();
  const context = useProjectLive();
  const online = context?.status === "open";

  let text;
  if (!canEdit) text = t("live:note_read_only");
  else text = online ? t("live:note_autosave") : t("live:note_offline");

  return (
    <p className="live-change">
      {text}
      {lastChange?.remote && lastChange.by && (
        <>
          {" "}
          {t("live:last_change")} <strong>{lastChange.by.username}</strong>,{" "}
          {new Date(lastChange.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.
        </>
      )}
    </p>
  );
};

export default LiveNote;
