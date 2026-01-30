import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import '../style.css';
import './Dashboard.css';
import InfoBox from '../InfoBox';


const Dashboard = () => {
  const { t } = useTranslation("common","dashboard");
  const { i18n } = useTranslation();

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
        const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/`, {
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


const [username, setUsername] = useState("");
const [requests, setRequests] = useState([]);
const [friends, setFriends] = useState([]);

const addFriend = async () => {
  const token = localStorage.getItem("access");

  const res = await fetch(
    `${process.env.REACT_APP_API_URL}/api/friends/add/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ username }),
    }
  );

  const data = await res.json();
  alert(data.message || data.error);
};
useEffect(() => {
  const token = localStorage.getItem("access");

  const fetchFriendsData = async () => {
    const [reqRes, friendsRes] = await Promise.all([
      fetch(`${process.env.REACT_APP_API_URL}/api/friends/requests/`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch(`${process.env.REACT_APP_API_URL}/api/friends/list/`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    if (reqRes.ok) setRequests(await reqRes.json());
    if (friendsRes.ok) setFriends(await friendsRes.json());
  };

  fetchFriendsData(); // start

  const interval = setInterval(fetchFriendsData, 10_000); // co 10s

  return () => clearInterval(interval);
}, []);


const respond = async (id, action) => {
  const token = localStorage.getItem("access");

  await fetch(
    `${process.env.REACT_APP_API_URL}/api/friends/respond/${id}/`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action }),
    }
  );

  // odśwież listy
  setRequests(prev => prev.filter(r => r.id !== id));
};



  return (
    <div className="page">
        <header className="header">
          <div className="logo" onClick={() => navigate('/dashboard')}>
            Network Designer
          </div>

          <div className="header_buttons">
            <div className="lang-switch">
              <button className={i18n.language === "pl" ? "active" : ""} onClick={() => i18n.changeLanguage("pl")}>PL</button>
              <button className={i18n.language === "en" ? "active" : ""} onClick={() => i18n.changeLanguage("en")}>EN</button>
              {/*<button className={i18n.language === "is" ? "active" : ""} onClick={() => i18n.changeLanguage("is")}>IS</button>*/}
            </div>

            <button className="header-btn" onClick={goToProfile}>{t("dashboard:profile")}</button>
            <button className="header-btn" onClick={goToNewProject}>{t("dashboard:new_project")}</button>
            <button className="header-btn logout" onClick={handleLogout}>{t("common:logout")}</button>
          </div>
        </header>
        <InfoBox>{t("dashboard:infobox")}</InfoBox>

        <main className="main-content">

        <div className="dashboard-wrapper">

          {/* PANEL PROJEKTÓW */}
          <div className="container-dashboard">
            <h2>{t("dashboard:title")}</h2>
            {error && <p className="error">{error}</p>}

            {projects.length > 0 ? (
              <table className="table table-dashboard">
                <thead>
                  <tr>
                    <th>{t("dashboard:tab_title")}</th>
                    <th>{t("dashboard:tab_date_created")}</th>
                    <th>{t("dashboard:tab_date_visited")}</th>
                    <th>{t("dashboard:details")}</th>
                  </tr>
                </thead>
                <tbody>
                  {projects.map((proj, idx) => (
                    <tr key={idx}>
                      <td>{proj.title}</td>
                      <td>{new Date(proj.date_created).toLocaleDateString()}</td>
                      <td>{new Date(proj.last_visited).toLocaleString()}</td>
                      <td>
                        <button
                          className="details-button"
                          onClick={() => goToProjectDetails(proj.project_id)}
                        >
                          {t("dashboard:details")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>{t("dashboard:no_project")}</p>
            )}
          </div>

          {/* PANEL ZNAJOMYCH */}
          <div className="container-dashboard friends-panel">
            <h2>Znajomi</h2>

            <div className="add-friend">
              <input
                placeholder="Login znajomego"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
              <button onClick={addFriend}>Dodaj</button>
            </div>

            {requests.length > 0 && (
              <>
                <h4>Zaproszenia</h4>
                {requests.map(r => (
                  <div key={r.id} className="friend-row request">
                    <span>{r.username}</span>
                    <div>
                      <button onClick={() => respond(r.id, "accept")}>✔</button>
                      <button onClick={() => respond(r.id, "reject")}>✖</button>
                    </div>
                  </div>
                ))}
              </>
            )}

            <h4>Lista znajomych</h4>
            {friends.length > 0 ? (
              friends.map(f => (
                <div key={f.id} className="friend-row">
                  <span>{f.username}</span>
                  <span className={f.is_online ? "online" : "offline"}>
                    {f.is_online ? "🟢 online" : "⚪ offline"}
                  </span>
                </div>
              ))
            ) : (
              <p>Brak znajomych</p>
            )}
          </div>

        </div>

        </main>

      <footer className="footer">
        <p>{t("common:footer1")}</p>
        <p>{t("common:footer2")}</p>
      </footer>
    </div>
  );
};

export default Dashboard;