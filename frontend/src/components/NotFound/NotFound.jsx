import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import { isAuthenticated } from "../../api/auth";
import "./NotFound.css";

const NotFound = () => {
  const { t } = useTranslation();
  const loggedIn = isAuthenticated();

  return (
    <PageLayout guest={!loggedIn} backTo={loggedIn ? "/dashboard" : "/login"}>
      <main className="main-content centered">
        <div className="notfound-container">
          <div className="notfound-code">404</div>
          <div className="notfound-title">{t("common:notfound1")}</div>
          <div className="notfound-desc">{t("common:notfound2")}</div>
        </div>
      </main>
    </PageLayout>
  );
};

export default NotFound;
