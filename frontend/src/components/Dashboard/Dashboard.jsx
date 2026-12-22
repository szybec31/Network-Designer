import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import FriendsPanel from "./FriendsPanel";
import OpinionForm from "./OpinionForm";
import { api } from "../../api/client";
import { clearTokens } from "../../api/auth";
import { useApiError } from "../../hooks/useApiError";
import { useLiveEvent } from "../../live/ProjectLive";
import "./Dashboard.css";

const Dashboard = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const handleError = useApiError();
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState("");

  const fetchProjects = useCallback(() => {
    api.get("/api/projects/")
      .then(setProjects)
      .catch((err) => setError(handleError(err)));
  }, [handleError]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);
  // ktoś udostępnił mi projekt, zmienił rolę albo odebrał dostęp
  useLiveEvent(["projects.changed", "access.changed"], fetchProjects);

  const ownProjects = projects.filter((project) => project.role === "owner");
  const sharedProjects = projects.filter((project) => project.role !== "owner");

  const handleLogout = () => {
    clearTokens();
    navigate("/login");
  };

  const headerActions = (
    <>
      <button onClick={() => navigate("/profile")}>{t("dashboard:profile")}</button>
      <button className="logout" onClick={handleLogout}>{t("common:logout")}</button>
    </>
  );

  return (
    <PageLayout showLanguage info={["dashboard:info_p1"]} actions={headerActions}>
      <main className="main-content">
        <div className="dashboard-grid">
          <div className="dashboard-main">
            <section className="card">
              <div className="card-header">
                <h2>{t("dashboard:title")}</h2>
                <button className="btn-primary" onClick={() => navigate("/new-project")}>
                  + {t("dashboard:new_project")}
                </button>
              </div>
              {error && <p className="error-text">{error}</p>}

              {ownProjects.length > 0 ? (
                <div className="table-wrap">
                  <table className="table projects-table">
                    <thead>
                      <tr>
                        <th>{t("dashboard:tab_title")}</th>
                        <th>{t("dashboard:tab_date_created")}</th>
                        <th>{t("dashboard:tab_date_visited")}</th>
                        <th aria-label={t("dashboard:details")} />
                      </tr>
                    </thead>
                    <tbody>
                      {ownProjects.map((project) => (
                        <tr
                          key={project.project_id}
                          className="clickable"
                          onClick={() => navigate(`/project/${project.project_id}`)}
                        >
                          <td className="project-title">{project.title}</td>
                          <td className="muted">{new Date(project.date_created).toLocaleDateString()}</td>
                          <td className="muted">{new Date(project.last_visited).toLocaleString()}</td>
                          <td className="num">
                            <button className="btn-sm">{t("dashboard:details")} →</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="empty-state">{t("dashboard:no_project")}</p>
              )}
            </section>

            {sharedProjects.length > 0 && (
              <section className="card">
                <div className="card-header">
                  <h2>{t("dashboard:shared_title")}</h2>
                </div>
                <div className="table-wrap">
                  <table className="table projects-table">
                    <thead>
                      <tr>
                        <th>{t("dashboard:tab_title")}</th>
                        <th>{t("dashboard:tab_owner")}</th>
                        <th>{t("dashboard:tab_role")}</th>
                        <th aria-label={t("dashboard:details")} />
                      </tr>
                    </thead>
                    <tbody>
                      {sharedProjects.map((project) => (
                        <tr
                          key={project.project_id}
                          className="clickable"
                          onClick={() => navigate(`/project/${project.project_id}`)}
                        >
                          <td className="project-title">{project.title}</td>
                          <td className="muted">{project.owner}</td>
                          <td>
                            <span className={`badge ${project.role === "editor" ? "accent" : "muted"}`}>
                              {t(`live:role_${project.role}`)}
                            </span>
                          </td>
                          <td className="num">
                            <button className="btn-sm">{t("dashboard:details")} →</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <OpinionForm />
          </div>

          <FriendsPanel />
        </div>
      </main>
    </PageLayout>
  );
};

export default Dashboard;
