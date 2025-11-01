import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import InfoBox from '../InfoBox';
import '../style.css';
import './Profile.css';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';


const Profile = () => {
  const [user, setUser] = useState([]);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
  const fetchUserInfo = async () => {
  const token = localStorage.getItem("access");

  if (!token) {
    setError("Brak tokenu dostępu. Zaloguj się ponownie.");
    return;
  }
  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/users_info/`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      }
    });
    if (!res.ok) {
      throw new Error("Błąd podczas pobierania danych użytkownika.");
    }
    const data = await res.json();
    setUser(data);
  } catch (err) {
    setError(err.message);
  }
};
    fetchUserInfo();
}, []);


const [formData, setFormData] = useState({
  old_password: '',
  new_password: '',
});
const [formEmail, setFormEmail] = useState({
  new_email: '',
});

const makeNav = (path) => () => navigate(path);

const handleEmailChange = (e) => {
  setFormEmail({
    ...formEmail,
    [e.target.name]: e.target.value
  });
};

const changeEmail = async (e) => {
  e.preventDefault();
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/users_info/`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ new_email: formEmail.new_email })
    });

    if (!res.ok){
      const errorData = await res.json();
      if (errorData?.error?.includes("zajęty")) {
        alert("Ten adres e-mail jest już zajęty.");
      } else {
        alert("Nie udało się zmienić emaila.");
      }
      return;
    }
    setUser((prevUser) => ({
      ...prevUser,
      email: formEmail.new_email
    }));
    alert("Email został zmieniony.");
    setFormEmail({ new_email: "" });
  } catch (err) {
    setError(err.message);
  }
};

const handlePasswordChange = (e) => {
  setFormData({
    ...formData,
    [e.target.name]: e.target.value
  });
};

const changePassword = async (e) => {
  e.preventDefault();
  const token = localStorage.getItem("access");

  try {
    const res = await fetch(`https://network-designer.szybec31.pl/api/users_info/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({
        old_password: formData.old_password,
        new_password: formData.new_password
      })
    });
    const data = await res.json();

    if (!res.ok) {
        console.error("Błąd: ", data);
        if (data.password) alert(data.password.join("\n"));
        if (data.old_password) alert(data.old_password.join("\n"));
        return;
    }

    alert("Hasło zostało zmienione.");
    setFormData({
      old_password: "",
      new_password: ""
    });

  } catch (err) {
    setError(err.message);
  }
};
    const diffDays = user.date_joined && new Date()
  ? Math.floor(Math.abs(new Date(user.date_joined) - new Date()) / (1000 * 60 * 60 * 24))
  : null;

return (
    <div className="page">
    <header className="header">
        <div className="logo" onClick={() => navigate('/dashboard')}>Network Designer</div>
        <button onClick={makeNav("/dashboard")} >Powrót</button>
    </header>
    <InfoBox>
        Zarządzaj swoim kontem użytkownika w aplikacji.
        Zmieniaj podstawowe dane kontaktowe, adres email lub hasło, aby zapewnić bezpieczeństwo swojego konta i projektów.
    </InfoBox>
    <main className="main-content">
      <div className="profile-container">
        <h2>Profil użytkownika</h2>
        <label><strong>Login: </strong>{user.username}</label>
        <label><strong>Email: </strong>{user.email}</label>
        <label><strong>Data utworzenia konta: </strong>{new Date(user.date_joined).toLocaleString()}</label>
        <label><strong>Data ostatniego logowania: </strong>{new Date(user.last_login).toLocaleString()}</label>
        {diffDays !== null && (
          <label><strong>Liczba dni konta: </strong>{diffDays+1}</label>
        )}
        {/*
        {user.auth_provider === "login" && (
          <div style={{ marginTop: "20px" }}>
            <h3>Połącz konto z Google</h3>
            <GoogleOAuthProvider clientId={process.env.REACT_APP_GOOGLE_CLIENT_ID}>
              <GoogleLogin
                onSuccess={async (credentialResponse) => {
                  const token = localStorage.getItem("access");
                  try {
                    const res = await fetch(`https://network-designer.szybec31.pl/api/connect_google/`, {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                      },
                      body: JSON.stringify({ credential: credentialResponse.credential })
                    });

                    const data = await res.json();
                    if (res.ok) {
                      alert("Konto połączone z Google!");
                      setUser((prev) => ({ ...prev, auth_provider: "both" }));
                    } else {
                      alert(data.error || "Nie udało się połączyć konta.");
                    }
                  } catch (err) {
                    console.error(err);
                    alert("Błąd połączenia z serwerem");
                  }
                }}
                onError={() => console.log("Błąd logowania Google")}
              />
            </GoogleOAuthProvider>
          </div>
        )}


        // Formularze w zależności od auth_provider
        {user.auth_provider === "login" && (
          <>*/}

        <form onSubmit={changeEmail} className="email-form">
           // Formularz zmiany emaila
          <p>
            <label>Nowy Email: </label>
            <input
              type="email"
              name="new_email"
              value={formEmail.new_email}
              onChange={handleEmailChange}
              required
            />
          </p>
          <button type="submit">Zmień email</button>
        </form>


        <form onSubmit={changePassword} className="pass-form">
            // Formularz zmiany hasła
          <p>
          <div style={{textAlign:"left"}}>
          <ul>
            <li>Hasło musi mieć co najmniej 8 znaków.</li>
            <li>Hasło musi zawierać co najmniej 1 wielką literę.</li>
            <li>Hasło musi zawierać co najmniej 1 małą literę.</li>
            <li>Hasło musi zawierać co najmniej 1 cyfrę.</li>
            <li>Hasło musi zawierać co najmniej 1 znak specjalny (np. @, $, !, %).</li>
          </ul>
          </div>
            <label>Stare hasło: </label>
            <input
              type="password"
              name="old_password"
              value={formData.old_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <p>
            <label>Nowe hasło: </label>
            <input
              type="password"
              name="new_password"
              value={formData.new_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <button type="submit">Zmień hasło</button>
        </form>


      {/*  temporary desibled
      </>
            )}

    {user.auth_provider === "both" && (
      <>
        // Tylko formularz zmiany hasła
        <form onSubmit={changePassword} className="pass-form">
          <p>
          <div style={{textAlign:"left"}}>
          <ul>
            <li>Hasło musi mieć co najmniej 8 znaków.</li>
            <li>Hasło musi zawierać co najmniej 1 wielką literę.</li>
            <li>Hasło musi zawierać co najmniej 1 małą literę.</li>
            <li>Hasło musi zawierać co najmniej 1 cyfrę.</li>
            <li>Hasło musi zawierać co najmniej 1 znak specjalny (np. @, $, !, %).</li>
          </ul>
          </div>
            <label>Stare hasło: </label>
            <input
              type="password"
              name="old_password"
              value={formData.old_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <p>
            <label>Nowe hasło: </label>
            <input
              type="password"
              name="new_password"
              value={formData.new_password}
              onChange={handlePasswordChange}
              required
            />
          </p>
          <button type="submit">Zmień hasło</button>
        </form>
        <p style={{ color: "gray", marginTop: "10px" }}>
          🔒 Konto połączone z Google – zmiana emaila jest zablokowana.
        </p>
      </>
    )}

    {user.auth_provider === "google" && (
      <p style={{ color: "gray", marginTop: "20px" }}>
        🔒 Konto utworzone przez Google – nie można zmieniać hasła ani adresu e-mail.
      </p>
    )}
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

export default Profile;