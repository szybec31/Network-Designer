import React from "react";
import { useTranslation } from "react-i18next";
import "../style.css";
import './NotFound.css';

const NotFound = () => {
  const { t } = useTranslation("common");

  return (
    <div className="page">
      <header className="header">
        <div className="logo" style={{ cursor: "default" }}>
          Network Designer
        </div>
      </header>

      <main className="main-content">
        <div className="notfound-container">
          <div className="notfound-code">404</div>
          <div className="notfound-title">
            {t("common:notfound1")}
          </div>
          <div className="notfound-desc">
            {t("common:notfound2")}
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

export default NotFound;
