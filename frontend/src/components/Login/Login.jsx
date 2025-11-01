import React, { useState } from 'react';
//import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import '../style.css';
import './Login.css';

const Login = () => {
  const [formData, setFormData] = useState({
    username: '',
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

  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/login/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(formData),
    });

    const data = await res.json();

    if (data.requires_2fa) {
      navigate("/verify", { state: { username: formData.username } });
      return;
    }

    if (data.detail) {
      alert(data.detail || "Błąd logowania");
      return;
    }

    if (data.access && data.refresh) {
      localStorage.setItem("access", data.access);
      localStorage.setItem("refresh", data.refresh);
      navigate("/dashboard");
    } else {
      alert("Brak tokenów w odpowiedzi");
    }
  } catch (err) {
    alert("Błąd połączenia z serwerem");
  }
};

  const goToRegister = () => {
    navigate("/register");
  }
  function getCookie(name) {
  let cookieValue = null;
  if (document.cookie && document.cookie !== "") {
    const cookies = document.cookie.split(";");
    for (let i = 0; i < cookies.length; i++) {
      const cookie = cookies[i].trim();
      // Sprawdź, czy cookie zaczyna się od nazwy
      if (cookie.substring(0, name.length + 1) === name + "=") {
        cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
        break;
      }
    }
  }
  return cookieValue;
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
                  name="username"
                  maxLength="150"
                  value={formData.username}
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
        {/*
        <div className="GoogleDiv">
            <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID}>
                <GoogleLogin
                  onSuccess={credentialResponse => {
                    fetch(`https://network-designer.szybec31.pl/auth/google/`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ credential: credentialResponse.credential }),
                    })
                    .then(async res => {
                      const data = await res.json();

                      if (!res.ok) {
                        // obsługa błędów zwróconych przez backend
                        if (data.error) {
                          alert(data.error);  // pokaż komunikat backendu
                        } else {
                          alert("Błąd logowania przez Google");
                        }
                        return;
                      }

                      if (data.access && data.refresh) {
                        localStorage.setItem("access", data.access);
                        localStorage.setItem("refresh", data.refresh);
                        navigate("/dashboard");
                      } else {
                        alert("Brak tokenów w odpowiedzi serwera");
                      }
                    })
                    .catch(err => {
                      console.error(err);
                      alert("Błąd połączenia z serwerem");
                    });
                  }}
                  onError={() => console.log("Błąd logowania Google")}
                  render={(renderProps) => (
                    <button
                      onClick={renderProps.onClick}
                      disabled={renderProps.disabled}
                    >
                      Zaloguj się przez Google
                    </button>
                  )}
                />
            </GoogleOAuthProvider>
            </div>
            */}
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