import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import PasswordRules from "../Profile/PasswordRules";
import { api, errorMessage } from "../../api/client";
import "../Login/Auth.css";
import { notify } from "../../ui/notify";

const EMPTY_FORM = { username: "", password: "", email: "" };

const Register = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [formData, setFormData] = useState(EMPTY_FORM);

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/api/auth/register/", formData, { auth: false });
      notify.success(t("registration:alert_ok"));
      setFormData(EMPTY_FORM);
      navigate("/login");
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <PageLayout guest showLanguage backTo="/login">
      <main className="main-content centered">
        <div className="card auth-card">
          <form onSubmit={handleSubmit} className="auth-form">
            <h1>{t("registration:title")}</h1>
            <div className="field">
              <label htmlFor="reg-username">{t("login:login_lab")}</label>
              <input
                type="text"
                id="reg-username"
                name="username"
                maxLength="150"
                value={formData.username}
                onChange={handleChange}
                required
                autoComplete="username"
              />
            </div>
            <div className="field">
              <label htmlFor="reg-password">{t("login:pass_lab")}</label>
              <input
                type="password"
                id="reg-password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                required
                autoComplete="new-password"
              />
              <PasswordRules />
            </div>
            <div className="field">
              <label htmlFor="reg-email">{t("registration:email")}</label>
              <input
                type="email"
                id="reg-email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                required
                autoComplete="email"
              />
            </div>
            <button type="submit" className="btn-primary btn-block">{t("registration:create_btn")}</button>
          </form>
        </div>
      </main>
    </PageLayout>
  );
};

export default Register;
