import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import InfoBox from "../InfoBox";
import LanguageSwitch from "./LanguageSwitch";
import PresenceBar from "../../live/PresenceBar";

// Znak logo: trzy połączone węzły sieci
const LogoMark = () => (
  <span className="logo-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <path d="M6 17 12 7l6 10M6 17h12" />
      <circle cx="12" cy="6" r="2.4" fill="currentColor" stroke="none" />
      <circle cx="5.5" cy="17.5" r="2.4" fill="currentColor" stroke="none" />
      <circle cx="18.5" cy="17.5" r="2.4" fill="currentColor" stroke="none" />
    </svg>
  </span>
);

/**
 * Wspólny szkielet strony: nagłówek, panel "Info", treść i stopka.
 * Na stronach projektu nagłówek pokazuje też stan połączenia i osoby obecne w projekcie.
 *
 * @param backTo        ścieżka przycisku "Cofnij" (brak = bez przycisku)
 * @param info          klucze tłumaczeń akapitów panelu Info (brak = bez przycisku Info)
 * @param actions       dodatkowe przyciski w nagłówku
 * @param showLanguage  przełącznik języka PL/EN w nagłówku
 * @param guest         strona dla niezalogowanych – logo nie prowadzi do dashboardu
 * @param children      treść strony (zwykle <main className="main-content">)
 */
const PageLayout = ({ backTo, info, actions, showLanguage = false, guest = false, children }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <div className="page">
      <header className="header">
        <div className={`logo ${guest ? "static" : ""}`} onClick={guest ? undefined : () => navigate("/dashboard")}>
          <LogoMark />
          <span className="logo-text">
            Network <span>Designer</span>
          </span>
        </div>
        <div className="header_buttons">
          <PresenceBar />
          {backTo && <button onClick={() => navigate(backTo)}>← {t("common:back_btn")}</button>}
          {info && <button onClick={() => setInfoOpen(true)}>ⓘ Info</button>}
          {actions}
          {showLanguage && <LanguageSwitch />}
        </div>
      </header>

      {info && (
        <InfoBox isOpen={infoOpen} onClose={() => setInfoOpen(false)} title={t("common:infoboxTitle")}>
          {info.map((key) => (
            <p key={key}>{t(key)}</p>
          ))}
        </InfoBox>
      )}

      {children}

      <footer className="footer">
        <p>{t("common:footer1")}</p>
        <p>{t("common:footer2")}</p>
      </footer>
    </div>
  );
};

export default PageLayout;
