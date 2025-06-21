import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../style.css';
import './Login.css';

const Login = () => {
  const [formData, setFormData] = useState({
    login: '',
    password: '',
  });

  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value,
    });
  };
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const res = await fetch(`${process.env.REACT_APP_API_URL}/api/login/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
    const data = await res.json();

    if (!res.ok) {
       setError(data.detail || "Błąd logowania");
       return;
    }if (data.requires_2fa) {
       // np. serwer mówi, że trzeba przejść do 2FA
       navigate('/verify', { state: { login: formData.login } });
    }else {
       // jeśli wszystko ok, zapisujemy tokeny
       localStorage.setItem("access", data.access);
       localStorage.setItem("refresh", data.refresh);
       navigate('/dashboard'); // lub np. '/projects'
    }
    } catch (err) {
      setError("Błąd połączenia z serwerem");
    }
  };

  const goToRegister = () => {
    navigate("/register");
  }
return (
    <div className="page">
    <header className="header">
        <span className="logo">Network Designer</span>
    </header>

    <main className="main-content">
        <form onSubmit={handleSubmit} className="main-form">
            <h2>Zaloguj się na stronę</h2>
            <label>
                Login:
                <input
                  type="text"
                  name="login"
                  value={formData.login}
                  onChange={handleChange}
                  required
                />
            </label>
            <label>
                Hasło:
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  autoComplete="current-password"
                />
            </label>
            <div className="button-row">
                <button type="submit">Zaloguj</button>
                <button onClick={goToRegister}>Rejestracja</button>
            </div>
        </form>

    </main>
    <footer className="footer">
        <p>Semestr Zimowy 2025/2026 - Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej - Politechnika Wrocławska</p>
    </footer>
    </div>
);
};

export default Login;