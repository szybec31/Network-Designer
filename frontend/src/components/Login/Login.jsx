import React, { useState } from 'react';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import '../style.css';
import './Login.css';

const Login = () => {
  const { t } = useTranslation("login","common");
  const { i18n } = useTranslation();

  const [formData, setFormData] = useState({
    username: '',
    password: '',
  });

  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
  };
const handleSubmit = async (e) => {
  e.preventDefault();

  try {
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/login/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formData),
    });

    const data = await res.json();

    if (data.requires_2fa) {
      navigate("/verify", { state: { username: formData.username } });
      return;
    }

    if (data.detail) {
      alert(data.detail || "Błąd logowania");
      return;
    }

    if (data.access && data.refresh) {
      localStorage.setItem("access", data.access);
      localStorage.setItem("refresh", data.refresh);
      navigate("/dashboard");
    } else {
      alert("Brak tokenów w odpowiedzi");
    }
  } catch (err) {
    alert("Błąd połączenia z serwerem");
  }
};

  const goToRegister = () => {
    navigate("/register");
  }
  function getCookie(name) {
  let cookieValue = null;
  if (document.cookie && document.cookie !== "") {
    const cookies = document.cookie.split(";");
    for (let i = 0; i < cookies.length; i++) {
      const cookie = cookies[i].trim();
      // Sprawdź, czy cookie zaczyna się od nazwy
      if (cookie.substring(0, name.length + 1) === name + "=") {
        cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
        break;
      }
    }
  }
  return cookieValue;
}


return (
    <div className="page">
    <header className="header">
        <div className="logo" style={{ cursor: 'default' }}>Network Designer</div>
          <div className="header_buttons">
            <div className="lang-switch">
              <button className={i18n.language === "pl" ? "active" : ""} onClick={() => i18n.changeLanguage("pl")}>PL</button>
              <button className={i18n.language === "en" ? "active" : ""} onClick={() => i18n.changeLanguage("en")}>EN</button>
              {/*<button className={i18n.language === "is" ? "active" : ""} onClick={() => i18n.changeLanguage("is")}>IS</button>*/}
            </div>
          </div>
    </header>

    <main className="main-content">
        <div className="container-login">
        <form onSubmit={handleSubmit} className="form-login">
            <h2>{t("login:title")}</h2>
            <div className="div-login">

                <label>{t("login:login_lab")}</label>

                <input
                  type="text"
                  name="username"
                  maxLength="150"
                  value={formData.username}
                  onChange={handleChange}
                  required
                />
            </div>
            <div className="div-password">
            <label>{t("login:pass_lab")}</label>
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  autoComplete="current-password"
                />
            </div>
            <div className="button-row">
                <button type="submit">{t("login:login_btn")}</button>
                <button onClick={goToRegister}>{t("reg_btn")}</button>
            </div>
        </form>

        <div className="GoogleDiv">
          <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID}>
            <GoogleLogin
              onSuccess={async (credentialResponse) => {
                try {
                  const res = await fetch(`${process.env.REACT_APP_API_URL}/api/login_google/`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ credential: credentialResponse.credential }),
                  });

                  const data = await res.json();

                  if (!res.ok) {
                    alert(data.error || "Błąd logowania przez Google");
                    return;
                  }

                  if (data.access && data.refresh) {
                    localStorage.setItem("access", data.access);
                    localStorage.setItem("refresh", data.refresh);
                    navigate("/dashboard");
                  } else {
                    alert("Brak tokenów w odpowiedzi serwera");
                  }
                } catch (err) {
                  console.error(err);
                  alert("Błąd połączenia z serwerem");
                }
              }}
              onError={() => {
                console.log("Błąd logowania Google");
              }}
              theme="filled_black"
              size="large"
              shape="pill"
              text="continue_with"

                />
            </GoogleOAuthProvider>
            </div>

        </div>
    </main>

    <footer className="footer">
        <p>{t("common:footer1")}</p>
        <p>{t("common:footer2")}</p>
    </footer>
    </div>
);
};

export default Login;