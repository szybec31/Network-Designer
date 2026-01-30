import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from "react";
import Register from './components/Registration/Register';
import Login from './components/Login/Login';
import ConfirmCode from './components/Login/ConfirmCode';
import Dashboard from './components/Dashboard/Dashboard';
import Profile from './components/Profile/Profile';
import NewProject from './components/New_project/New_project';
import ProjectMenu from './components/ProjectMenu/ProjectMenu';
import CostTable from './components/Cost/Cost';
import VLAN from './components/VLAN/VLAN';
import Adresacja from './components/IPv4/IPv4';
import Mod from './components/Modification/Mod';
import Diagram from './components/Diagram/Diagram';
import Device_Models from './components/Device_Models/Device';
import Security from './components/Security/Security';
import Ai from './components/AI/Ai';
import Info from './components/Info/Info';
import NotFound from "./components/NotFound/NotFound";
import FloorPlan from "./components/FloorPlan/FloorPlan";

function App() {

  useEffect(() => {
  let interval = null;

  const startPing = () => {
    interval = setInterval(async () => {
      const token = localStorage.getItem("access");
      if (!token) return;

      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/ping/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      // token nieważny to logout + stop ping
      if (res.status === 401) {
        localStorage.removeItem("access");
        localStorage.removeItem("refresh");
        clearInterval(interval);
        window.location.href = "/login";
      }
    }, 30000);
  };

  startPing();

  return () => {
    if (interval) clearInterval(interval);
  };
}, []);


  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify" element={<ConfirmCode />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/new-project" element={<NewProject />} />
        <Route path="/project/:id/" element={<ProjectMenu />} />
        <Route path="/project/:id/cost" element={<CostTable />} />
        <Route path="/project/:id/vlan" element={<VLAN />} />
        <Route path="/project/:id/ipv4-addressing" element={<Adresacja />} />
        <Route path="/project/:id/modification" element={<Mod />} />
        <Route path="/project/:id/logical-diagram" element={<Diagram />} />
        <Route path="/project/:id/models" element={<Device_Models />} />
        <Route path="/project/:id/security" element={<Security />} />
        <Route path="/project/:id/ai" element={<Ai />} />
        <Route path="/project/:id/info" element={<Info />} />
        <Route path="/project/:id/floor-plan" element={<FloorPlan />} />
        <Route path="*" element={<NotFound />} />

      </Routes>
    </BrowserRouter>
  );
}

export default App;
