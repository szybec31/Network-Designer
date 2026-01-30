import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import './Register.css';
import '../style.css';

const Register = () => {
  const { t } = useTranslation("common","registration","login");
  const { i18n } = useTranslation();
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    email: '',
  });
  const navigate = useNavigate();
  const makeNav = (path) => () => navigate(path);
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
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/users/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formData),
    });

    const data = await res.json();

    if (res.ok) {
      alert("Rejestracja zakończona! Sprawdź email, aby aktywować konto.");
      setFormData({ username: "", password: "", email: "" });
      setTimeout(() => navigate("/login"), 100);
    } else {
      if (data.password) {
        alert(Array.isArray(data.password) ? data.password.join("\n") : data.password);
      } else if (data.username) {
        alert(Array.isArray(data.username) ? data.username.join("\n") : data.username);
      } else if (data.email) {
        alert(Array.isArray(data.email) ? data.email.join("\n") : data.email);
      } else {
        alert(data.detail || "Rejestracja nie powiodła się.");
      }
    }
  } catch (error) {
    alert("Błąd sieci: " + error.message);
  }
};


return (
    <div className="page">
      <header className="header">
        <div className="logo" style={{ cursor: 'default' }}>Network Designer</div>
        <button onClick={makeNav("/login")} >{t("common:back_btn")}</button>
      </header>

      <main className="main-content">
          <div className="container-registration">
        <form onSubmit={handleSubmit} className="form-reg">
          <h2>{t("registration:title")}</h2>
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
        <div className="div-login-reg">
          <label>{t("login:login_lab")}</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              required
            />
        </div>
        <div className="div-password-reg">
          <label>{t("login:pass_lab")}</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
            />
        </div>
        <div className="div-email-reg">
          <label>{t("registration:email")}</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
            />
        </div>
          <button type="submit">{t("registration:create_btn")}</button>
        </form>
        </div>
      </main>

      <footer className="footer">
        <p>{t("common:footer1")}</p>
        <p>{t("common:footer2")}</p>
      </footer>
    </div>
  );
};

export default Register;
