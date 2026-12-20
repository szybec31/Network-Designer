import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import "./Security.css";

// Lista typowych zagrożeń sieciowych ze spisem treści.
const Security = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const [threats, setThreats] = useState([]);
  const refs = useRef({});

  useEffect(() => {
    api.get("/api/threats/").then(setThreats).catch(notifyError);
  }, [notifyError]);

  const scrollToThreat = (threatId) => {
    refs.current[threatId]?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <PageLayout backTo={`/project/${id}`} info={["security:info_p1"]}>
      <main className="main-content security-layout">
        <div className="threats">
          <h1>{t("security:title")}</h1>
          {threats.map((threat) => (
            <article key={threat.id} ref={(el) => (refs.current[threat.id] = el)} className="card threat-card">
              <h2>{threat.name}</h2>
              <h4 className="section-label">{t("security:description")}</h4>
              <p>{threat.description}</p>
              <h4 className="section-label mitigation">{t("security:mitigation")}</h4>
              <p>{threat.mitigation}</p>
            </article>
          ))}
        </div>

        <nav className="card contents">
          <h4 className="section-label">{t("security:contents")}</h4>
          <ul>
            {threats.map((threat) => (
              <li key={threat.id}>
                <button type="button" onClick={() => scrollToThreat(threat.id)}>
                  {threat.name}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </PageLayout>
  );
};

export default Security;
