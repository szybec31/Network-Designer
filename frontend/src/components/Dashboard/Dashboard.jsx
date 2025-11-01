import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../style.css';
import './Dashboard.css';
import InfoBox from '../InfoBox';


const Dashboard = () => {
  const [projects, setProjects] = useState([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    navigate("/login");
  };

  const goToProfile = () => {
    navigate("/profile");
  }

  const goToNewProject = () => {
    navigate("/new-project");
  }

  const goToProjectDetails = (projectId) => {
    navigate(`/project/${projectId}`);
  }
  useEffect(() => {
    const fetchProjects = async () => {
      const token = localStorage.getItem("access");

      if (!token) {
        setError("Brak tokenu dostępu. Zaloguj się ponownie.");
        return;
      }
      try {
        const res = await fetch(`https://network-designer.szybec31.pl/api/projects/`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          }
        });
        if (!res.ok) {
          throw new Error("Błąd podczas pobierania projektów.");
        }
        const data = await res.json();
        setProjects(data);
      } catch (err) {
        setError(err.message);
      }
    };

    fetchProjects();
  }, []);
  return (
    <div className="page">
      <header className="header">
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <div className="header_buttons">
        <button onClick={goToProfile}>Profil</button>
        <button onClick={goToNewProject}>Nowy projekt</button>
        <button className="logout-button" onClick={handleLogout}>Wyloguj</button>
        </div>
      </header>
        <InfoBox>
            Przeglądaj listę wszystkich swoich projektów sieciowych w jednym miejscu.
            Otwieraj istniejące schematy, twórz nowe projekty lub usuwaj te, które nie są już potrzebne, aby utrzymać porządek w swojej pracy.
        </InfoBox>
        <main className="main-content">
          <div className="container-dashboard">
            <h2>Spis Twoich projektów</h2>
            {error && <p className="error">{error}</p>}

            {projects.length > 0 ? (
              <table className="table table-dashboard">
                <thead>
                  <tr>
                    <th>Tytuł</th>
                    <th>Data utworzenia</th>
                    <th>Data modyfikacji</th>
                    <th>Szczegóły</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((proj, idx) => (
                    <tr key={idx}>
                      <td>{proj.title}</td>
                      <td>{new Date(proj.date_created).toLocaleDateString()}</td>
                      <td>{new Date(proj.last_visited).toLocaleString()}</td>
                      <td>
                        <button className="details-button" onClick={() => goToProjectDetails(proj.project_id)}>Szczegóły</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>Brak projektów do wyświetlenia.</p>
            )}
          </div>
        </main>

      <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
      </footer>
    </div>
  );
};

export default Dashboard;