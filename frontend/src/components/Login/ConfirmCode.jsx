import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import '../style.css';
import './ConfirmCode.css';
const ConfirmCode = () => {
  const { t } = useTranslation("common","code");
  const { i18n } = useTranslation();
  const [formData, setFormData] = useState({
    code: "",
  });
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
      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/code/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (res.ok) {
        alert(t("code:alert_ok"));
        localStorage.setItem("access", data.access);
        localStorage.setItem("refresh", data.refresh);
        navigate('/dashboard');
        return;
      } else {
        alert(data.detail || t("code:alert_incorrect"));
      }
    } catch (error) {
      alert(t("code:alert_net_error") + error.message);
    }
  };
  return (
    <div className="page">
    <header className="header">
        <div className="logo" style={{ cursor: 'default' }}>Network Designer</div>
    </header>

    <main className="main-content">
        <div className="container-code">
        <form onSubmit={handleSubmit} className="form-code">
            <h2>{t("code:title")}</h2>
            <div className="div-code">
            <label>{t("code:code")}</label>
                <input
                  type="text"
                  name="code"
                  value={formData.code}
                  onChange={handleChange}
                  required
                  autoComplete="one-time-code"
                />
            </div>
            <button type="submit">{t("code:check")}</button>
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

export default ConfirmCode;