import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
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
function App() {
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
        <Route path="/project/:id/inventory" element={<Device_Models />} />
        <Route path="/project/:id/security" element={<Security />} />
        <Route path="/project/:id/ai" element={<Ai />} />
        <Route path="/project/:id/info" element={<Info />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
