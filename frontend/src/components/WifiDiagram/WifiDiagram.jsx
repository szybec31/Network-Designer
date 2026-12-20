import { useParams } from "react-router-dom";
import PageLayout from "../Layout/PageLayout";
import "./WifiDiagram.css";

// Planer WiFi piętra – moduł w przygotowaniu.
const WifiDiagram = () => {
  const { id } = useParams();

  return (
    <PageLayout backTo={`/project/${id}/wifi`} info={["wifiSelect:info_p1", "wifiSelect:info_p2"]}>
      <main className="main-content" />
    </PageLayout>
  );
};

export default WifiDiagram;
