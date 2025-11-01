import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Register.css';
import '../style.css';

const Register = () => {
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    email: '',
  });
  const navigate = useNavigate();
  const makeNav = (path) => () => navigate(path);
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
  };

const handleSubmit = async (e) => {
  e.preventDefault();

  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/users/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formData),
    });

    const data = await res.json();

    if (res.ok) {
      alert("Rejestracja zakończona! Sprawdź email, aby aktywować konto.");
      setFormData({ username: "", password: "", email: "" });
      setTimeout(() => navigate("/login"), 100);
    } else {
      if (data.password) {
        alert(Array.isArray(data.password) ? data.password.join("\n") : data.password);
      } else if (data.username) {
        alert(Array.isArray(data.username) ? data.username.join("\n") : data.username);
      } else if (data.email) {
        alert(Array.isArray(data.email) ? data.email.join("\n") : data.email);
      } else {
        alert(data.detail || "Rejestracja nie powiodła się.");
      }
    }
  } catch (error) {
    alert("Błąd sieci: " + error.message);
  }
};


return (
    <div className="page">
      <header className="header">
        <div className="logo" style={{ cursor: 'default' }}>Network Designer</div>
        <button onClick={makeNav("/login")} >Powrót</button>
      </header>

      <main className="main-content">
          <div className="container-registration">
        <form onSubmit={handleSubmit} className="form-reg">
          <h2>Utwórz nowego użytkownika</h2>
          <div style={{textAlign:"left"}}>
              <ul>
                <li>Hasło musi mieć co najmniej 8 znaków.</li>
                <li>Hasło musi zawierać co najmniej 1 wielką literę.</li>
                <li>Hasło musi zawierać co najmniej 1 małą literę.</li>
                <li>Hasło musi zawierać co najmniej 1 cyfrę.</li>
                <li>Hasło musi zawierać co najmniej 1 znak specjalny (np. @, $, !, %).</li>
              </ul>
          </div>
        <div className="div-login-reg">
          <label>Login</label>
            <input
              type="text"
              name="username"
              value={formData.username}
              onChange={handleChange}
              required
            />
        </div>
        <div className="div-password-reg">
          <label>Hasło</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
            />
        </div>
        <div className="div-email-reg">
          <label>Email</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
            />
        </div>
          <button type="submit">Utwórz użytkownika</button>
        </form>
        </div>
      </main>

      <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
      </footer>
    </div>
  );
};

export default Register;
