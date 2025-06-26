import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Register from './components/Registration/Register';
import Login from './components/Login/Login';
import ConfirmCode from './components/Login/ConfirmCode';
import Dashboard from './components/Dashboard/Dashboard';
import Profile from './components/Profile/Profile';
import NewProject from './components/New_project/New_project';
import ProjectMenu from './components/ProjectMenu/ProjectMenu';
import CostTable from './components/Kosztorys/Kosztorys';
import VLAN from './components/VLAN/VLAN';
import Adresacja from './components/IPv4/IPv4';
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
        <Route path="/project/:id/kosztorys" element={<CostTable />} />
        <Route path="/project/:id/vlan" element={<VLAN />} />
        <Route path="/project/:id/adresacja-ipv4" element={<Adresacja />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
