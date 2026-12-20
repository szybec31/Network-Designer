import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import ProjectForm from "./ProjectForm";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";

const NewProject = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const notifyError = useApiNotify();
  const [project, setProject] = useState({ title: "", description: "" });

  const createProject = async (e) => {
    e.preventDefault();
    try {
      const created = await api.post("/api/projects/", project);
      navigate(`/project/${created.project_id}`);
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <PageLayout backTo="/dashboard" info={["new_project:info_p1"]}>
      <main className="main-content">
        <ProjectForm
          heading={t("new_project:title")}
          submitLabel={t("new_project:btn")}
          value={project}
          onChange={setProject}
          onSubmit={createProject}
        />
      </main>
    </PageLayout>
  );
};

export default NewProject;
