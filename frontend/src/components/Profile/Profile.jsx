import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { GoogleOAuthProvider, GoogleLogin } from "@react-oauth/google";
import PageLayout from "../Layout/PageLayout";
import PasswordRules from "./PasswordRules";
import { api } from "../../api/client";
import { useApiNotify, useApiError } from "../../hooks/useApiError";
import "./Profile.css";
import { notify } from "../../ui/notify";

const DAY_MS = 1000 * 60 * 60 * 24;
const EMPTY_PASSWORDS = { old_password: "", new_password: "" };

const Profile = () => {
  const { t } = useTranslation();
  const handleError = useApiError();
  const notifyError = useApiNotify();
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [passwords, setPasswords] = useState(EMPTY_PASSWORDS);

  useEffect(() => {
    api.get("/api/users/me/")
      .then(setUser)
      .catch((err) => setError(handleError(err)));
  }, [handleError]);

  const updateProfile = async (changes, successKey) => {
    try {
      setUser(await api.patch("/api/users/me/", changes));
      notify.success(t(successKey));
      return true;
    } catch (err) {
      notifyError(err);
      return false;
    }
  };

  const changeUsername = async (e) => {
    e.preventDefault();
    if (await updateProfile({ username: newUsername }, "profile:username_changed")) setNewUsername("");
  };

  const changeEmail = async (e) => {
    e.preventDefault();
    if (await updateProfile({ email: newEmail }, "profile:email_changed")) setNewEmail("");
  };

  const changePassword = async (e) => {
    e.preventDefault();
    try {
      await api.post("/api/users/me/password/", passwords);
      notify.success(t("profile:password_changed"));
      setPasswords(EMPTY_PASSWORDS);
    } catch (err) {
      notifyError(err);
    }
  };

  const connectGoogle = async ({ credential }) => {
    try {
      await api.post("/api/users/me/google/", { credential });
      notify.success(t("profile:google_connected"));
      setUser((prev) => ({ ...prev, auth_provider: "both" }));
    } catch (err) {
      notifyError(err);
    }
  };

  const handlePasswordInput = (e) => {
    setPasswords((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  if (!user) {
    return (
      <PageLayout backTo="/dashboard">
        <main className="main-content">{error && <p className="error-text">{error}</p>}</main>
      </PageLayout>
    );
  }

  const accountDays = Math.floor((Date.now() - new Date(user.date_joined)) / DAY_MS) + 1;
  const hasPassword = user.auth_provider !== "google";

  return (
    <PageLayout backTo="/dashboard" info={["profile:info_p1"]}>
      <main className="main-content">
        <aside className="card profile-summary">
          <span className="profile-avatar">{user.username.charAt(0).toUpperCase()}</span>
          <h2>{user.username}</h2>
          <p className="muted profile-email">{user.email}</p>
          <dl className="profile-stats">
            <div>
              <dt>{t("profile:acc_created")}</dt>
              <dd>{new Date(user.date_joined).toLocaleString()}</dd>
            </div>
            <div>
              <dt>{t("profile:acc_last")}</dt>
              <dd>{new Date(user.last_login).toLocaleString()}</dd>
            </div>
            <div>
              <dt>{t("profile:days")}</dt>
              <dd>{accountDays}</dd>
            </div>
          </dl>
        </aside>

        <div className="profile-settings">
          <form onSubmit={changeUsername} className="card settings-card">
            <h3>{t("profile:username_form")}</h3>
            <div className="field">
              <label htmlFor="new-username">{t("profile:username_lab1")}</label>
              <input
                id="new-username"
                type="text"
                maxLength="150"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
              />
            </div>
            <div className="actions">
              <button type="submit" className="btn-primary">{t("profile:username_btn")}</button>
            </div>
          </form>

          {user.auth_provider === "login" && (
            <>
              <form onSubmit={changeEmail} className="card settings-card">
                <h3>{t("profile:email_form")}</h3>
                <div className="field">
                  <label htmlFor="new-email">{t("profile:email_lab1")}</label>
                  <input id="new-email" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
                </div>
                <div className="actions">
                  <button type="submit" className="btn-primary">{t("profile:email_btn")}</button>
                </div>
              </form>

              <section className="card settings-card">
                <h3>{t("profile:google_btn")}</h3>
                <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID}>
                  <GoogleLogin
                    onSuccess={connectGoogle}
                    onError={() => notify.error(t("errors:google_login_failed"))}
                    theme="filled_black"
                    size="large"
                    shape="pill"
                    text="continue_with"
                  />
                </GoogleOAuthProvider>
              </section>
            </>
          )}

          {hasPassword && (
            <form onSubmit={changePassword} className="card settings-card">
              <h3>{t("profile:password_form")}</h3>
              <PasswordRules />
              <div className="field">
                <label htmlFor="old-password">{t("profile:pass_lab1")}</label>
                <input
                  id="old-password"
                  type="password"
                  name="old_password"
                  value={passwords.old_password}
                  onChange={handlePasswordInput}
                  required
                  autoComplete="current-password"
                />
              </div>
              <div className="field">
                <label htmlFor="new-password">{t("profile:pass_lab2")}</label>
                <input
                  id="new-password"
                  type="password"
                  name="new_password"
                  value={passwords.new_password}
                  onChange={handlePasswordInput}
                  required
                  autoComplete="new-password"
                />
              </div>
              <div className="actions">
                <button type="submit" className="btn-primary">{t("profile:pass_btn")}</button>
              </div>
            </form>
          )}

          {user.auth_provider === "both" && <p className="muted note">{t("profile:google_alert_pass")}</p>}
          {user.auth_provider === "google" && <p className="muted note">{t("profile:google_alert_pass_em")}</p>}
        </div>
      </main>
    </PageLayout>
  );
};

export default Profile;
