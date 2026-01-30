import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import InfoBox from '../InfoBox';
import { useTranslation } from "react-i18next";
import '../style.css';
import './Profile.css';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';


const Profile = () => {
  const { t } = useTranslation("common","registration","login","profile");
  const { i18n } = useTranslation();

  const [user, setUser] = useState({});
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
  const fetchUserInfo = async () => {
  const token = localStorage.getItem("access");

  if (!token) {
    setError("Brak tokenu dostępu. Zaloguj się ponownie.");
    return;
  }
  try {
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/users_info/`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      }
    });
    if (!res.ok) {
      throw new Error("Błąd podczas pobierania danych użytkownika.");
    }
    const data = await res.json();
    setUser(data);
  } catch (err) {
    setError(err.message);
  }
};
    fetchUserInfo();
}, []);


const [formData, setFormData] = useState({
  old_password: '',
  new_password: '',
});
const [formEmail, setFormEmail] = useState({
  new_email: '',
});
const [formUsername, setFormUsername] = useState({
  new_username: '',


});
const makeNav = (path) => () => navigate(path);

const handleEmailChange = (e) => {
  setFormEmail({
    ...formEmail,
    [e.target.name]: e.target.value
  });
};

const changeEmail = async (e) => {
  e.preventDefault();
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/users_info/`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ new_email: formEmail.new_email })
    });
    if (!res.ok){
      const errorData = await res.json();
      if (errorData?.error?.includes("zajęty")) {
        alert("Ten adres e-mail jest już zajęty.");
      } else {
        alert("Nie udało się zmienić emaila.");
      }
      return;
    }
    setUser((prevUser) => ({
      ...prevUser,
      email: formEmail.new_email
    }));
    alert("Email został zmieniony.");
    setFormEmail({ new_email: "" });
  } catch (err) {
    setError(err.message);
  }
};

const handlePasswordChange = (e) => {
  setFormData({
    ...formData,
    [e.target.name]: e.target.value
  });
};

const changePassword = async (e) => {
  e.preventDefault();
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/users_info/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        old_password: formData.old_password,
        new_password: formData.new_password
      })
    });
    const data = await res.json();

    if (!res.ok) {
        console.error("Błąd: ", data);
        if (data.password) alert(data.password.join("\n"));
        if (data.old_password) alert(data.old_password.join("\n"));
        return;
    }

    alert("Hasło zostało zmienione.");
    setFormData({
      old_password: "",
      new_password: ""
    });

  } catch (err) {
    setError(err.message);
  }
};
    const diffDays = user.date_joined && new Date()
  ? Math.floor(Math.abs(new Date(user.date_joined) - new Date()) / (1000 * 60 * 60 * 24))
  : null;



