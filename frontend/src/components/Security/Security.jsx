import React, {useEffect, useState, useRef} from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import InfoBox from '../InfoBox';
import '../style.css';
import './Security.css';

const Security = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const [error, setError] = useState(null);
    const makeNav = (path) => () => navigate(path);
    const makeNavProject = () => () => navigate(`/project/${id}/`);
    const token = localStorage.getItem("access");

    const [threats, setThreats] = useState([]);
    const refs = useRef({});

    useEffect(() => {
    const fetchData = async () => {
        try {
            const res = await fetch(`https://network-designer.szybec31.pl/api/security/`, {
              headers: { Authorization: `Bearer ${token}` }
            });
                const data = await res.json();
                setThreats(Array.isArray(data) ? data : []);
        } catch (err) {
        console.error("Błąd pobierania:", err);
        }
    };

    fetchData();
    }, [token]);

    // Funkcja przewijania do wybranego elementu
    const scrollToThreat = (id) => {
    const element = refs.current[id];
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    };

    return(
        <div className="page">
        <header className="header">
            <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
            <button onClick={makeNavProject()} >Cofnij</button>
        </header>
        <InfoBox>
            Zapoznaj się z informacjami o typowych zagrożeniach bezpieczeństwa w sieciach komputerowych.
            Dowiedz się, jak zabezpieczyć swoją infrastrukturę przed atakami i jak wdrażać dobre praktyki bezpieczeństwa.
        </InfoBox>
        <main className="main-content">

                <div className="container-model-sec threats">
                    <div className="title">
                    <h2>Analiza Bezpieczeństwa</h2>
                    </div>
                    {threats.map((threat) => (
                      <div
                        key={threat.id}
                        ref={(el) => (refs.current[threat.id] = el)}
                        style={{ marginBottom: "30px"}}
                      >
                      <div className="threat-description">
                        <h2>{threat.name}</h2>
                        <strong>Opis zagrożenia:</strong> <p>{threat.description}</p>
                        <strong>Mechanizm zabezpieczenia:</strong> <p>{threat.mitigation}</p>
                        </div>
                      </div>
                    ))}
                </div>

                <div className="container-model-sec contents">
                    <div className="title">
                    <h2>Spis Treści:</h2>
                    </div>
                    <ul>
                      {threats.map((threat) => (
                        <li
                          key={threat.id}
                          style={{ cursor: "pointer", padding: "5px" }}
                          onClick={() => scrollToThreat(threat.id)}
                        >
                          {threat.name}
                        </li>
                      ))}
                    </ul>

                </div>
        </main>

        <footer className="footer">
            <p>Semestr Zimowy 2025/2026 - Network Designer</p>
            <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
        </footer>
        </div>
        )
    }
export default Security;