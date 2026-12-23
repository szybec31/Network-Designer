import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import Backend from "i18next-http-backend";

export const LANGUAGES = ["pl", "en"];

// Przestrzenie nazw = pliki public/locales/<język>/<ns>.json
const NAMESPACES = [
  "common", "errors", "login", "code", "registration", "dashboard", "profile",
  "new_project", "menu", "info", "security", "diagram", "ai", "vlan", "ipv4",
  "cost", "device", "floorplan", "physicalSelect", "wifiSelect", "live", "share",
  "workgroups", "currency", "mindmap", "traffic", "physical",
];

i18n
  .use(Backend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    fallbackLng: "pl",
    supportedLngs: LANGUAGES,
    load: "languageOnly", // np. "pl-PL" -> "pl"
    debug: false,
    ns: NAMESPACES,
    defaultNS: "common",
    interpolation: { escapeValue: false }, // React sam zabezpiecza wstawiany tekst
    backend: {
      loadPath: "/locales/{{lng}}/{{ns}}.json",
    },
  });

export default i18n;
