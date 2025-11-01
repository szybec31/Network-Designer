import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import InfoBox from '../InfoBox';
import './New_project.css';
import '../style.css';


const NewProject = () => {
  const [project, setProject] = useState({ title: "", description: "" });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const token = localStorage.getItem("access");

  const makeNav = (path) => () => navigate(path);

const handleProjectData = (e) => {
  e.preventDefault();
  setProject({
    ...project,
    [e.target.name]: e.target.value
  });
};

const CreateNewProject = async (e) => {
  e.preventDefault();
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/projects/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        title: project.title,
        description: project.description
      })
    });

    if (!res.ok) throw new Error("Utworzenie projektu niepowiodło się.");

    alert("Utworzono projekt.");
    setProject({ title: "", description: "" });


  } catch (err) {
    setError(err.message);
  }
}
return (
    <div className="page">
    <header className="header">
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <button onClick={makeNav("/dashboard")} >Powrót</button>
    </header>
    <InfoBox>
        Utwórz nowy projekt sieciowy od podstaw.
        Rozpocznij z pustym schematem, aby zaprojektować infrastrukturę sieciową dostosowaną do swoich wymagań.
    </InfoBox>
    <main className="main-content">
        <div className="container-newproject">
            <h2>Utwórz nowy projekt</h2>
            <form className="form-newproject" onSubmit={CreateNewProject}>
                <div className='div-title'>
                <label>Tytuł projektu:</label>
                <input
                  maxLength="30"
                  type="text"
                  name="title"
                  value={project.title}
                  onChange={handleProjectData}
                  required
                />
                <div style={{ textAlign: 'right', fontSize: '12px', color: '#555' }}>
                    {project.title.length} / {30} znaków
                  </div>
                </div>
                <div className='div-description'>
                <label>Opis projektu:</label>
                <textarea
                  id="description"
                  maxLength="200"
                  className="desc"
                  name="description"
                  value={project.description}
                  onChange={handleProjectData}
                  required
                />
                  <div style={{ textAlign: 'right', fontSize: '12px', color: '#555' }}>
                    {project.description.length} / {200} znaków
                  </div>
                </div>
            <button type="submit">Utwórz</button>
            </form>
        </div>
    </main>

    <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
    </footer>
    </div>
)};
export default NewProject;