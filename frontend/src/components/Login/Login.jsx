import { useState } from "react";
import { GoogleOAuthProvider, GoogleLogin } from "@react-oauth/google";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api, errorMessage } from "../../api/client";
import { saveTokens } from "../../api/auth";
import "./Auth.css";
import { notify } from "../../ui/notify";

const Login = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ username: "", password: "" });

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const data = await api.post("/api/auth/login/", formData, { auth: false });
      if (data.requires_2fa) {
        navigate("/verify");
        return;
      }
      saveTokens(data);
      navigate("/dashboard");
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  const handleGoogleLogin = async ({ credential }) => {
    try {
      saveTokens(await api.post("/api/auth/google/", { credential }, { auth: false }));
      navigate("/dashboard");
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <PageLayout guest showLanguage>
      <main className="main-content centered">
        <div className="card auth-card">
          <form onSubmit={handleSubmit} className="auth-form">
            <h1>{t("login:title")}</h1>
            <div className="field">
              <label htmlFor="username">{t("login:login_lab")}</label>
              <input
                id="username"
                type="text"
                name="username"
                maxLength="150"
                value={formData.username}
                onChange={handleChange}
                required
                autoComplete="username"
              />
            </div>
            <div className="field">
              <label htmlFor="password">{t("login:pass_lab")}</label>
              <input
                id="password"
                type="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                autoComplete="current-password"
              />
            </div>
            <button type="submit" className="btn-primary btn-block">{t("login:login_btn")}</button>
          </form>

          <div className="auth-divider"><span>{t("common:or")}</span></div>

          <div className="auth-google">
            <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID}>
              <GoogleLogin
                onSuccess={handleGoogleLogin}
                onError={() => notify.error(t("errors:google_login_failed"))}
                theme="filled_black"
                size="large"
                shape="pill"
                text="continue_with"
              />
            </GoogleOAuthProvider>
          </div>

          <button type="button" className="btn-block" onClick={() => navigate("/register")}>
            {t("login:reg_btn")}
          </button>
        </div>
      </main>
    </PageLayout>
  );
};

export default Login;
