import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from "react-i18next";
import InfoBox from '../InfoBox';
import './New_project.css';
import '../style.css';



const NewProject = () => {
  const { t } = useTranslation("common","new_project");
  const { i18n } = useTranslation();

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
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <button onClick={makeNav("/dashboard")}>{t("common:back_btn")}</button>
    </header>
    <InfoBox>
        {t("new_project:infobox")}
    </InfoBox>
    <main className="main-content">
        <div className="container-newproject">
            <h2>{t("new_project:title")}</h2>
            <form className="form-newproject" onSubmit={CreateNewProject}>
                <div className='div-title'>
                <label>{t("new_project:label1")}</label>
                <input
                  maxLength="30"
                  type="text"
                  name="title"
                  value={project.title}
                  onChange={handleProjectData}
                  required
                />
                <div style={{ textAlign: 'right', fontSize: '12px', color: '#555' }}>
                    {project.title.length} / {30} {t("new_project:mark")}
                  </div>
                </div>
                <div className='div-description'>
                <label>{t("new_project:label2")}</label>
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
                    {project.description.length} / {200} {t("new_project:mark")}
                  </div>
                </div>
            <button type="submit">{t("new_project:btn")}</button>
            </form>
        </div>
    </main>

    <footer className="footer">
        <p>{t("common:footer1")}</p>
        <p>{t("common:footer2")}</p>
    </footer>
    </div>
)};
export default NewProject;