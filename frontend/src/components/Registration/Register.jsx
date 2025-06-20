import React, { useState } from 'react';
import './Register.css';


const Register = () => {
  const [formData, setFormData] = useState({
    login: '',
    password: '',
    email: '',
  });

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
      const res = await fetch("http://127.0.0.1:8000/api/users/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await res.json();

      if (res.ok) {
        alert("Rejestracja zakończona!  Sprawdź email by aktywować konto");
        setFormData({
        login: '',
        password: '',
        email: ''})
        // ewentualnie wyczyść formę lub przekieruj
      } else {
        alert(data.detail || "Rejestracja nie powiodła się.");
      }
    } catch (error) {
      alert("Błąd sieci: " + error.message);
    }
  };

  return (
<div className="register-page">
      <header className="header">
        <span className="logo">Network Designer</span>
        <a href="/" className="back-link">powrót</a>
      </header>

      <main className="form-wrapper">
        <form onSubmit={handleSubmit} className="register-form">
          <h2>Utwórz nowego użytkownika</h2>

          <label>
            Login
            <input
              type="text"
              name="login"
              value={formData.login}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Hasło
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </label>

          <label>
            Email
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </label>

          <button type="submit">Utwórz użytkownika</button>
        </form>
      </main>

      <footer className="footer">
        <p>2025 Network Designer</p>
        <p>Projekt stworzony w ramach pracy dyplomowej</p>
      </footer>
    </div>
  );
};

export default Register;
