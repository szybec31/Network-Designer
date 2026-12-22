import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import ProjectProgress from "./ProjectProgress";
import { MENU_SECTIONS } from "./menuConfig";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { useProjectLive } from "../../live/ProjectLive";
import { confirmDialog, confirmDelete, notify } from "../../ui/notify";
import "./ProjectMenu.css";

// Narzędzia pod tytułem projektu (przewodnik, AI, członkowie, tytuł, usuwanie) – tylko dla właściciela.
const TOOLS = MENU_SECTIONS.find((section) => section.id === "tools");
const STAGES = MENU_SECTIONS.filter((section) => section.id !== "tools");
const COLUMNS = [0, 1];

const ProjectMenu = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const notifyError = useApiNotify();
  // dane projektu z kontekstu – zmiany innych osób (tytuł, etapy) przychodzą na żywo
  const { project, setProject, isOwner, canEdit, role, loadFailed } = useProjectLive();
  const completedSteps = project?.approved_steps ?? [];

  // błąd dostępu (403/404): komunikat i powrót na dashboard
  useEffect(() => {
    if (loadFailed) api.get(`/api/projects/${id}/`).catch(notifyError);
  }, [loadFailed, id, notifyError]);

  const toggleStep = async (step) => {
    try {
      const data = await api.post(`/api/projects/${id}/steps/toggle/`, { step });
      setProject((current) => ({ ...current, approved_steps: data.approved_steps }));
    } catch (err) {
      notifyError(err);
    }
  };

  const leaveProject = async () => {
    const confirmed = await confirmDialog({
      title: t("live:leave_project"),
      message: t("live:leave_confirm", { title: project?.title }),
      confirmLabel: t("live:leave_project"),
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.delete(`/api/projects/${id}/members/me/`);
      navigate("/dashboard");
    } catch (err) {
      notifyError(err);
    }
  };

  const deleteProject = async () => {
    if (!(await confirmDelete(t("menu:areyousure")))) return;
    try {
      await api.delete(`/api/projects/${id}/`);
      notify.success(t("menu:deleted"));
      navigate("/dashboard");
    } catch (err) {
      notifyError(err);
    }
  };

  const openItem = (item) => {
    if (item.action === "delete") deleteProject();
    else if (item.globalPath) navigate(item.globalPath);
    else navigate(`/project/${id}/${item.path}`);
  };

  const renderStage = (section, index) => {
    const steps = section.items.filter((item) => item.step);
    const done = steps.filter((item) => completedSteps.includes(item.step)).length;
    const percent = steps.length ? Math.round((done / steps.length) * 100) : 0;

    return (
      // order: na wąskim ekranie kolumny znikają (display: contents) i etapy wracają do kolejności 1-4
      <section key={section.id} className={`card stage-card ${percent === 100 ? "complete" : ""}`} style={{ order: index }}>
        <header className="stage-header">
          <span className="stage-number">{percent === 100 ? "✓" : index + 1}</span>
          <h2>{t(section.title)}</h2>
          <span className="stage-count">
            {done}/{steps.length}
          </span>
        </header>
        <div className="stage-bar">
          <div className="stage-bar-fill" style={{ width: `${percent}%` }} />
        </div>

        <ul className="module-list">
          {section.items.map((item) => {
            const isDone = completedSteps.includes(item.step);
            return (
              <li key={item.label} className={`module-row ${isDone ? "done" : ""}`}>
                <button
                  type="button"
                  className="module-check"
                  aria-pressed={isDone}
                  title={t("menu:toggle_step")}
                  disabled={!canEdit}
                  onClick={() => toggleStep(item.step)}
                >
                  ✓
                </button>
                <button type="button" className="module-open" onClick={() => openItem(item)}>
                  <span className="icon-tile module-icon">
                    <img src={item.icon} alt="" />
                  </span>
                  <span className="module-name">{t(item.label)}</span>
                  {item.globalPath === "/placeholder" && <span className="badge">{t("menu:soon")}</span>}
                  <span className="module-arrow" aria-hidden="true">→</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    );
  };

  return (
    <PageLayout backTo="/dashboard" info={["menu:info_p1", "menu:info_p2"]}>
      <main className="main-content project-menu">
        <section className="card project-hero">
          <div className="project-hero-text">
            <h1>{project?.title}</h1>
            {project?.description && <p className="muted">{project.description}</p>}

            {project && !isOwner && (
              <div className="project-membership">
                <span className="badge accent">{t(`live:role_${role}`)}</span>
                <span className="muted">{t("live:owner_is", { owner: project.owner })}</span>
                <button className="btn-ghost btn-sm" onClick={leaveProject}>
                  {t("live:leave_project")}
                </button>
              </div>
            )}

            {isOwner && (
              <nav className="project-tools" aria-label={t(TOOLS.title)}>
                {TOOLS.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className={`tool-tile ${item.action === "delete" ? "danger" : ""}`}
                    onClick={() => openItem(item)}
                  >
                    <span className="icon-tile">
                      <img src={item.icon} alt="" />
                    </span>
                    <span>{t(item.label)}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>

          <ProjectProgress completed={completedSteps} />
        </section>

        <div className="stage-grid">
          {COLUMNS.map((column) => (
            <div key={column} className="stage-column">
              {STAGES.map((section, index) => (index % 2 === column ? renderStage(section, index) : null))}
            </div>
          ))}
        </div>
      </main>
    </PageLayout>
  );
};

export default ProjectMenu;
