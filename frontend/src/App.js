import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { GuestOnly, RequireAuth } from "./components/Layout/RouteGuards";
import Register from "./components/Registration/Register";
import Login from "./components/Login/Login";
import ConfirmCode from "./components/Login/ConfirmCode";
import Dashboard from "./components/Dashboard/Dashboard";
import Profile from "./components/Profile/Profile";
import NewProject from "./components/New_project/New_project";
import ProjectMenu from "./components/ProjectMenu/ProjectMenu";
import CostTable from "./components/Cost/Cost";
import VLAN from "./components/VLAN/VLAN";
import Workgroups from "./components/Workgroups/Workgroups";
import Addressing from "./components/IPv4/IPv4";
import Mod from "./components/Modification/Mod";
import Diagram from "./components/Diagram/Diagram";
import DeviceModels from "./components/Device_Models/Device";
import MindMap from "./components/MindMap/MindMap";
import Traffic from "./components/Traffic/Traffic";
import Security from "./components/Security/Security";
import Ai from "./components/AI/Ai";
import Info from "./components/Info/Info";
import NotFound from "./components/NotFound/NotFound";
import FloorPlan from "./components/FloorPlan/FloorPlan";
import FloorSelect from "./components/FloorSelect/FloorSelect";
import PhysicalDiagram from "./components/PhysicalDiagram/PhysicalDiagram";
import WifiDiagram from "./components/WifiDiagram/WifiDiagram";
import ShareProject from "./components/ShareProject/ShareProject";
import Placeholder from "./components/Placeholder/Placeholder";
import NotificationHost from "./ui/NotificationHost";
import { OwnerOnly, ProjectLiveProvider } from "./live/ProjectLive";

function App() {
  return (
    <BrowserRouter>
      <NotificationHost />
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />

        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/verify" element={<ConfirmCode />} />
        </Route>

        <Route element={<RequireAuth />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/new-project" element={<NewProject />} />
          <Route path="/placeholder" element={<Placeholder />} />

          <Route path="/project/:id" element={<ProjectLiveProvider />}>
            <Route index element={<ProjectMenu />} />
            <Route path="cost" element={<CostTable />} />
            <Route path="mind-map" element={<MindMap />} />
            <Route path="workgroups" element={<Workgroups />} />
            <Route path="traffic" element={<Traffic />} />
            <Route path="vlan" element={<VLAN />} />
            <Route path="ipv4-addressing" element={<Addressing />} />
            <Route path="logical-diagram" element={<Diagram />} />
            <Route path="models" element={<DeviceModels />} />
            <Route path="security" element={<Security />} />
            <Route path="floor-plan" element={<FloorPlan />} />
            {/* narzędzia zarządzające projektem – tylko właściciel */}
            <Route element={<OwnerOnly />}>
              <Route path="modification" element={<Mod />} />
              <Route path="ai" element={<Ai />} />
              <Route path="info" element={<Info />} />
              <Route path="share" element={<ShareProject />} />
            </Route>
            <Route path="physical" element={<FloorSelect mode="physical" />} />
            <Route path="building/:buildingId/floor/:floorId/physical" element={<PhysicalDiagram />} />
            <Route path="wifi" element={<FloorSelect mode="wifi" />} />
            <Route path="building/:buildingId/floor/:floorId/wifi" element={<WifiDiagram />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
