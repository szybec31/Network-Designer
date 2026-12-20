import { useTranslation } from "react-i18next";
import { LANGUAGES } from "../../i18n";

const LanguageSwitch = () => {
  const { i18n } = useTranslation();
  const current = i18n.resolvedLanguage;

  return (
    <div className="lang-switch">
      {LANGUAGES.map((lng) => (
        <button key={lng} className={current === lng ? "active" : ""} onClick={() => i18n.changeLanguage(lng)}>
          {lng.toUpperCase()}
        </button>
      ))}
    </div>
  );
};

export default LanguageSwitch;
