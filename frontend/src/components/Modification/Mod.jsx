import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageLayout from "../Layout/PageLayout";
import ProjectForm from "../New_project/ProjectForm";
import { api } from "../../api/client";
import { useApiNotify } from "../../hooks/useApiError";
import { notify } from "../../ui/notify";

// Zmiana tytułu i opisu istniejącego projektu.
const Mod = () => {
  const { t } = useTranslation();
  const { id } = useParams();
  const notifyError = useApiNotify();
  const [project, setProject] = useState({ title: "", description: "" });

  useEffect(() => {
    api.get(`/api/projects/${id}/`)
      .then(({ title, description }) => setProject({ title, description }))
      .catch(notifyError);
  }, [id, notifyError]);

  const saveProject = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/api/projects/${id}/`, project);
      notify.success(t("new_project:changed"));
    } catch (err) {
      notifyError(err);
    }
  };

  return (
    <PageLayout backTo={`/project/${id}`} info={["new_project:mod_info_p1"]}>
      <main className="main-content">
        <ProjectForm
          heading={t("new_project:title_mod")}
          submitLabel={t("new_project:change")}
          value={project}
          onChange={setProject}
          onSubmit={saveProject}
        />
      </main>
    </PageLayout>
  );
};

export default Mod;
