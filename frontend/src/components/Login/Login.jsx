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
  if (data.requires_2fa) {
    navigate('/verify', { state: { login: formData.login } });
    return;
  }

  if (data.detail) {
    setError(data.detail || "Błąd logowania");
    alert("błąd");
    return;
  }

  if (data.access && data.refresh) {
    localStorage.setItem("access", data.access);
    localStorage.setItem("refresh", data.refresh);
    navigate('/dashboard');
  } else {
    setError("Brak tokenów w odpowiedzi");
    alert("Brak dostępu");
  }
} catch (err) {
  setError("Błąd połączenia z serwerem");
}
}

  const goToRegister = () => {
    navigate("/register");
  }
return (
    <div className="page">
    <header className="header">
        <div className="logo" style={{ cursor: 'default' }}>Network Designer</div>
    </header>

    <main className="main-content">
        <div className="container-login">
        <form onSubmit={handleSubmit} className="form-login">
            <h2>Zaloguj się na stronę</h2>
            <div className="div-login">
            <label>Login:</label>

                <input
                  type="text"
                  name="login"
                  maxlength="150"
                  value={formData.login}
                  onChange={handleChange}
                  required
                />
            </div>
            <div className="div-password">
            <label>Hasło:</label>
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  autoComplete="current-password"
                />
            </div>
            <div className="button-row">
                <button type="submit">Zaloguj</button>
                <button onClick={goToRegister}>Rejestracja</button>
            </div>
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

export default Login;