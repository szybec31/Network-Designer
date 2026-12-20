import { useTranslation } from "react-i18next";
import "./ProjectForm.css";

const TITLE_MAX = 30;
const DESCRIPTION_MAX = 200;

// Formularz tytułu i opisu projektu (tworzenie i modyfikacja projektu).
const ProjectForm = ({ heading, submitLabel, value, onChange, onSubmit }) => {
  const { t } = useTranslation();

  const handleInput = (e) => onChange({ ...value, [e.target.name]: e.target.value });

  return (
    <div className="card project-form-card">
      <h1>{heading}</h1>
      <form className="project-form" onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="project-title">{t("new_project:label1")}</label>
          <input
            id="project-title"
            maxLength={TITLE_MAX}
            type="text"
            name="title"
            value={value.title}
            onChange={handleInput}
            required
          />
          <div className="field-hint">
            {value.title.length} / {TITLE_MAX} {t("new_project:mark")}
          </div>
        </div>
        <div className="field">
          <label htmlFor="project-description">{t("new_project:label2")}</label>
          <textarea
            id="project-description"
            maxLength={DESCRIPTION_MAX}
            rows={5}
            name="description"
            value={value.description}
            onChange={handleInput}
          />
          <div className="field-hint">
            {value.description.length} / {DESCRIPTION_MAX} {t("new_project:mark")}
          </div>
        </div>
        <div className="actions">
          <button type="submit" className="btn-primary">{submitLabel}</button>
        </div>
      </form>
    </div>
  );
};

export default ProjectForm;
