import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
    const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/`, {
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
        <span className="logo">Network Designer</span>
        <button onClick={makeNav("/dashboard")} >Powrót</button>
    </header>

    <main className="main-content">
        <div className="container1">
            <h2>Utwórz nowy projekt</h2>
            <form onSubmit={CreateNewProject}>
            <label>
                Tytuł projektu:
                <input
                  type="text"
                  name="title"
                  value={project.title}
                  onChange={handleProjectData}
                  required
                />
            </label>

          <label>Opis projektu:</label>
            <input
              type="text"
              name="description"
              value={project.description}
              onChange={handleProjectData}
              required
            />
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