import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import InfoBox from '../InfoBox';
import './Mod.css';
import '../style.css';
import { handleApiError } from '../handleApiError'

const Mod = () => {
  const { id } = useParams();
  const [project, setProject] = useState({ title: "", description: "" });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const makeNavProject = () => () => navigate(`/project/${id}/`);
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
    const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/modify/`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        title: project.title,
        description: project.description
      })
    });
    const handled = await handleApiError(res, navigate);
    if (handled) return;

    if (!res.ok) throw new Error("Utworzenie projektu niepowiodło się.");

    alert("Zmieniono dane projektu.");
    setProject({ title: "", description: "" });


  } catch (err) {
    setError(err.message);
  }
}
return (
    <div className="page">
    <header className="header">
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <button onClick={makeNavProject()} >Powrót</button>
    </header>
    <InfoBox>
        Zmień podstawowe informacje o projekcie, takie jak tytuł lub opis.
        Ta sekcja pozwala na szybką aktualizację metadanych projektu bez konieczności modyfikowania jego zawartości.
    </InfoBox>
    <main className="main-content">
        <div className="container-newproject">
            <h2>Zmień dane projektu</h2>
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
            <button type="submit">Zmień</button>
            </form>
        </div>
    </main>

    <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
    </footer>
    </div>
)};
export default Mod;