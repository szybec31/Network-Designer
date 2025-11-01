import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import InfoBox from '../InfoBox';
import './ProjectMenu.css';
import '../style.css';
import { handleApiError } from '../handleApiError'

const ProjectMenu = () => {
    const [projects, setProjects] = useState({
        user: '',
        title: '',
        description: '',
        date_created: '',
        last_visited: '',
    });
    const { id } = useParams();
    const [error, setError] = useState("");
    const navigate = useNavigate();

const makeNav = (path) => () => navigate(path);
const makeNavProject = (path) => () => navigate(`/project/${id}/${path}`);
    useEffect(() => {
      const fetchProjectInfo = async () => {
      const token = localStorage.getItem("access");

      if (!token) {
        setError("Brak tokenu dostępu. Zaloguj się ponownie.");
        return;
      }
      try {
        const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${token}`
          }
        });
        const handled = await handleApiError(res, navigate);
        if (handled) return;

        if (!res.ok) {
          throw new Error("Błąd podczas pobierania danych użytkownika.");
        }
        const data = await res.json();
        setProjects(data);
      } catch (err) {
        setError(err.message);
      }
    };
        fetchProjectInfo();
    }, []);

const DeleteProject = async (e) => {
  e.preventDefault();
  const token = localStorage.getItem("access");
  if (window.confirm("Czy na pewno chcesz usunąć ten projekt?")) {
      try {
        const res = await fetch(`https://network-designer.szybec31.pl/api/projects/${id}/`, {
          method: "DELETE",
          headers: {
            "Authorization": `Bearer ${token}`
          },
        });
        const handled = await handleApiError(res, navigate);
        if (handled) return;
        if (res.ok){
            alert("Usunięto projekt.");
            navigate("/dashboard");
        } else {
            throw new Error("Błąd podczas usuwania projektu");
        }
        }
        catch (err) {
            setError(err.message);
          }
        }
    }
    return(
        <div className="page">
            <header className="header">
                <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
                <button onClick={makeNav("/dashboard")} >Powrót</button>
            </header>
            <InfoBox>
                To menu zapewnia szybki i wygodny dostęp do wszystkich kluczowych funkcji związanych z bieżącym projektem.
                W jednym miejscu możesz przejść do schematu sieci, konfiguracji VLANów, zarządzania adresacją IP lub edycji kosztorysu, co znacznie przyspiesza pracę nad projektem.
            </InfoBox>
                    <div className="ProjectInfo"><strong>{projects.title}</strong></div>
                    <div className="ProjectInfo">{projects.description}</div>
            <main className="main-content">
                <div className="container-menu">
                    <div className="sub-container">
                        <p><strong>Info</strong></p>
                        <img src="/static/icons/info.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("info/")} >Zacznij</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Schemat Logiczny</strong></p>
                        <img src="/static/icons/diagram.png" alt="IMAGE" />
                        <button className="menuButton" onClick={makeNavProject("logical-diagram/")} >Utwórz</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>VLANy</strong></p>
                        <img src="/static/icons/vlan.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("vlan/")} >Utwórz</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Adresacja IPv4</strong></p>
                        <img src="/static/icons/ip.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("ipv4-addressing/")} >Utwórz</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Asystent AI</strong></p>
                        <img src="/static/icons/ai.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("ai/")} >Rozmawiaj</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Bezpieczeństwo</strong></p>
                        <img src="/static/icons/security.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("security/")} >Zobacz</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Modele urządzeń</strong></p>
                        <img src="/static/icons/storage.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("models/")} >Utwórz</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Kosztorys</strong></p>
                        <img src="/static/icons/coin.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("cost/")} >Utwórz</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Tytuł i opis projektu</strong></p>
                        <img src="/static/icons/project.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("modification/")} >Zmień</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>Usuń projekt</strong></p>
                        <img src="/static/icons/delete.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={DeleteProject} >Usuń</button>
                    </div>
                </div>
            </main>
            <footer className="footer">
                <p>Semestr Zimowy 2025/2026 - Network Designer</p>
                <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
            </footer>
        </div>
        )};
export default ProjectMenu;