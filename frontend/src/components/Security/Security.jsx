import React, {useEffect, useState} from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import '../style.css';
import './Security.css';

const Security = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const [error, setError] = useState(null);
    const makeNav = (path) => () => navigate(path);
    const makeNavProject = () => () => navigate(`/project/${id}/`);

    return(
        <div className="page">
        <header className="header">
            <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
            <button onClick={makeNavProject()} >Cofnij</button>
        </header>

        <main className="main-content">
            <div className="container-models">


            </div>

            <div className="container-diagram-security">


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