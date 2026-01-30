import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useParams } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import InfoBox from '../InfoBox';
import './ProjectMenu.css';
import '../style.css';
import { handleApiError } from '../handleApiError'

const ProjectMenu = () => {
    const { t } = useTranslation("common","profile");
    const { i18n } = useTranslation();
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
        const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/`, {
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
        const res = await fetch(`${process.env.REACT_APP_API_URL}/api/projects/${id}/`, {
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
                <button onClick={makeNav("/dashboard")} >{t("common:back_btn")}</button>
            </header>
            <InfoBox>
                {t("menu:infobox")}
            </InfoBox>
                    <div className="ProjectInfo"><strong>{projects.title}</strong></div>
                    <div className="ProjectInfo">{projects.description}</div>
            <main className="main-content">
                <div className="container-menu">
                    <div className="sub-container">
                        <p><strong>Info</strong></p>
                        <img src="/icons/info.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("info/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:diag_lab")}</strong></p>
                        <img src="/icons/diagram.png" alt="IMAGE" />
                        <button className="menuButton" onClick={makeNavProject("logical-diagram/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:vlan_lab")}</strong></p>
                        <img src="/icons/vlan.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("vlan/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:ip_lab")}</strong></p>
                        <img src="/icons/ip.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("ipv4-addressing/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:ai_lab")}</strong></p>
                        <img src="/icons/AI.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("ai/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:sec_lab")}</strong></p>
                        <img src="/icons/security.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("security/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:dev_lab")}</strong></p>
                        <img src="/icons/storage.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("models/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:cost_lab")}</strong></p>
                        <img src="/icons/coin.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("cost/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:mod_lab")}</strong></p>
                        <img src="/icons/project.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("modification/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:del_lab")}</strong></p>
                        <img src="/icons/delete.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={DeleteProject} >{t("menu:del_lab")}</button>
                    </div>
                    {/* new tools incoming soon */}
                    <div className="sub-container">
                        <p><strong>{t("menu:add_plan_lab")}</strong></p>
                        <img src="/icons/floor.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("floor-plan/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:wifi_lab")}</strong></p>
                        <img src="/icons/wifi_icon.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("modification/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:cable_lab")}</strong></p>
                        <img src="/icons/physical_diagram.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("modification/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:rack_lab")}</strong></p>
                        <img src="/icons/rack.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("modification/")} >{t("menu:btn")}</button>
                    </div>
                    <div className="sub-container">
                        <p><strong>{t("menu:friend_lab")}</strong></p>
                        <img src="/icons/team.png" alt="IMAGE"/>
                        <button className="menuButton" onClick={makeNavProject("modification/")} >{t("menu:btn")}</button>
                    </div>
                </div>
            </main>
            <footer className="footer">
                <p>{t("common:footer1")}</p>
                <p>{t("common:footer2")}</p>
            </footer>
        </div>
        )};
export default ProjectMenu;