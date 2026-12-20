import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import "./Placeholder.css";

// Strona dla funkcji, które są jeszcze w budowie.
const Placeholder = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <PageLayout>
      <main className="main-content centered">
        <div className="card placeholder-box">
          <div className="placeholder-icon">🚧</div>
          <h1>{t("common:wip_title")}</h1>
          <p className="muted">{t("common:wip_text")}</p>
          <button onClick={() => navigate(-1)}>
            {t("common:back_btn")}
          </button>
        </div>
      </main>
    </PageLayout>
  );
};

export default Placeholder;
