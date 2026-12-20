import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api, errorMessage } from "../../api/client";
import { saveTokens } from "../../api/auth";
import "./Auth.css";
import { notify } from "../../ui/notify";

const ConfirmCode = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [code, setCode] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      saveTokens(await api.post("/api/auth/verify-code/", { code }, { auth: false }));
      navigate("/dashboard");
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <PageLayout guest showLanguage backTo="/login">
      <main className="main-content centered">
        <div className="card auth-card">
          <form onSubmit={handleSubmit} className="auth-form">
            <h1>{t("code:title")}</h1>
            <div className="field">
              <label htmlFor="code">{t("code:code")}</label>
              <input
                id="code"
                className="code-input"
                inputMode="numeric"
                type="text"
                name="code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                required
                autoComplete="one-time-code"
              />
            </div>
            <button type="submit" className="btn-primary btn-block">{t("code:check")}</button>
          </form>
        </div>
      </main>
    </PageLayout>
  );
};

export default ConfirmCode;
