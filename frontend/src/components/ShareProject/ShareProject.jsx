import { useParams } from "react-router-dom";
import PageLayout from "../Layout/PageLayout";
import "./ShareProject.css";

// Udostępnianie projektu znajomym – moduł w przygotowaniu.
const ShareProject = () => {
  const { id } = useParams();

  return (
    <PageLayout backTo={`/project/${id}`}>
      <main className="main-content" />
    </PageLayout>
  );
};

export default ShareProject;