const changeUsername = async (e) => {
  e.preventDefault();
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/users_info/`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ new_username: formUsername.new_username })
    });
    if (!res.ok){
      const errorData = await res.json();
      if (errorData?.error?.includes("zajęty")) {
        alert("Ten Login jest już zajęty.");
      } else {
        alert("Nie udało się zmienić Loginu.");
      }
      return;
    }
    setUser((prevUser) => ({
      ...prevUser,
      username: formUsername.new_username
    }));
    alert("Login został zmieniony.");
    setFormUsername({ new_username: "" });
  } catch (err) {
    setError(err.message);
  }
};

const handleUsernameChange = (e) => {
  setFormUsername({
    ...formUsername,
    [e.target.name]: e.target.value
  });
};

return (
    <div className="page">
    <header className="header">
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <button onClick={makeNav("/dashboard")} >{t("common:back_btn")}</button>
    </header>
    <InfoBox>
        {t("profile:infobox")}
    </InfoBox>
    <main className="main-content">
      <div className="profile-container">
        <h2>{t("profile:title")}</h2>
        <label><strong>Login: </strong>{user.username}</label>
        <label><strong>Email: </strong>{user.email}</label>
        <label><strong>{t("profile:acc_created")} </strong>{new Date(user.date_joined).toLocaleString()}</label>
        <label><strong>{t("profile:acc_last")} </strong>{new Date(user.last_login).toLocaleString()}</label>
        {diffDays !== null && (
          <label><strong>{t("profile:days")} </strong>{diffDays+1}</label>
        )}

        <form onSubmit={changeUsername} className="email-form">
            Formularz zmiany Loginu
          <p>
            <label>{t("profile:username_lab1")} </label>
            <input
              type="text"
              name="new_username"
              value={formUsername.new_username}
              onChange={handleUsernameChange}
              required
            />
          </p>
          <button type="submit">{t("profile:username_btn")}</button>
        </form>

        {user.auth_provider === "login" && (
          <div style={{ marginTop: "20px" }}>
            <h3>{t("profile:google_btn")}</h3>
            <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID}>
              <GoogleLogin
                onSuccess={async (credentialResponse) => {
                  const token = localStorage.getItem("access");
                  try {
                    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/connect_google/`, {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                      },
                      body: JSON.stringify({ credential: credentialResponse.credential })
                    });

                    const data = await res.json();
                    if (res.ok) {
                      alert("Konto połączone z Google!");
                      setUser((prev) => ({ ...prev, auth_provider: "both" }));
                    } else {
                      alert(data.error || "Nie udało się połączyć konta.");
                    }
                  } catch (err) {
                    console.error(err);
                    alert("Błąd połączenia z serwerem");
                  }
                }}
                onError={() => console.log("Błąd logowania Google")}

                  theme="filled_black"
                  size="large"
                  shape="pill"
                  text="continue_with"
              />
            </GoogleOAuthProvider>
          </div>
        )}


        {user.auth_provider === "login" && (
          <>

        <form onSubmit={changeEmail} className="email-form">
            Formularz zmiany emaila
          <p>
            <label>{t("profile:email_lab1")} </label>
            <input
              type="email"
              name="new_email"
              value={formEmail.new_email}
              onChange={handleEmailChange}
              required
            />
          </p>
          <button type="submit">{t("profile:email_btn")}</button>
        </form>


        <form onSubmit={changePassword} className="pass-form">
             Formularz zmiany hasła
          <p>
          <div style={{textAlign:"left"}}>
              {t("registration:title_rule")}
              <ul>
                <li>{t("registration:rule1")}</li>
                <li>{t("registration:rule2")}</li>
                <li>{t("registration:rule3")}</li>
                <li>{t("registration:rule4")}</li>
                <li>{t("registration:rule5")}</li>
              </ul>
          </div>
            <label>{t("profile:pass_lab1")}</label>
            <input
              type="password"
              name="old_password"
              value={formData.old_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <p>
            <label>{t("profile:pass_lab2")}</label>
            <input
              type="password"
              name="new_password"
              value={formData.new_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <button type="submit">{t("profile:pass_btn")}</button>
        </form>



      </>
            )}

    {user.auth_provider === "both" && (
      <>
        <form onSubmit={changePassword} className="pass-form">
          <p>
          <div style={{textAlign:"left"}}>
              {t("registration:title_rule")}
              <ul>
                <li>{t("registration:rule1")}</li>
                <li>{t("registration:rule2")}</li>
                <li>{t("registration:rule3")}</li>
                <li>{t("registration:rule4")}</li>
                <li>{t("registration:rule5")}</li>
              </ul>
          </div>
            <label>{t("profile:pass_lab1")}</label>
            <input
              type="password"
              name="old_password"
              value={formData.old_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <p>
            <label>{t("profile:pass_lab2")}</label>
            <input
              type="password"
              name="new_password"
              value={formData.new_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <button type="submit">{t("profile:pass_btn")}</button>
        </form>
        <p style={{ color: "gray", marginTop: "10px" }}>
          {t("profile:google_alert_pass")}
        </p>
      </>
    )}

    {user.auth_provider === "google" && (
      <p style={{ color: "gray", marginTop: "20px" }}>
        {t("profile:google_alert_pass_em")}
      </p>
    )}

      </div>
    </main>
    <footer className="footer">
        <p>{t("common:footer1")}</p>
        <p>{t("common:footer2")}</p>
    </footer>
    </div>
);
};

export default Profile;