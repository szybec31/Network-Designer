import { useTranslation } from "react-i18next";

// Lista wymagań polityki haseł (rejestracja i zmiana hasła).
const PasswordRules = () => {
  const { t } = useTranslation();

  return (
    <div className="password-rules">
      <span>{t("registration:title_rule")}</span>
      <ul>
        {["rule1", "rule2", "rule3", "rule4", "rule5"].map((rule) => (
          <li key={rule}>{t(`registration:${rule}`)}</li>
        ))}
      </ul>
    </div>
  );
};

export default PasswordRules;
